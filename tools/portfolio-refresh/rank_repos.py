#!/usr/bin/env python3
"""Rank the owner's public GitHub repos for the portfolio.

Reads weights.json, pulls repo metadata with the `gh` CLI, scores every public, non-archived
repo against the target roles and prints the top N. Writes out/ranking.json and out/ranking.md.

    python tools/portfolio-refresh/rank_repos.py            # rank and print
    python tools/portfolio-refresh/rank_repos.py --top 7    # show more
    python tools/portfolio-refresh/rank_repos.py --hr-data D:/job-automation/jobs/jobs.json

Needs: Python 3.9+, `gh` logged in. No third-party packages.
Scoring is a heuristic over README text, file tree and commit history. It picks candidates;
a human (or the weekly agent) still reads the READMEs before writing a card.
"""
import argparse
import collections
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
CFG = json.loads((HERE / "weights.json").read_text(encoding="utf8"))


# Files that configure coding assistants, not the product: keep them out of keyword matching.
TOOLING = re.compile(r"(^|/)(\.[^/]+|agents?\.md|claude\.md|context\.md|agents?)(/|$)", re.I)


def gh(*args, raw=False):
    cmd = ["gh", *args]
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf8")
    if p.returncode != 0:
        return None
    if raw:
        return p.stdout
    try:
        return json.loads(p.stdout)
    except json.JSONDecodeError:
        return None


def list_repos(owner):
    fields = "name,description,isFork,isPrivate,isArchived,pushedAt,stargazerCount,primaryLanguage,url,defaultBranchRef"
    return gh("repo", "list", owner, "--limit", "200", "--json", fields) or []


def fetch_text(owner, repo, path, ref):
    out = gh("api", f"repos/{owner}/{repo}/contents/{path}?ref={ref}", "-H", "Accept: application/vnd.github.raw", raw=True)
    return out or ""


def collect(owner, r):
    name = r["name"]
    branch = CFG.get("branch_override", {}).get(name) or (r.get("defaultBranchRef") or {}).get("name") or "main"
    tree = gh("api", f"repos/{owner}/{name}/git/trees/{branch}?recursive=1") or {}
    paths = [t["path"] for t in tree.get("tree", []) if t["type"] == "blob"]
    readme = gh("api", f"repos/{owner}/{name}/readme?ref={branch}", "-H", "Accept: application/vnd.github.raw", raw=True) or ""
    manifest = ""
    for f in ("pyproject.toml", "requirements.txt", "package.json"):
        if f in paths:
            manifest += "\n" + fetch_text(owner, name, f, branch)
    contributors = gh("api", f"repos/{owner}/{name}/contributors?per_page=100") or []
    total = sum(c.get("contributions", 0) for c in contributors) or 1
    mine = sum(c.get("contributions", 0) for c in contributors if c.get("login", "").lower() == owner.lower())
    last = gh("api", f"repos/{owner}/{name}/commits?sha={branch}&author={owner}&per_page=1") or []
    last_date = last[0]["commit"]["committer"]["date"] if last else r["pushedAt"]
    return {
        "branch": branch, "paths": paths, "readme": readme, "manifest": manifest,
        "own_commits": mine, "total_commits": total, "contributors": len(contributors), "last_own_commit": last_date,
    }


def role_scores(text):
    sat = CFG["role_saturation"]
    acc = collections.defaultdict(float)
    hits = []
    for s in CFG["signals"]:
        if re.search(s["re"], text, re.I):
            hits.append(s["name"])
            for role, v in s["roles"].items():
                acc[role] += v
    return {role: min(1.0, acc[role] / sat) for role in CFG["role_weights"]}, hits


def proof_score(paths, readme, text):
    low = [p.lower() for p in paths]
    has = lambda pred: any(pred(p) for p in low)
    parts = {
        "tests": 0.25 if has(lambda p: re.search(r"(^|/)(tests?|__tests__)/|test_.*\.py$|\.test\.[jt]s$|\.spec\.[jt]s$", p)) else 0,
        "ci": 0.15 if has(lambda p: p.startswith(".github/workflows/")) else 0,
        "container": 0.10 if has(lambda p: "dockerfile" in p or "docker-compose" in p or "compose.y" in p) else 0,
        "diagram": 0.10 if ("```mermaid" in readme or re.search(r"[─→┐└]|-->", readme)) else 0,
        "readme_depth": 0.10 if len(readme) >= 2500 else 0,
        "measured": 0.15 if re.search(r"(hit@\d|recall@|mAP|\d+(\.\d+)?\s?%|\d+(\.\d+)?M rows|\d[\d,]*\s+(tests|runs|questions))", readme, re.I) else 0,
        "shipped": 0.15 if re.search(r"(deployed|cloud run|render\.com|pages\.dev|cloudflare|live (demo|url)|github pages)", text, re.I) else 0,
    }
    return min(1.0, sum(parts.values())), [k for k, v in parts.items() if v]


def freshness(last_iso):
    days = (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(last_iso.replace("Z", "+00:00"))).days
    for limit, val in ((30, 1.0), (90, 0.8), (180, 0.6), (365, 0.35)):
        if days <= limit:
            return val, days
    return 0.1, days


def score(owner, r, info):
    # The manifest is deliberately not scored: a declared-but-unused dependency is not evidence.
    product_paths = [p for p in info["paths"] if not TOOLING.search(p)]
    text = "\n".join([r.get("description") or "", info["readme"], "\n".join(product_paths)])
    roles, hits = role_scores(text)
    role_fit = sum(CFG["role_weights"][k] * v for k, v in roles.items())
    domain = 1.0 if re.search(CFG["domain_re"], text, re.I) else 0.0
    proof, proof_hits = proof_score(info["paths"], info["readme"], text)
    share = info["own_commits"] / info["total_commits"]
    ownership = 1.0 if (not r["isFork"] and share >= 0.8) else max(0.2, share ** 0.5) if r["isFork"] else share
    fresh, age = freshness(info["last_own_commit"])
    w = CFG["component_weights"]
    total = 100 * (w["role_fit"] * role_fit + w["domain"] * domain + w["proof"] * proof + w["ownership"] * ownership + w["freshness"] * fresh)
    notes = []
    if len(info["paths"]) < 8:
        total *= 0.5
        notes.append("stub (<8 files): x0.5")
    if re.search(r"(not verified end to end|work-in-progress|work in progress)", info["readme"], re.I):
        total *= 0.75
        notes.append("README admits WIP/unverified: x0.75")
    if r["isFork"]:
        notes.append(f"fork, {info['own_commits']}/{info['total_commits']} commits are mine: label as team project")
    return {
        "repo": r["name"], "url": r["url"], "branch": info["branch"], "score": round(total, 1),
        "components": {"role_fit": round(role_fit, 2), "domain": domain, "proof": round(proof, 2), "ownership": round(ownership, 2), "freshness": fresh},
        "roles": {k: round(v, 2) for k, v in roles.items()}, "signals": hits, "proof": proof_hits,
        "own_commits": info["own_commits"], "total_commits": info["total_commits"], "days_since_my_last_commit": age,
        "is_fork": r["isFork"], "language": (r.get("primaryLanguage") or {}).get("name"), "stars": r["stargazerCount"],
        "description": r.get("description"), "notes": notes,
    }


def hr_demand(path):
    """Optional: print posting counts by role from the HR agent's job board."""
    try:
        jobs = json.loads(Path(path).read_text(encoding="utf8"))
    except Exception as e:  # noqa: BLE001
        return f"(HR data not readable: {e})"
    c = collections.Counter(j.get("role_category") for j in jobs)
    return f"HR job board, {len(jobs)} postings: " + ", ".join(f"{k} {v}" for k, v in c.most_common(6))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=CFG["top_n"])
    ap.add_argument("--hr-data", help="path to job-automation jobs.json (optional, for the report header)")
    a = ap.parse_args()
    owner = CFG["owner"]
    repos = list_repos(owner)
    if not repos:
        sys.exit("gh returned no repos: is `gh auth status` ok?")
    skipped, rows = [], []
    for r in repos:
        why = None
        if r["isPrivate"]:
            why = "private: cannot be linked"
        elif r["isArchived"]:
            why = "archived"
        elif r["name"] in CFG["exclude"]:
            why = CFG["exclude_reasons"].get(r["name"], "excluded")
        if why:
            skipped.append((r["name"], why))
            continue
        print(f"scoring {r['name']} ...", file=sys.stderr)
        rows.append(score(owner, r, collect(owner, r)))
    rows.sort(key=lambda x: x["score"], reverse=True)
    for p in CFG.get("pin", []):
        rows.sort(key=lambda x: x["repo"] != p)
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    now = dt.datetime.now().strftime("%Y-%m-%d")
    (out / "ranking.json").write_text(json.dumps({"date": now, "top": rows[: a.top], "all": rows, "skipped": skipped}, indent=2), encoding="utf8")
    lines = [f"# Portfolio ranking {now}", ""]
    if a.hr_data:
        lines += [hr_demand(a.hr_data), ""]
    lines += ["| # | Repo | Score | AI | Backend | FDE | Data | Proof | Mine | Notes |", "|---|---|---|---|---|---|---|---|---|---|"]
    for i, x in enumerate(rows, 1):
        ro = x["roles"]
        lines.append(f"| {i}{'*' if i <= a.top else ''} | {x['repo']} | {x['score']} | {ro['ai_engineer']} | {ro['backend_engineer']} | {ro['forward_deployed']} | {ro['data_engineer']} | {x['components']['proof']} | {x['own_commits']}/{x['total_commits']} | {'; '.join(x['notes'])} |")
    lines += ["", "Skipped: " + ", ".join(f"{n} ({w})" for n, w in skipped)]
    (out / "ranking.md").write_text("\n".join(lines), encoding="utf8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
