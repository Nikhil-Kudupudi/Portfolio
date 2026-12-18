# Weekly portfolio refresh

Runs every Sunday at 12:00 (Eastern). Goal: the five public repos that best match the target roles
are the five project cards on the site, written for a recruiter. The site is static (GitHub Pages),
so everything below is plain HTML/CSS in `index.html`.

Never merge. Never push to `main`. Open a PR from a dated branch and stop.

## 1. Demand (the "HR" input)

The HR agent (`ai-job-bot`) keeps the job-board data. Read it, or message the agent if a messaging
tool exists in the session.

- `D:/job-automation/jobs/jobs.json` : every posting seen, with `role_category`, `skills`, `domain`
- `D:/job-automation/jobs/role_requirements.json` : skills/tools/concepts per role, counted
- `D:/job-automation/profiles/skills_prioritized.json` : which skills Nikhil can prove (work or GitHub)

If the files are missing, run with the weights already in `weights.json` and say so in the PR.
Only change `role_weights` when the posting mix moves clearly (for example AI engineer postings
overtake data engineer). Explain any change in the PR body.

## 2. Rank

```bash
git switch main && git pull --ff-only
git switch -c portfolio/refresh-$(date +%F)
python tools/portfolio-refresh/rank_repos.py --hr-data D:/job-automation/jobs/jobs.json
```

Output: `tools/portfolio-refresh/out/ranking.md` and `ranking.json` (git-ignored). The script skips
private, archived and excluded repos, ignores AI-assistant config files, and ignores dependencies that
are declared but never used.

The score is a shortlist, not a verdict. Before accepting the top 5:

- Read each entering repo's README and file tree. Drop it if the README admits it is broken or unfinished.
- A fork counts only with a clear own-work statement (commits, modules). Label it as a team project.
- Repos within ~3 points of the cut line are a toss-up: keep the current card to avoid churn.
- Private repos (for example the Hearth FastAPI backend) never go on the site. It is a collaborator's
  repo; mention it on the resume and in interviews instead.

If the top 5 is unchanged: update only the footer date, and any number that moved in a README.
If nothing changed at all, do not open a PR.

## 3. Write the card

Card order follows the ranking. Keep each card to what a recruiter can read in ten seconds.

```html
<article class="project-card">
  <div class="role-tags"><span>AI Engineering</span><span>Backend</span></div>
  <h3>Project name</h3>
  <p class="project-value"><strong>Why it matters</strong>One or two sentences: the skill this proves.</p>
  <p class="project-summary">One sentence on what it is and the main tech.</p>
  <div class="arch-flow"><span>A</span><span class="arrow">→</span><span>B</span> ...5 nodes max...</div>
  <div class="project-metrics">3 x <div class="project-metric"><span>number</span><small>what it measures</small></div></div>
  <div class="tag-row">up to 6 x <span class="tag">Tech</span></div>
  <div class="project-links"><a class="project-link" ...>Code on GitHub</a><span class="project-note">Solo / team + status</span></div>
</article>
```

Rules:

- Every number must be in the repo README or code. Copy it, do not round it up.
- Say what is not built when the README does (for example "ingestion only"). That reads as honest, not weak.
- Team projects: say how many contributors and which part is yours.
- Link to the default branch, unless `branch_override` says the real work is elsewhere (SEC_EDGAR -> `dev`).
- Check every link returns 200 before committing.
- Repos that drop out of the top 5 may stay as a one-line chip under "Also on GitHub" (max 4).

## 4. Profile gaps

Compare the five repos' stacks with the skill chips in `#skills` and the "All skills" drawer.
Add a skill only when a repo shows it. Skip anything that is a declared-but-unused dependency.
Keep the top rows ordered AI Engineering, Languages & Backend, Data Engineering, Cloud & DevOps.

Leave the hero headline and summary alone unless the role weights changed.

## 5. Check, commit, PR

1. `python -m http.server 8765` and screenshot desktop (1366) and mobile (390), light and dark. No
   horizontal scroll, no console errors, hero metrics on one row on desktop.
2. `git add index.html tools/portfolio-refresh && git commit`
3. `git push -u origin HEAD && gh pr create --base main --title "Weekly portfolio refresh <date>" --body-file <file>`
4. PR body: ranking table (top 8), what changed and why, demand numbers used, anything uncertain.

If the push or PR fails (the repo is archived, auth expired), stop and report. Do not unarchive the
repository or change repo settings.
