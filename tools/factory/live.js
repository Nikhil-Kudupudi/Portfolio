(() => {
  /*CFG*/
  const root = document.querySelector(".fx");
  if (!root) return;
  const stage = root.querySelector(".fx-stage");
  const svg = root.querySelector(".fx-svg");
  const readout = root.querySelector("[data-readout]");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  // ----- camera (same maths as the kit's iso()) -----
  const P = CFG.P;
  const RAD = Math.PI / 180;
  const a = P.azimuth * RAD, e = P.elevation * RAD;
  const sA = Math.sin(a), cA = Math.cos(a), sE = Math.sin(e), cE = Math.cos(e), K = P.scale * Math.sqrt(1.6);
  const off = (x, y, z) => [(x * sA - y * cA) * K, ((x * cA + y * sA) * sE - z * cE) * K];
  const iso = (x, y, z) => { const o = off(x, y, z); return [P.origin[0] + o[0], P.origin[1] + o[1]]; };
  const r1 = (v) => Math.round(v * 10) / 10;
  const seg = (p, q) => { const A = iso(...p), B = iso(...q); return `M${r1(A[0])} ${r1(A[1])}L${r1(B[0])} ${r1(B[1])}`; };
  const move = (x, y, z) => { const o = off(x, y, z); return `translate(${r1(o[0])} ${r1(o[1])})`; };
  const depth = (x, y) => x * cA + y * sA;
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

  // ----- parts -----
  const q = (s) => svg.querySelector(s);
  const hand = q('[data-part="hand"]');
  const arm = q('[data-part="arm"]');
  const treads = q('[data-part="treads"]');
  const gate = q('[data-part="gate"]');
  const spray = q('[data-part="spray"]');
  const stack = q('[data-part="stack"] .iso-solid');
  const level = q('[data-part="level"]');
  const probes = [...svg.querySelectorAll("[data-probe]")];
  const lamps = Object.fromEntries([...svg.querySelectorAll("[data-lamp]")].map((n) => [n.dataset.lamp, n.querySelector(".iso-solid")]));
  const nodes = [...svg.querySelectorAll("[data-node]")];
  const bars = [...svg.querySelectorAll("[data-bar]")];
  const spark = q("[data-spark]");
  const digits = [...root.querySelectorAll("[data-count]")];
  const slots = Object.fromEntries([...svg.querySelectorAll("[data-slot]")].map((n) => [n.dataset.slot, n]));
  const pool = q("[data-pool]");
  const items = [...pool.querySelectorAll("[data-item]")].map((el) => ({
    el, rough: el.querySelector("[data-rough]"), clean: el.querySelector("[data-clean]"), stamp: el.querySelector(".fx-stamp"),
    kind: +el.dataset.kind, roughH: +el.dataset.roughH, state: "idle", x: 0, y: 0, z: 0, vz: 0, isClean: false, stamped: false, slot: null, shown: null,
  }));
  items.forEach((it) => { it.el.removeAttribute("style"); it.el.style.display = "none"; slots["0"].appendChild(it.el); it.slot = "0"; });
  pool.remove();

  // ----- the model -----
  const RUN = 8;          // seconds between scheduled runs
  const BATCH = 6;        // records pulled per API call
  const SPEED = 36;       // belt speed, units per second
  const GRAVITY = 320;
  const RELEASE = 1.25;   // the tank buffers: one record every 1.25 s, a steady flow
  const PROBE_X = CFG.GANTRY_X - 4;
  const GATE_Z = CFG.TANK.z0 - 14;
  const TUN_MID = (CFG.TUNNEL[0] + CFG.TUNNEL[1]) / 2;
  let t = 0, nextRun = 1.2, runs = 0, cronAt = -9, lastRelease = -9, gateAt = -9, arriveAt = -9, done = 0;
  let travel = 0, armY = 0;
  const counts = [0, 0, 0];
  const history = [];
  let thisRun = 0;
  const queue = [], spawns = [];
  const tips = CFG.LANES.map(() => ({ z: CFG.PROBE_REST, v: 0, target: CFG.PROBE_REST }));
  const heightOf = (it) => (it.isClean ? CFG.KIND_H[it.kind] : it.roughH);

  function fire() {
    runs += 1;
    history.push(thisRun); if (history.length > 10) history.shift();
    thisRun = 0;
    cronAt = t;
    nextRun = t + RUN;
    for (let b = 0; b < BATCH; b++) spawns.push(t + 0.35 + b * 0.3);
  }

  function step(dt) {
    t += dt;
    travel += SPEED * dt;
    if (t >= nextRun) fire();
    while (spawns.length && spawns[0] <= t) {
      spawns.shift();
      const it = items.find((i) => i.state === "idle");
      if (!it) continue;
      Object.assign(it, { state: "drop", x: CFG.NOZZLE[0] + (Math.random() - 0.5) * 3, y: CFG.NOZZLE[1] + (Math.random() - 0.5) * 3, vz: -30, isClean: false, stamped: false });
      it.z = CFG.NOZZLE_TIP - 4 - it.roughH;
    }
    if (queue.length && t - lastRelease >= RELEASE) {
      const it = queue.shift();
      lastRelease = gateAt = t;
      Object.assign(it, { state: "gate", x: CFG.TANK.x, y: 0, z: GATE_Z - it.roughH, vz: 0 });
    }
    for (const it of items) {
      if (it.state === "drop") {
        it.vz -= GRAVITY * dt; it.z += it.vz * dt;
        if (it.z + it.roughH < CFG.HOPPER_TOP - 1) { it.state = "tank"; queue.push(it); }
      } else if (it.state === "gate") {
        it.vz -= GRAVITY * dt; it.z += it.vz * dt;
        if (it.z <= CFG.BELT) { it.z = CFG.BELT; it.state = "belt"; }
      } else if (it.state === "belt") {
        it.x += SPEED * dt;
        if (!it.isClean && it.x >= TUN_MID) it.isClean = true;
        const s = smooth((it.x - CFG.TURN[0]) / (CFG.TURN[1] - CFG.TURN[0]));
        it.y = CFG.LANES[it.kind] * s;
        if (it.isClean && !it.stamped && Math.abs(it.x - PROBE_X) < 1.2 && tips[it.kind].z < CFG.BELT + heightOf(it) + 1.5) it.stamped = true;
        if (it.x >= CFG.LANE_X[1] + 12) { it.state = "idle"; counts[it.kind] += 1; done += 1; thisRun += 1; arriveAt = t; }
      }
    }
    // probes press down on the block passing under them
    tips.forEach((tip, lane) => {
      const under = items.find((it) => it.state === "belt" && it.isClean && it.kind === lane && Math.abs(it.x - PROBE_X) < 6);
      tip.target = under ? CFG.BELT + heightOf(under) : CFG.PROBE_REST;
      for (let i = 0; i < 4; i++) { const h = dt / 4; tip.v += ((tip.target - tip.z) * 900 - tip.v * 48) * h; tip.z += tip.v * h; }
      if (under && tip.z < tip.target) { tip.z = tip.target; tip.v = 0; }
    });
    const onTurn = items.find((it) => it.state === "belt" && it.x > CFG.TURN[0] - 20 && it.x < CFG.TURN[1]);
    if (onTurn) armY += (CFG.LANES[onTurn.kind] - armY) * (1 - Math.exp(-dt / 0.12));
  }

  // ----- drawing -----
  const busy = {};
  let focus = null, focusText = "";
  const setLit = (el, on) => { if (!el) return; if (on) el.setAttribute("data-lit", ""); else el.removeAttribute("data-lit"); };
  function treadPath() {
    const pitch = 8, ph = travel % pitch, z = CFG.BELT;
    let d = "";
    for (let x = CFG.MAIN[0] + 2 + ph; x < CFG.MAIN[1] - 1; x += pitch) {
      if (x > CFG.TUNNEL[0] - 2 && x < CFG.TUNNEL[1] + 1) continue;
      d += seg([x, -10, z], [x, 10, z]);
    }
    for (const ly of CFG.LANES) for (let x = CFG.LANE_X[0] + 1 + ph; x < CFG.LANE_X[1] - 1; x += pitch) d += seg([x, ly - 9, z], [x, ly + 9, z]);
    return d;
  }
  function handPath() {
    const turn = 1 - Math.max(0, nextRun - t) / RUN;
    const ang = turn * Math.PI * 2, [cx, cy, r] = CFG.DIAL, z = CFG.CRON_H + 5.2;
    return seg([cx - Math.sin(ang) * 2.6, cy + Math.cos(ang) * 2.6, z], [cx + Math.sin(ang) * (r - 3.4), cy - Math.cos(ang) * (r - 3.4), z]);
  }
  function armPath() {
    const ang = Math.atan2(armY, 56), [x, y, r] = CFG.TURNXY, z = CFG.BELT + 3;
    return seg([x + Math.cos(ang) * 4, y + Math.sin(ang) * 4, z], [x + Math.cos(ang) * (r - 3), y + Math.sin(ang) * (r - 3), z]);
  }
  function slotOf(it) {
    if (it.state === "drop") return "air";
    const back = it.x - 5.5;
    let n = 0;
    for (const xmax of CFG.FRONTS) if (xmax <= back) n += 1;
    return String(n);
  }
  let lastText = "";
  function draw() {
    // items
    const bySlot = {};
    for (const it of items) {
      const visible = it.state === "drop" || it.state === "gate" || it.state === "belt";
      if (visible !== it.shown) { it.el.style.display = visible ? "" : "none"; it.shown = visible; }
      if (!visible) continue;
      it.el.setAttribute("transform", move(it.x, it.y, it.z));
      if (it.rough.style.display !== (it.isClean ? "none" : "")) { it.rough.style.display = it.isClean ? "none" : ""; it.clean.style.display = it.isClean ? "" : "none"; }
      it.stamp.style.opacity = it.stamped ? 1 : 0;
      const s = slotOf(it);
      (bySlot[s] = bySlot[s] || []).push(it);
    }
    for (const [name, list] of Object.entries(bySlot)) {
      list.sort((p, q2) => depth(p.x, p.y) - depth(q2.x, q2.y));
      const parent = slots[name];
      list.forEach((it, i) => { if (it.slot !== name || parent.children[i] !== it.el) { parent.appendChild(it.el); it.slot = name; } });
    }
    // moving parts
    hand.setAttribute("d", handPath());
    arm.setAttribute("d", armPath());
    treads.setAttribute("d", treadPath());
    gate.setAttribute("transform", move(Math.min(1, Math.max(0, 1 - Math.abs(t - gateAt - 0.18) / 0.22)) * 14, 0, 0));
    probes.forEach((p, i) => p.setAttribute("transform", move(0, 0, tips[i].z)));
    // which task is running
    busy.cron = t - cronAt < 0.9;
    busy.api = items.some((it) => it.state === "drop" || it.state === "gate") || queue.length > 0;
    busy.dbt = items.some((it) => it.state === "belt" && it.x > CFG.TUNNEL[0] && it.x < CFG.TUNNEL[1]);
    busy.split = items.some((it) => it.state === "belt" && it.x > CFG.TURN[0] - 6 && it.x < CFG.TURN[1]);
    busy.agents = tips.some((tip) => tip.target !== CFG.PROBE_REST);
    busy.dash = t - arriveAt < 0.9;
    for (const [name, el] of Object.entries(lamps)) setLit(el, busy[name]);
    nodes.forEach((n) => n.classList.toggle("on", !!busy[n.dataset.node]));
    setLit(stack, busy.dash);
    spray.style.opacity = busy.dbt ? 1 : 0.15;
    level.style.opacity = 0.25 + Math.min(queue.length, 4) * 0.18;
    // the dashboard
    const top = Math.max(8, ...counts);
    bars.forEach((b, i) => { const h = (counts[i] / top) * (CFG.SCREEN_H - 12); b.setAttribute("y", r1(4 + CFG.SCREEN_H - 4 - h)); b.setAttribute("height", r1(h)); });
    digits.forEach((d, i) => { const s = String(counts[i] % 1000).padStart(3, "0"); if (d.textContent !== s) d.textContent = s; });
    const hist = history.slice(-8);
    const peak = Math.max(4, ...hist);
    spark.setAttribute("points", hist.map((v, i) => `${r1(40 + i * 2.4)},${r1(28 - (v / peak) * 16)}`).join(" "));
    // readout
    const text = focus ? focusText : `run ${runs} · next in ${Math.max(0, Math.ceil(nextRun - t))} s · ${done} rows charted`;
    if (text !== lastText) { readout.textContent = text; lastText = text; }
  }

  // ----- loop -----
  let frame = 0, last = 0, visible = false;
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
    last = now;
    step(dt);
    draw();
    frame = visible && !still.matches && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!frame && visible && !still.matches) { last = 0; frame = requestAnimationFrame(tick); } };
  new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "100px 0px" }).observe(stage);
  document.addEventListener("visibilitychange", run);
  still.addEventListener?.("change", () => { if (still.matches) draw(); else run(); });

  // warm start: run the line for a while so it is already working when it scrolls into view
  for (let i = 0; i < 26 * 30; i++) step(1 / 30);
  draw();

  // ----- stations: hover, focus and the legend -----
  const keys = [...root.querySelectorAll("[data-key]")];
  const order = keys.map((b) => b.dataset.key);
  const blurb = Object.fromEntries(keys.map((b) => [b.dataset.key, b.querySelector("strong").textContent + " · " + b.querySelector("span:last-child").textContent]));
  function highlight(id) {
    focus = id || null;
    focusText = id ? blurb[id] : "";
    svg.classList.toggle("has-on", !!id);
    svg.querySelectorAll("[data-station]").forEach((g) => g.classList.toggle("is-on", g.dataset.station === id));
    keys.forEach((b) => b.classList.toggle("is-on", b.dataset.key === id));
    if (!frame) draw();
  }
  stage.addEventListener("pointermove", (ev) => {
    const g = ev.target.closest && ev.target.closest("[data-station]");
    const id = g ? g.dataset.station : null;
    if (id !== focus) highlight(id);
  });
  stage.addEventListener("pointerleave", () => highlight(null));
  stage.addEventListener("click", () => { fire(); run(); });
  stage.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fire(); run(); return; }
    const i = order.indexOf(focus);
    if (ev.key === "ArrowRight" || ev.key === "ArrowDown") { ev.preventDefault(); highlight(order[(i + 1) % order.length]); }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") { ev.preventDefault(); highlight(order[(i - 1 + order.length) % order.length]); }
    if (ev.key === "Escape") highlight(null);
  });
  stage.addEventListener("blur", () => highlight(null));
  keys.forEach((b) => {
    b.addEventListener("pointerenter", () => highlight(b.dataset.key));
    b.addEventListener("pointerleave", () => highlight(null));
    b.addEventListener("focus", () => highlight(b.dataset.key));
    b.addEventListener("blur", () => highlight(null));
    b.addEventListener("click", () => highlight(b.dataset.key));
  });
})();
