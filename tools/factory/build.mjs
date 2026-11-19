// Builds the "data factory" isometric figure for the portfolio's automation story.
// Run: node tools/factory/build.mjs            -> writes tools/factory/out/preview.html and injects into index.html
//      node tools/factory/build.mjs --preview  -> preview page only
// Kit: tools/factory/kit (Anatomy iso kit, MIT). Only the generated SVG + a small runtime ship in index.html.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "./kit/iso-kit.mjs";
import * as G from "./kit/lathe.mjs";
import { tubePieces, tubeSvg } from "./kit/tube.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const W = 1000;
const H = 400;

// ---------- world layout (units ~ px, x along the line, y toward the front, z up) ----------
const FLOOR = { x: -48, y: -104, w: 1000, d: 170, r: 10 };
const FLOOR_H = 8;
const BELT = 24; // top of every belt
const MAIN = [94, 552]; // main conveyor x range
const TANK = { x: 150, y: 0, r: 25, z0: 56, z1: 100 };
const HOPPER_TOP = TANK.z1 + 2 + 18;
const NOZZLE = [150, -8];
const NOZZLE_TIP = 156;
const PIPE_Z = 176;
const TUNNEL = { x: 330, y: -24, w: 100, d: 48, r: 4 };
const TURN = { x: 580, y: 0, r: 30 };
const LANE_X = [608, 840];
const LANES = [-26, 0, 26];
const GANTRY_X = 712;
const CONSOLE = { x: 842, y: -44, w: 72, d: 88, r: 5 };
const CONSOLE_H = 46;
const BEAM = { x: -14, y: -79, w: 924, d: 8, r: 2 };
const BEAM_Z = [104, 110];
const CRON = { x: -26, y: -22, w: 52, d: 44, r: 3 };
const CRON_H = 64;
const DIAL = [-4, 4, 16];
const AIRFLOW = { x: 236, y: -100, w: 56, d: 30, r: 3 };
const AIRFLOW_H = 74;
const KIND_H = [5, 8, 11];
const LAMPS = { cron: 2, api: 150, dbt: 380, split: 580, agents: GANTRY_X, dash: 878 };

const P = k.fitProjection(
  [
    ...k.boxCorners(FLOOR, -FLOOR_H - 6, 0),
    [16, -12, PIPE_Z + 5],
    [150, -12, PIPE_Z + 5],
    [BEAM.x, BEAM.y, BEAM_Z[1] + 2],
    [BEAM.x + BEAM.w, BEAM.y + BEAM.d, BEAM_Z[1] + 2],
    [CONSOLE.x + CONSOLE.w, 0, 108],
  ],
  W,
  H,
  { pad: 14, azimuth: 72 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const poly = (pts, closed = true) => k.pathOf(pts.map(at), closed);
const depth = (p) => k.depthOf(p, P);
const byDepth = (pts) => [...pts].sort((a, b) => depth([a[0], a[1], 0]) - depth([b[0], b[1], 0]));
const g = (attrs, inner) => `<g ${Object.entries(attrs).map(([a, v]) => `${a}="${v}"`).join(" ")}>${inner}</g>`;

// seeded random so the build is stable
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// rectangle on a face of constant y (front faces): x0..x1, z0..z1
const faceY = (y, x0, x1, z0, z1) => poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
// rectangle on a face of constant x (end faces): y0..y1, z0..z1
const faceX = (x, y0, y1, z0, z1) => poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]]);
const screws = (pts, z) => D(pts.map(([x, y]) => at([x, y, z])), { size: 0.45 });

function post(x, y, z0, z1, r = 2, tone = "mid") {
  return S(k.cylinder(x, y, r + 1.4, z0, 1.4, P, 20), { tone: "lo" }) + S(k.cylinder(x, y, r, z0 + 1.4, z1 - z0 - 1.4, P, 20), { tone, crease: "none" });
}

// ---------- floor ----------
function floor() {
  const out = [`<path class="iso-halo" d="${k.haloOf(FLOOR, -FLOOR_H - 6, FLOOR_H, P)}"/>`];
  const feet = [...k.corners(FLOOR, 26), [FLOOR.x + FLOOR.w / 2, FLOOR.y + 26], [FLOOR.x + FLOOR.w / 2, FLOOR.y + FLOOR.d - 26]];
  for (const [x, y] of byDepth(feet)) {
    out.push(S(k.cylinder(x, y, 8, -FLOOR_H - 6, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 6, -FLOOR_H - 4.4, 4.4, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(FLOOR, -FLOOR_H, FLOOR_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(FLOOR, 6), 0, P), { tone: "lo" }));
  const sc = k.corners(FLOOR, 12);
  out.push(L(sc.map(([x, y]) => k.ring(x, y, 2.4, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(screws(sc, 0));
  // painted walkway along the front, and the ruler that measures the line
  const walk = { x: 80, y: 46, w: 780, d: 9, r: 1 };
  out.push(L(k.planOutline(walk, 0, P, 3), { tone: "faint" }));
  const strip = { x: 96, y: 49, w: 744, d: 5, r: 0.8 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const t = k.topTicks(strip.x + 2, strip.x + strip.w - 2, 8, 5, strip.y + 0.4, 0.6, [1.6, 3.2], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  // label plate, front left
  const plate = { x: -34, y: 36, w: 64, d: 16, r: 1.5 };
  out.push(S(k.slabOf(plate, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(plate, 1.6), 0.8, P, 3), { tone: "faint" }));
  out.push(k.faceTextSvg(k.topMatrix([plate.x + 5, plate.y + 7], 0.8, P), "LINE 01", { size: 3.6, tone: "lo" }));
  out.push(L(k.lineOnTop([plate.x + 5, plate.y + 11.5], [plate.x + 40, plate.y + 11.5], 0.8, P), { tone: "faint", free: true }));
  out.push(screws([[plate.x + 2.6, plate.y + 8], [plate.x + plate.w - 2.6, plate.y + 8]], 0.8));
  return out.join("");
}

// ---------- belts ----------
function belt(x0, x1, y, width, legsAt) {
  const half = width / 2;
  const out = [];
  for (const lx of legsAt) {
    out.push(post(lx, y - half - 1.5, 0, BELT - 10, 1.8));
  }
  out.push(S(k.slabOf({ x: x0, y: y - half - 3, w: x1 - x0, d: 3, r: 0.6 }, BELT - 10, 10, P, 2, 0.3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: x0, y: y - half, w: x1 - x0, d: width, r: 0.4 }, BELT - 4, 4, P, 2), { tone: "lo", crease: "lo" }));
  out.push(S(k.slabOf({ x: x0, y: y + half, w: x1 - x0, d: 3, r: 0.6 }, BELT - 10, 10, P, 2, 0.3), { tone: "mid" }));
  for (const lx of legsAt) out.push(post(lx, y + half + 1.5, 0, BELT - 10, 1.8));
  out.push(screws([x0 + 4, x1 - 4].flatMap((x) => [[x, y - half - 1.5], [x, y + half + 1.5]]), BELT));
  return out.join("");
}
// end drums of the main belt (round parts lying along y)
function drum(x) {
  const F = G.frameAlong([x, -12, BELT - 4], [0, 1, 0]);
  return S(G.disc(0, 24, 3.6, F, P), { tone: "mid" });
}

// ---------- cron: a server cabinet with a clock on top ----------
function cron() {
  const out = [`<path class="iso-halo" d="${k.haloOf(CRON, 0, 4, P)}"/>`];
  out.push(S(k.slabOf(k.insetPlan(CRON, -2), 0, 4, P, 4, 0.5), { tone: "lo" }));
  const seams = [18, 32, 46].map((z) => L(k.sideSeam(CRON, z, P, 4), { tone: "faint" })).join("");
  out.push(S(k.slabOf(CRON, 4, CRON_H - 4, P, 4, 1), { tone: "hi", inner: seams }));
  // rack units on the front face: vent slots and status LEDs
  const fy = CRON.y + CRON.d;
  [6, 20, 34, 48].forEach((z0, i) => {
    for (let s = 0; s < 4; s++) out.push(L(faceY(fy, -18 + s * 7, -13.5 + s * 7, z0 + 4, z0 + 9), { tone: "lo" }));
    out.push(D([at([14, fy, z0 + 6.5]), at([18, fy, z0 + 6.5])], { size: 0.6, tone: i === 3 ? "hi" : "mid" }));
  });
  // clock dial on top
  const [cx, cy, r] = DIAL;
  out.push(S(k.cylinder(cx, cy, r + 1.2, CRON_H, 2, P, 64), { tone: "mid" }));
  out.push(S(k.cylinder(cx, cy, r, CRON_H + 2, 3, P, 64, 0.6), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(cx, cy, r - 2, CRON_H + 5, P, 64), { tone: "lo" }));
  const t = k.radialTicks(cx, cy, r - 2.6, 60, 5, CRON_H + 5, [1.1, 2.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(L(k.ring(cx, cy, 1.4, CRON_H + 5, P, 16), { tone: "mid" }));
  // pipe boss for the API line
  out.push(S(k.cylinder(16, -12, 5, CRON_H, 2.4, P, 24), { tone: "mid" }));
  out.push(screws(k.corners(CRON, 4).filter(([, y]) => y > 0), CRON_H));
  return out.join("");
}
const handAt = (turn) => {
  const a = turn * Math.PI * 2;
  const [cx, cy, r] = DIAL;
  return k.lineOnTop([cx - Math.sin(a) * 2.6, cy + Math.cos(a) * 2.6], [cx + Math.sin(a) * (r - 3.4), cy - Math.cos(a) * (r - 3.4)], CRON_H + 5.2, P);
};

// ---------- API line: pipe from the cron box to a nozzle over the hopper ----------
function apiPipe() {
  const route = G.fillet(
    [
      [16, -12, CRON_H + 2.4],
      [16, -12, PIPE_Z],
      [NOZZLE[0], NOZZLE[1] - 4, PIPE_Z],
      [NOZZLE[0], NOZZLE[1] - 4, NOZZLE_TIP + 10],
    ],
    10,
    9,
    { P, tube: 2.6 },
  );
  const pieces = tubePieces(route, 2.6, P, { maxLength: 400, gaps: [], caps: [false, false] });
  const out = pieces.map((piece) => tubeSvg(piece, { tone: "mid" }));
  // clamp band on the vertical riser
  const Fb = G.frameAlong([16, -12, 120], [0, 0, 1]);
  out.push(S(G.disc(-1.2, 1.2, 3.6, Fb, P), { tone: "mid" }));
  // nozzle: collar + cone pointing down
  const F = G.frameAlong([NOZZLE[0], NOZZLE[1] - 4, NOZZLE_TIP + 10], [0, 0, -1]);
  out.push(S(G.disc(-1.6, 1.6, 4.2, F, P), { tone: "mid" }));
  out.push(S(G.solidOf([[1.6, 4], [5, 3.6], [10, 2.4]], F, P), { tone: "hi" }));
  return out.join("");
}

// ---------- database: a tank on four legs with a hopper on top and a gate below ----------
const tankLeg = ([x, y]) => S(k.slabOf({ x: x - 2, y: y - 2, w: 4, d: 4, r: 0.8 }, 0, TANK.z0, P, 2, 0.3), { tone: "mid" }) + S(k.slabOf({ x: x - 4, y: y - 4, w: 8, d: 8, r: 1 }, 0, 1.4, P, 2), { tone: "lo" });
const LEGS = [[128, -21], [172, -21], [128, 21], [172, 21]];
function tankBack() {
  return LEGS.filter(([, y]) => y < 0).map(tankLeg).join("") + L(k.segment([130, -19, 8], [170, -19, TANK.z0 - 8], P), { tone: "lo" });
}
function tankFront() {
  const out = [];
  out.push(LEGS.filter(([, y]) => y > 0).map(tankLeg).join(""));
  out.push(L(k.segment([130, 23, 8], [170, 23, TANK.z0 - 8], P) + k.segment([170, 23, 8], [130, 23, TANK.z0 - 8], P), { tone: "lo" }));
  const { x, y, r, z0, z1 } = TANK;
  // ring girder the legs land on
  out.push(S(k.cylinder(x, y, r + 4, z0 - 3, 3, P, 72), { tone: "mid" }));
  // gate under the tank
  out.push(S(k.cylinder(x, y, 7.5, z0 - 11, 8, P, 32), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 9, z0 - 12, 1.6, P, 32), { tone: "lo" }));
  const bands = [z0 + 12, z0 + 24, z0 + 36].map((z) => L(k.sideArc(x, y, r, z, P, 48), { tone: "lo" })).join("");
  out.push(S(k.cylinder(x, y, r, z0, z1 - z0, P, 72, 0.8), { tone: "hi", inner: bands }));
  out.push(S(k.cylinder(x, y, r + 1, z1, 2, P, 72), { tone: "mid" }));
  out.push(D(Array.from({ length: 24 }, (_, i) => i * (Math.PI / 12)).map((a) => at([x + Math.cos(a) * (r - 1.4), y + Math.sin(a) * (r - 1.4), z1 + 2])), { size: 0.4 }));
  // sight glass on the front of the tank
  const sg = [x + 8, y + r * 0.97];
  out.push(S(k.slabOf({ x: sg[0] - 2, y: sg[1] - 1.5, w: 4, d: 2.6, r: 0.6 }, z0 + 6, 32, P, 2), { tone: "mid" }));
  out.push(`<path class="fx-glass" data-part="level" d="${faceY(sg[1] + 1.1, sg[0] - 1, sg[0] + 1, z0 + 8, z0 + 20)}"/>`);
  // hopper on top
  const F = G.frameAlong([x, y, z1 + 2], [0, 0, 1]);
  out.push(S(G.solidOf([[0, 10], [15, 21], [18, 21]], F, P), { tone: "hi" }));
  out.push(`<path class="fx-void" d="${G.circleOf(F, 18, 18.6, P)}"/>`);
  out.push(L(G.circleOf(F, 18, 18.6, P), { tone: "lo" }));
  return out.join("");
}
const HOPPER_F = G.frameAlong([TANK.x, TANK.y, TANK.z1 + 2], [0, 0, 1]);

function gatePlate() {
  return S(k.slabOf({ x: TANK.x - 9, y: -8, w: 18, d: 16, r: 1 }, TANK.z0 - 14, 2, P, 2, 0.3), { tone: "mid" });
}

// ---------- dbt: a wash and press tunnel ----------
function tunnel() {
  const T = TUNNEL;
  const top = 60;
  const out = [`<path class="iso-halo" d="${k.haloOf(T, 0, 6, P)}"/>`];
  out.push(S(k.slabOf(k.insetPlan(T, -3), 0, 6, P, 4, 0.6), { tone: "lo" }));
  const seams = [20, 42].map((z) => L(k.sideSeam(T, z, P, 4), { tone: "faint" })).join("");
  out.push(S(k.slabOf(T, 6, top - 6, P, 4, 1.2), { tone: "hi", inner: seams }));
  const fy = T.y + T.d;
  // access door with hinges and a handle on the front
  out.push(L(faceY(fy, 346, 392, 10, 50), { tone: "lo" }));
  out.push(D([at([348.5, fy, 16]), at([348.5, fy, 44])], { size: 0.7, tone: "mid" }));
  out.push(S(k.slabOf({ x: 384, y: fy, w: 3, d: 2.4, r: 0.6 }, 24, 12, P, 2), { tone: "mid" }));
  // sight window: you can see the spray inside
  out.push(`<path class="fx-void" d="${faceY(fy, 356, 378, 30, 40)}"/>`);
  out.push(`<g data-part="spray">${[359, 364, 369, 374].map((sx) => L(k.segment([sx, fy, 39], [sx - 1.5, fy, 31], P), { tone: "faint" })).join("")}</g>`);
  out.push(L(faceY(fy, 356, 378, 30, 40), { tone: "mid" }));
  // pressure gauge on the front
  out.push(L(k.sideRing([410, fy, 36], 5, "y", P, 28), { tone: "mid" }));
  out.push(L(k.segment([410, fy, 36], [412.5, fy, 39], P), { tone: "hi", free: "end" }));
  out.push(D([at([410, fy, 36])], { size: 0.5, tone: "hi" }));
  // exit opening with a strip curtain on the +x face
  const ex = T.x + T.w;
  out.push(`<path class="fx-void" d="${faceX(ex, -13, 13, BELT - 2, BELT + 20)}"/>`);
  out.push(L([-9, -4.5, 0, 4.5, 9].map((cy) => k.segment([ex, cy, BELT + 20], [ex, cy, BELT - 2], P)).join(""), { tone: "lo" }));
  out.push(L(faceX(ex, -13, 13, BELT - 2, BELT + 20), { tone: "mid" }));
  // top: motor + gearbox, spray manifold, vents
  out.push(S(k.slabOf({ x: 342, y: -16, w: 24, d: 18, r: 2 }, top, 10, P, 3, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(354, -7, 6.5, top + 10, 6, P, 32), { tone: "mid" }));
  out.push(L(k.knurl(354, -7, 6.5, top + 10, top + 16, 30, P), { tone: "lo" }));
  out.push(S(k.slabOf({ x: 376, y: -18, w: 44, d: 4, r: 1.4 }, top, 4, P, 2), { tone: "mid" }));
  for (let i = 0; i < 5; i++) out.push(S(k.cylinder(380 + i * 9, -16, 1.4, top + 4, 3, P, 12), { tone: "mid" }));
  for (let i = 0; i < 6; i++) out.push(L(k.planOutline({ x: 376 + i * 7.4, y: 6, w: 4.4, d: 12, r: 1.4 }, top, P, 3), { tone: "lo" }));
  out.push(screws(k.corners(T, 4), top));
  return out.join("");
}

// ---------- distribution: a turntable diverter ----------
function turntable() {
  const out = [];
  const base = { x: TURN.x - 36, y: -36, w: 72, d: 72, r: 6 };
  out.push(`<path class="iso-halo" d="${k.haloOf(base, 0, 4, P)}"/>`);
  out.push(S(k.slabOf(base, 0, BELT - 8, P, 6, 0.8), { tone: "mid" }));
  out.push(screws(k.corners(base, 5), BELT - 8));
  out.push(S(k.cylinder(TURN.x, TURN.y, TURN.r + 2, BELT - 8, 3, P, 72), { tone: "lo" }));
  out.push(S(k.cylinder(TURN.x, TURN.y, TURN.r, BELT - 5, 5, P, 72, 0.6), { tone: "hi", crease: "lo" }));
  const t = k.radialTicks(TURN.x, TURN.y, TURN.r - 1.6, 72, 6, BELT, [1.2, 2.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(L(k.ring(TURN.x, TURN.y, TURN.r - 4.6, BELT, P, 64), { tone: "faint" }));
  out.push(S(k.cylinder(TURN.x, TURN.y, 4, BELT, 3, P, 24), { tone: "mid" }));
  return out.join("");
}
const armAt = (laneY) => {
  const a = Math.atan2(laneY, 56);
  const r = TURN.r - 3;
  return k.lineOnTop([TURN.x + Math.cos(a) * 4, TURN.y + Math.sin(a) * 4], [TURN.x + Math.cos(a) * r, TURN.y + Math.sin(a) * r], BELT + 3, P);
};

// ---------- agents: a gantry with a probe and a camera over each lane ----------
const GLEG = (y) => S(k.slabOf({ x: GANTRY_X - 5, y, w: 10, d: 6, r: 1 }, 0, 86, P, 2, 0.4), { tone: "mid" }) + S(k.slabOf({ x: GANTRY_X - 8, y: y - 3, w: 16, d: 12, r: 1.4 }, 0, 2, P, 2), { tone: "lo" });
function gantryBack() {
  return GLEG(-52);
}
function gantryFront() {
  const out = [GLEG(46)];
  out.push(S(k.slabOf({ x: GANTRY_X - 7, y: -54, w: 14, d: 108, r: 2 }, 86, 8, P, 3, 0.6), { tone: "mid" }));
  out.push(screws([-50, -20, 20, 50].map((y) => [GANTRY_X, y]), 94));
  return out.join("");
}
function head(y) {
  const out = [];
  out.push(S(k.slabOf({ x: GANTRY_X - 11, y: y - 8, w: 22, d: 16, r: 2 }, 72, 14, P, 3, 0.6), { tone: "hi" }));
  out.push(D([at([GANTRY_X + 7, y + 8, 80])], { size: 0.7, tone: "hi" }));
  out.push(S(k.cylinder(GANTRY_X - 4, y, 4.2, 60, 12, P, 24), { tone: "mid" }));
  out.push(L(k.sideArc(GANTRY_X - 4, y, 4.2, 66, P, 16), { tone: "faint" }));
  // camera eye
  out.push(S(k.cylinder(GANTRY_X + 6, y, 2.8, 66, 6, P, 20), { tone: "mid" }));
  return out.join("");
}
const PROBE_REST = 50;
const PROBE_LEN = 26;
function probe(y) {
  // rod + tip, built with the tip at z = 0, moved by the live code
  return S(k.cylinder(GANTRY_X - 4, y, 1.5, 2, PROBE_LEN, P, 16), { tone: "hi", crease: "none", lit: true }) + S(k.cylinder(GANTRY_X - 4, y, 3, 0, 2, P, 20), { tone: "hi", lit: true });
}

// ---------- dashboard: a console that takes the lanes in, with a monitor on top ----------
const SCREEN = { x: CONSOLE.x + 5, y: -2, w: 62, z0: 60, z1: 106 };
function consolePart() {
  const C = CONSOLE;
  const out = [`<path class="iso-halo" d="${k.haloOf(C, 0, 4, P)}"/>`];
  const seams = [12].map((z) => L(k.sideSeam(C, z, P, 4), { tone: "faint" })).join("");
  out.push(S(k.slabOf(C, 0, CONSOLE_H, P, 4, 1.2), { tone: "hi", inner: seams }));
  const fy = C.y + C.d;
  // three counter windows, one per lane, with digits drawn in the face plane
  LANES.forEach((_, i) => {
    const x0 = C.x + 8 + i * 21;
    out.push(`<path class="fx-void" d="${faceY(fy, x0, x0 + 16, 22, 32)}"/>`);
    out.push(L(faceY(fy, x0, x0 + 16, 22, 32), { tone: "mid" }));
    out.push(`<g transform="${k.sideMatrix([x0 + 8, fy], 24, P, "left")}"><text class="fx-digits" data-count="${i}" x="0" y="-1.6" text-anchor="middle">000</text></g>`);
    out.push(D([at([x0 + 8, fy, 37])], { size: 0.6, tone: "mid" }));
  });
  // keys on the top
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) out.push(S(k.slabOf({ x: C.x + 10 + c * 8, y: 22 + r * 8, w: 6, d: 5, r: 0.8 }, CONSOLE_H, 1.4, P, 2), { tone: "mid", crease: "none" }));
  // stack light
  const sl = [C.x + C.w - 8, C.y + 8];
  out.push(S(k.cylinder(sl[0], sl[1], 3.4, CONSOLE_H, 3, P, 20), { tone: "lo" }));
  out.push(S(k.cylinder(sl[0], sl[1], 1.4, CONSOLE_H + 3, 8, P, 16), { tone: "mid", crease: "none" }));
  out.push(`<g data-part="stack">${S(k.cylinder(sl[0], sl[1], 3, CONSOLE_H + 11, 5, P, 20), { tone: "mid" })}</g>`);
  out.push(S(k.cylinder(sl[0], sl[1], 3, CONSOLE_H + 16, 4, P, 20), { tone: "mid" }));
  // monitor
  out.push(S(k.slabOf({ x: C.x + 26, y: -14, w: 20, d: 12, r: 2 }, CONSOLE_H, 2, P, 3), { tone: "lo" }));
  out.push(S(k.cylinder(C.x + 36, -8, 3, CONSOLE_H + 2, SCREEN.z0 - CONSOLE_H - 2, P, 20), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf({ x: SCREEN.x, y: -10, w: SCREEN.w, d: 8, r: 2 }, SCREEN.z0, SCREEN.z1 - SCREEN.z0, P, 3, 0.8), { tone: "hi" }));
  out.push(screen());
  out.push(screws(k.corners(C, 4), CONSOLE_H));
  return out.join("");
}
// the dashboard is drawn in the plane of the monitor's front face; local x along +x, local y down from the top
function screen() {
  const w = SCREEN.w - 8;
  const h = SCREEN.z1 - SCREEN.z0 - 8;
  const parts = [`<rect class="fx-screen" x="4" y="4" width="${w}" height="${h}" rx="1.2"/>`];
  for (const gy of [14, 22, 30]) parts.push(`<path class="fx-grid" d="M7 ${gy}H${4 + w - 3}"/>`);
  parts.push(`<path class="fx-axis" d="M7 ${4 + h - 4}H${4 + w - 3}"/>`);
  LANES.forEach((_, i) => parts.push(`<rect class="fx-bar" data-bar="${i}" x="${11 + i * 9}" y="${4 + h - 4}" width="6" height="0"/>`));
  parts.push(`<polyline class="fx-spark" data-spark points=""/>`);
  parts.push(`<circle class="fx-live" cx="${4 + w - 4}" cy="7.6" r="1"/>`);
  return `<g transform="${k.sideMatrix([SCREEN.x, SCREEN.y], SCREEN.z1, P, "left")}">${parts.join("")}<rect class="fx-bezel" x="4" y="4" width="${w}" height="${h}" rx="1.2"/></g>`;
}

// ---------- airflow: the control cabinet, the overhead rail and a lamp over every task ----------
function airflowBack() {
  const A = AIRFLOW;
  const out = [`<path class="iso-halo" d="${k.haloOf(A, 0, 4, P)}"/>`];
  out.push(S(k.slabOf(k.insetPlan(A, -2), 0, 4, P, 3, 0.5), { tone: "lo" }));
  const seams = [26].map((z) => L(k.sideSeam(A, z, P, 3), { tone: "faint" })).join("");
  out.push(S(k.slabOf(A, 4, AIRFLOW_H - 4, P, 3, 1), { tone: "hi", inner: seams }));
  out.push(dag());
  // rail posts and the rail
  for (const x of [BEAM.x + 6, BEAM.x + BEAM.w - 6]) out.push(post(x, BEAM.y + 4, 0, BEAM_Z[0], 3));
  out.push(S(k.cylinder(A.x + A.w / 2, BEAM.y + 4, 3, AIRFLOW_H, BEAM_Z[0] - AIRFLOW_H, P, 20), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf(BEAM, BEAM_Z[0], BEAM_Z[1] - BEAM_Z[0], P, 3, 0.6), { tone: "mid" }));
  out.push(screws([BEAM.x + 6, BEAM.x + BEAM.w - 6].map((x) => [x, BEAM.y + 4]), BEAM_Z[1]));
  Object.entries(LAMPS).forEach(([name, x]) => {
    out.push(S(k.cylinder(x, BEAM.y + 4, 4.6, BEAM_Z[0] - 9, 9, P, 24), { tone: "mid" }));
    out.push(`<g data-lamp="${name}">${S(k.cylinder(x, BEAM.y + 4, 3.6, BEAM_Z[0] - 11, 2, P, 24), { tone: "mid" })}</g>`);
  });
  return out.join("");
}
// a DAG of the six tasks, drawn on the cabinet's front face
const DAG_NODES = [
  ["cron", 8, 16], ["api", 16, 16], ["dbt", 25, 16], ["split", 33, 9], ["split", 33, 16], ["split", 33, 23], ["agents", 41, 16], ["dash", 48, 16],
];
const DAG_EDGES = [[0, 1], [1, 2], [2, 3], [2, 4], [2, 5], [3, 6], [4, 6], [5, 6], [6, 7]];
function dag() {
  const A = AIRFLOW;
  const parts = [`<rect class="fx-screen" x="3" y="6" width="${A.w - 6}" height="22" rx="1"/>`];
  parts.push(`<path class="fx-edge" d="${DAG_EDGES.map(([a, b]) => `M${DAG_NODES[a][1]} ${DAG_NODES[a][2]}L${DAG_NODES[b][1]} ${DAG_NODES[b][2]}`).join("")}"/>`);
  DAG_NODES.forEach(([name, x, y]) => parts.push(`<circle class="fx-node" data-node="${name}" cx="${x}" cy="${y}" r="2"/>`));
  parts.push(`<rect class="fx-bezel" x="3" y="6" width="${A.w - 6}" height="22" rx="1"/>`);
  // buttons under the panel
  for (let i = 0; i < 4; i++) parts.push(`<circle class="fx-button" cx="${10 + i * 6}" cy="36" r="1.6"/>`);
  return `<g transform="${k.sideMatrix([A.x, A.y + A.d], AIRFLOW_H, P, "left")}">${parts.join("")}</g>`;
}

// ---------- items: rough lumps that come out as clean blocks ----------
const POOL = 32;
const ITEM_KIND = Array.from({ length: POOL }, (_, i) => [0, 1, 2, 1, 0, 2, 2, 1, 0][i % 9]);
function lump() {
  const n = 9;
  // a rough, broken chunk with a smaller shard sitting on it: unstructured raw data
  const shape = (cx, cy, rad, count) =>
    Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.35;
      const r = rad * (i % 2 ? 0.62 + rnd() * 0.2 : 0.9 + rnd() * 0.25);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });
  const h0 = 4.5 + rnd() * 2.5;
  const h1 = 2.5 + rnd() * 2;
  const ox = (rnd() - 0.5) * 3, oy = (rnd() - 0.5) * 3;
  const base = S(k.extrude(shape(0, 0, 7, 12), 0, h0, P, { convex: false }), { tone: "mid", crease: "lo" });
  const shard = S(k.extrude(shape(ox, oy, 3.8, 8), h0, h1, P, { convex: false }), { tone: "mid", crease: "lo" });
  const specks = Array.from({ length: 5 }, () => at([(rnd() - 0.5) * 6, (rnd() - 0.5) * 6, h0]).concat(0.8));
  return { svg: base + D(specks, { size: 0.5, tone: "lo" }) + shard, h: h0 + h1 };
}
function block(kind) {
  const h = KIND_H[kind];
  const plan = { x: -5.5, y: -5.5, w: 11, d: 11, r: 1.6 };
  return S(k.slabOf(plan, 0, h, P, 3, 0.5), { tone: "hi", crease: "lo" }) + L(k.planOutline(k.insetPlan(plan, 2.2), h, P, 3), { tone: "faint" });
}
// shapes are defined once and every item references them with <use>
const LUMPS = Array.from({ length: 6 }, () => lump());
const shapeDefs =
  LUMPS.map((l, i) => `<g id="fx-lump-${i}">${l.svg}</g>`).join("") + KIND_H.map((_, kind) => `<g id="fx-block-${kind}">${block(kind)}</g>`).join("");
const items = Array.from({ length: POOL }, (_, i) => {
  const li = (i * 5) % LUMPS.length;
  const kind = ITEM_KIND[i];
  const top = at([0, 0, KIND_H[kind]]);
  return `<g data-item="${i}" data-kind="${kind}" data-rough-h="${LUMPS[li].h.toFixed(1)}"><use data-rough href="#fx-lump-${li}"/><g data-clean style="display:none"><use href="#fx-block-${kind}"/><circle class="fx-stamp" cx="${top[0].toFixed(1)}" cy="${top[1].toFixed(1)}" r="1.3"/></g></g>`;
});

// ---------- painter's order ----------
// back: everything behind the belts. base: belts and the turntable (items sit on them).
// fronts: parts in front of or over the items, each with the x an item must pass before it is drawn on top of it.
const back = [
  g({ "data-station": "airflow" }, airflowBack()),
  g({ "data-station": "cron" }, cron() + `<path data-part="hand" class="iso-line" data-tone="lit" data-free="start" d="${handAt(0)}" style="stroke-width:1.2"/>`),
  g({ "data-station": "api" }, tankBack()),
  g({ "data-station": "agents" }, gantryBack()),
];
const base = [
  belt(MAIN[0], MAIN[1], 0, 20, [110, 230, 300, 470, 540]),
  drum(MAIN[0] + 1.6),
  g({ "data-station": "split" }, turntable() + `<path data-part="arm" class="iso-line" data-tone="lit" data-free="end" d="${armAt(0)}" style="stroke-width:1.4"/>`),
  ...LANES.map((y) => belt(LANE_X[0], LANE_X[1], y, 18, [626, 790])),
  `<path data-part="treads" class="iso-line" data-tone="faint" d=""/>`,
];
const fronts = [
  { xmax: 176, svg: g({ "data-station": "api" }, tankFront() + `<g data-part="gate">${gatePlate()}</g>`) },
  { xmax: TUNNEL.x + TUNNEL.w, svg: g({ "data-station": "dbt" }, tunnel()) },
  ...LANES.map((y, i) => ({ xmax: GANTRY_X + 3, svg: g({ "data-station": "agents" }, `<g data-probe="${i}">${probe(y)}</g>` + head(y)) })),
  { xmax: GANTRY_X + 5, svg: g({ "data-station": "agents" }, gantryFront()) },
  { xmax: CONSOLE.x + CONSOLE.w, svg: g({ "data-station": "dash" }, consolePart()) },
];
const slots = [`<g data-slot="0"></g>`];
fronts.forEach((f, i) => slots.push(f.svg, `<g data-slot="${i + 1}"></g>`));

// falling lumps are seen through the hopper mouth: clip them to the mouth and to everything above its rim
const mouth = G.circleOf(HOPPER_F, 18, 18.6, P);
const rimY = at([TANK.x, TANK.y, HOPPER_TOP])[1];
const clip = `<clipPath id="fx-mouth"><path d="M0 0H${W}V${rimY.toFixed(1)}H0Z${mouth}"/></clipPath>`;

const svg = k.figureSvg({
  width: W,
  height: H,
  className: "fx-svg",
  label:
    "An isometric data factory on a long bench. A cron cabinet with a clock fires on a schedule and an API pipe drops rough raw records into a database tank. The tank's gate releases them onto a conveyor that runs through a dbt wash tunnel, where they come out as clean blocks. A turntable sorts them into three lanes by size, AI agent probes check each block, and the lanes feed a console whose monitor charts the result. An overhead Airflow rail with a lamp over every station shows which task is running.",
  body: [
    `<defs>${clip}${shapeDefs}</defs>`,
    floor(),
    ...back,
    ...base,
    ...slots,
    `<g data-pool hidden>${items.join("")}</g>`,
    `<g data-slot="air" clip-path="url(#fx-mouth)"></g>`,
    g({ "data-station": "api" }, apiPipe()),
  ],
});

// ---------- live code ----------
const CFG = {
  P,
  MAIN,
  TANK,
  HOPPER_TOP,
  NOZZLE,
  NOZZLE_TIP,
  BELT,
  TUNNEL: [TUNNEL.x, TUNNEL.x + TUNNEL.w],
  TURN: [TURN.x - TURN.r, LANE_X[0]],
  LANE_X,
  LANES,
  GANTRY_X,
  KIND_H,
  FRONTS: fronts.map((f) => f.xmax),
  PROBE_REST,
  DIAL,
  CRON_H,
  TURNXY: [TURN.x, TURN.y, TURN.r],
  SCREEN_H: SCREEN.z1 - SCREEN.z0 - 8,
  SCREEN_W: SCREEN.w - 8,
};
const live = readFileSync(join(HERE, "live.js"), "utf8").replace("/*CFG*/", `const CFG = ${JSON.stringify(CFG)};`);

const STATIONS = [
  ["cron", "Cron", "starts every run on time"],
  ["api", "API + DB", "pulls raw data and lands it"],
  ["airflow", "Airflow", "orchestrates every task"],
  ["dbt", "dbt", "cleans and models it"],
  ["split", "Distribution", "splits it into tables"],
  ["agents", "AI agents", "check and enrich records"],
  ["dash", "Dashboard", "the product people use"],
];

const figure = `<figure class="fx iso" aria-label="Data factory">
  <div class="fx-plate">
    <div class="fx-corners" aria-hidden="true"><span data-corner="fig">Fig 1</span><span data-corner="title">The data factory</span><span data-corner="hint"><span class="fx-pointer">Hover a station · click to run now</span><span class="fx-touch">Swipe along the line · tap to run</span></span><span data-corner="readout" data-readout>warming up</span></div>
    <div class="fx-scroll"><div class="fx-stage" tabindex="0" role="group" aria-label="Data factory. Press Enter to trigger a run, arrow keys to step through the stations.">${svg}</div></div>
  </div>
  <figcaption class="fx-legend">
    <ol class="fx-keys">${STATIONS.map(([id, name, what], i) => `<li><button type="button" data-key="${id}"><span class="fx-num">${String(i + 1).padStart(2, "0")}</span><strong>${name}</strong><span>${what}</span></button></li>`).join("")}</ol>
  </figcaption>
</figure>`;

const kitCss = readFileSync(join(HERE, "kit", "iso.css"), "utf8")
  .split("\n")
  .filter((line) => !/iso-(plate|figure|legend|keys|key|swatch|caption)/.test(line))
  .map((line) => "    " + line)
  .join("\n");
const css = kitCss + "\n" + readFileSync(join(HERE, "factory.css"), "utf8");

// preview page
mkdirSync(join(HERE, "out"), { recursive: true });
writeFileSync(
  join(HERE, "out", "preview.html"),
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Factory preview</title><style>body{margin:0;background:#0E1A2B;font-family:system-ui,sans-serif;color:#E6EEF1;padding:40px 16px}main{max-width:1100px;margin:0 auto}${css}</style></head><body><main>${figure}</main><script>${live}</script></body></html>`,
);
console.log("svg bytes", svg.length, "figure bytes", figure.length, "live bytes", live.length);

if (!process.argv.includes("--preview")) {
  const indexPath = join(ROOT, "index.html");
  let html = readFileSync(indexPath, "utf8");
  const swap = (start, end, content) => {
    const a = html.indexOf(start);
    const b = html.indexOf(end);
    if (a < 0 || b < 0) throw new Error("missing marker " + start);
    html = html.slice(0, a + start.length) + "\n" + content + "\n" + html.slice(b);
  };
  swap("<!-- factory:figure -->", "<!-- /factory:figure -->", figure);
  swap("/* factory:css */", "/* /factory:css */", css);
  swap("// factory:js", "// /factory:js", live);
  writeFileSync(indexPath, html);
  console.log("injected into index.html");
}
