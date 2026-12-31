// The mechanical movement: what shows through an open-heart dial, a skeleton
// dial or a sapphire caseback, and the caseback itself.
//
// One layout serves every view. It is laid out in a fixed frame (seen from the
// back, balance at 6, crown at 9), then turned to wherever the balance sits and
// mirrored for the dial side. Everything runs at real speed: the balance swings
// at the chosen beat rate, the escape wheel steps once a beat and the fourth
// wheel turns once a minute.
//
// Layers, bottom to top (cached ones are redrawn only when the design changes):
//   under (cached) → lower (every frame: wheels, escapement, balance)
//   → over (cached: bridges or plate) → upper (every frame: ratchet, rotor)

import { DEG, TAU, clamp, lerp, polar, LIGHT_DEG, hashStr } from '../util.js';
import {
  metalAt, conicFrom, polishedConic, brushedConic, innerShadow, dropShadow, noShadow,
  ringsTex, raysTex, drawCentredTex, brushOverlay, grainTex, texPattern,
} from '../materials.js';
import { circleShape } from '../geometry.js';

// ---------- layout, in movement radii (fixed frame: back view, balance at 6) ----------
const PIV = {
  C: [0, 0], BR: [-0.30, -0.33], T: [0.30, -0.20], F: [0.52, 0.05],
  E: [0.264, 0.235], P: [0.161, 0.358], B: [0, 0.55], CW: [-0.67, -0.20],
};
const RB = 0.25;      // balance wheel radius
const AMP = 270;      // balance amplitude, degrees each way
const HEART = { '12': 0, '3': 90, '6': 180, '9': 270 };
const A = (r, deg) => polar(r, deg);

// gear train; ratio = turns relative to the fourth wheel (which turns once a minute)
const TRAIN = [
  { id: 'centre', at: 'C', r: 0.32, teeth: 80, spokes: 4, pin: 0.055, leaves: 12, ratio: 1 / 60 },
  { id: 'third', at: 'T', r: 0.293, teeth: 75, spokes: 4, pin: 0.04, leaves: 10, ratio: -1 / 8 },
  { id: 'fourth', at: 'F', r: 0.281, teeth: 70, spokes: 5, pin: 0.04, leaves: 10, ratio: 1 },
];
const ESCAPE = { id: 'escape', at: 'E', r: 0.1, teeth: 20, kind: 'club', spokes: 4, pin: 0.032, leaves: 7 };

// Skeleton openwork: bosses round each pivot plus curved arms out to a ring.
// PLATE is the dial-side plate, BRIDGES the back-side bridges.
const BOSSES = [['C', 0.09], ['BR', 0.12], ['T', 0.07], ['F', 0.07], ['E', 0.06], ['P', 0.055], ['B', 0.085], ['CW', 0.06]];
const PLATE = {
  ring: [0.9, 1.0],
  arms: [
    [A(0.95, 262), PIV.CW, A(0.8, 266), 0.075, 0.06],
    [PIV.CW, PIV.BR, null, 0.06, 0.07],
    [A(0.95, 338), PIV.BR, A(0.6, 330), 0.08, 0.07],
    [PIV.BR, PIV.C, A(0.1, 300), 0.07, 0.065],
    [PIV.C, PIV.T, null, 0.06, 0.055],
    [PIV.T, A(0.95, 42), A(0.62, 30), 0.055, 0.075],
    [PIV.T, PIV.F, null, 0.05, 0.05],
    [PIV.F, A(0.95, 100), null, 0.055, 0.075],
    [PIV.F, PIV.E, null, 0.045, 0.045],
    [PIV.E, PIV.P, null, 0.04, 0.04],
    [PIV.E, A(0.95, 136), A(0.62, 128), 0.045, 0.065],
    [A(0.95, 222), PIV.B, A(0.68, 232), 0.08, 0.055],
    [PIV.C, A(0.95, 246), A(0.42, 228), 0.06, 0.075],
  ],
};
const BRIDGES = {
  ring: [0.9, 1.0],
  arms: [
    [A(0.95, 300), PIV.BR, A(0.66, 316), 0.08, 0.075],
    [A(0.95, 242), PIV.BR, A(0.62, 240), 0.08, 0.075],
    [PIV.BR, PIV.CW, null, 0.05, 0.05],
    [A(0.95, 14), PIV.T, A(0.55, 8), 0.075, 0.065],
    [PIV.T, PIV.F, A(0.46, -0.12), 0.06, 0.06],
    [PIV.F, A(0.95, 116), A(0.78, 86), 0.06, 0.075],
    [PIV.C, PIV.T, A(0.2, 80), 0.055, 0.055],
    [PIV.C, A(0.95, 276), A(0.42, 268), 0.06, 0.075],
    [PIV.F, PIV.E, null, 0.045, 0.045],
    [PIV.E, PIV.P, null, 0.045, 0.045],
    [PIV.P, A(0.95, 134), A(0.62, 150), 0.05, 0.07],
    [A(0.95, 226), PIV.B, A(0.7, 206), 0.095, 0.06],
  ],
};

// Solid bridges for the closed movement (back view)
const SOLID = [
  { id: 'barrel', pts: [[-1.2, -1.2], [0.06, -1.2], [0.06, -0.44], [-0.02, -0.2], [-0.16, -0.07], [-0.42, 0.02], [-0.66, 0.0], [-1.2, -0.02]] },
  { id: 'train', pts: [[0.13, -1.2], [1.2, -1.2], [1.2, 1.2], [0.52, 1.2], [0.42, 0.8], [0.43, 0.5], [0.35, 0.39], [0.17, 0.16], [0.1, -0.05]] },
  { id: 'cock', pts: [[-1.2, 0.24], [-0.44, 0.26], [-0.34, 0.34], [-0.35, 0.62], [-0.56, 0.84], [-1.2, 0.84]] },
];
const SOLID_ARMS = [
  { id: 'centre', p0: [-0.46, 0.16], p1: [0.02, 0.02], w: 0.12 },
  { id: 'pallet', p0: [0.05, 0.3], p1: [0.29, 0.42], w: 0.1 },
  { id: 'cock-arm', p0: [-0.4, 0.47], p1: [0, 0.55], w: 0.13, w1: 0.085 },
];
const SOLID_SCREWS = [[-0.1, -0.8], [-0.78, -0.42], [-0.5, -0.1], [0.72, -0.58], [0.9, 0.12], [0.2, -0.04], [-0.64, 0.52], [-0.4, 0.15], [0.6, 0.72]];

// ---------- helpers ----------
export const movementRadius = (g) => g.dialR * 0.92;
const mvOf = (d) => d.movement || {};
const plateMetal = (d) => (['rhodium', 'gilt', 'ruthenium', 'german-silver'].includes(mvOf(d).plates) ? mvOf(d).plates : 'rhodium');
const screwMetal = (d) => (mvOf(d).screws === 'polished' ? 'steel' : mvOf(d).screws === 'gold' ? 'yellow-gold' : 'blued');
const springColour = (d) => (mvOf(d).screws === 'blued' || !mvOf(d).screws ? '#3d5fb8' : '#d6cfbd');
const isAuto = (d) => mvOf(d).winding !== 'manual';
const isSkeleton = (d) => mvOf(d).open === 'skeleton';

/** The transform from the fixed layout frame to watch millimetres for one side. */
function frameOf(d, g, side) {
  const M = movementRadius(g);
  const hA = HEART[mvOf(d).balanceAt] ?? 180;
  const front = side === 'front';
  const rot = (front ? hA - 180 : 180 - hA) * DEG;
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (p) => { const x = (front ? -p[0] : p[0]) * M, y = p[1] * M; return [x * c - y * s, x * s + y * c]; };
  return { M, P, rot: rot / DEG, front, sense: front ? 1 : -1, side };
}

/** Where the open-heart window sits on the dial (front view), or null. */
export function heartAperture(d, g) {
  if (mvOf(d).open !== 'heart') return null;
  const F = frameOf(d, g, 'front');
  const [x, y] = F.P(PIV.B);
  return { x, y, r: RB * F.M * 1.28 };
}
/** Does this side of the watch show moving parts? */
export function movementShows(d, side) {
  return side === 'back' ? mvOf(d).caseback !== 'solid' : mvOf(d).open === 'heart' || mvOf(d).open === 'skeleton';
}

/** Balance and escapement state at time t (seconds of movement time). */
export function beat(t, bph = 28800) {
  const f = bph / 7200, u = 2 * f * t;
  const k = Math.round(u), dl = u - k, w = 0.07;
  let p = clamp((dl + w) / (2 * w), 0, 1); p = p * p * (3 - 2 * p);
  const side = (n) => ((((n % 2) + 2) % 2) ? -1 : 1);
  return {
    theta: AMP * Math.sin(Math.PI * u),
    thetaAt: (tt) => AMP * Math.sin(Math.PI * 2 * f * tt),
    steps: k - 1 + p,
    fork: lerp(side(k - 1), side(k), p),
    perSec: 2 * f,
    speed: Math.abs(AMP * Math.PI * Math.cos(Math.PI * u)) * 2 * f,
  };
}

// ---------- sprites: parts drawn once per zoom level, then turned every frame ----------
const sprites = new Map();
const MAX_SPRITE = 2400;
function sprite(key, size, s, draw) {
  let q = Math.pow(1.2, Math.ceil(Math.log(Math.max(s, 0.3)) / Math.log(1.2)));
  q = Math.min(q, MAX_SPRITE / size);
  const k = `${key}|${q.toFixed(4)}`;
  let sp = sprites.get(k);
  if (!sp) {
    if (sprites.size > 160) sprites.clear();
    const px = Math.ceil(size * q) + 4;
    const c = document.createElement('canvas'); c.width = c.height = px;
    const x = c.getContext('2d');
    x.setTransform(q, 0, 0, q, px / 2, px / 2);
    draw(x, { s: q, lumePass: false });
    sp = { canvas: c, mm: px / q, px };
    sprites.set(k, sp);
  }
  return sp;
}
let tmp = null;
function tmpCanvas(px) {
  tmp ??= document.createElement('canvas');
  if (tmp.width < px) { tmp.width = tmp.height = px; }
  const t = tmp.getContext('2d');
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = 'source-over';
  t.clearRect(0, 0, px, px);
  return t;
}
let scratch = null;
function scratchCanvas(w, h) {
  scratch ??= document.createElement('canvas');
  if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; }
  return scratch;
}

// ---------- shapes ----------
function orient(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; }
/** Add a closed polygon; cw=true makes it wind clockwise on screen (so overlapping parts add up). */
function addPoly(ctx, pts, cw = true) {
  if ((orient(pts) > 0) !== cw) pts = pts.slice().reverse();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}
const circlePts = (c, r, n = 48) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * TAU), c[1] + r * Math.sin((i / n) * TAU)]);
/** A tapered curved arm from p0 to p1 (world mm), bending towards ctl. */
function armPts(p0, p1, ctl, w0, w1) {
  const c = ctl || [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
  const N = 20, L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, m = 1 - t;
    const x = m * m * p0[0] + 2 * m * t * c[0] + t * t * p1[0], y = m * m * p0[1] + 2 * m * t * c[1] + t * t * p1[1];
    const dx = 2 * m * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]), dy = 2 * m * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]);
    const l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = lerp(w0, w1, t) / 2;
    L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]);
  }
  // round ends: sweep half a turn from one side of the arm to the other
  const cap = (p, from, w, n = 7) => Array.from({ length: n }, (_, i) => { const a = from - ((i + 1) / (n + 1)) * Math.PI; return [p[0] + Math.cos(a) * w, p[1] + Math.sin(a) * w]; });
  const f1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]), f0 = Math.atan2(c[1] - p0[1], c[0] - p0[0]);
  return [...L, ...cap(p1, f1 + Math.PI / 2, w1 / 2), ...R.reverse(), ...cap(p0, f0 - Math.PI / 2, w0 / 2)];
}
function roundPoly(ctx, pts, r) {
  const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  ctx.moveTo(...m(pts[n - 1], pts[0]));
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; ctx.arcTo(p[0], p[1], ...m(p, q), r); }
  ctx.closePath();
}
function traceWork(ctx, work, F) {
  const M = F.M;
  const outer = circlePts([0, 0], work.ring[1] * M * 0.995, 120), inner = circlePts([0, 0], work.ring[0] * M, 120);
  addPoly(ctx, outer, true); addPoly(ctx, inner, false);
  for (const [id, r] of BOSSES) addPoly(ctx, circlePts(F.P(PIV[id]), r * M, 32), true);
  for (const [p0, p1, ctl, w0, w1] of work.arms) addPoly(ctx, armPts(F.P(p0), F.P(p1), ctl && F.P(ctl), w0 * M, w1 * M), true);
}
function traceSolid(ctx, F, id) {
  const M = F.M;
  const b = SOLID.find((s) => s.id === id);
  if (b) { roundPoly(ctx, b.pts.map(F.P), 0.05 * M); return; }
  const a = SOLID_ARMS.find((s) => s.id === id);
  addPoly(ctx, armPts(F.P(a.p0), F.P(a.p1), null, a.w * M, (a.w1 ?? a.w) * M), true);
  if (id === 'cock-arm') addPoly(ctx, circlePts(F.P(PIV.B), 0.085 * M, 32), true);
}
const traceAllSolid = (ctx, F) => { for (const s of SOLID) traceSolid(ctx, F, s.id); for (const a of SOLID_ARMS) traceSolid(ctx, F, a.id); };

// ---------- finishes ----------
/**
 * Polished bevels (anglage) along every edge of a shape, even one built from
 * overlapping pieces: the shape is drawn into a mask, and the mask's outside
 * throws a white glint onto the edges facing the light and a dark one opposite.
 */
function bevel(ctx, rc, trace, { width = 0.14, light = 0.85, dark = 0.55, blur = 0.04 } = {}) {
  const cv = ctx.canvas, w = cv.width, h = cv.height, m = ctx.getTransform();
  const off = scratchCanvas(w, h), o = off.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h);
  o.fillStyle = '#000'; o.fillRect(0, 0, w, h);
  o.setTransform(m); o.globalCompositeOperation = 'destination-out';
  o.beginPath(); trace(o); o.fill('nonzero');
  ctx.save();
  ctx.beginPath(); trace(ctx); ctx.clip('nonzero');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const far = w + h + 200;
  const pass = (color, dx, dy) => {
    ctx.shadowColor = color; ctx.shadowBlur = Math.max(0.5, blur * rc.s);
    ctx.shadowOffsetX = far + dx * rc.s; ctx.shadowOffsetY = dy * rc.s;
    ctx.drawImage(off, -far, 0);
  };
  pass(`rgba(255,255,255,${light})`, width, width);
  pass(`rgba(0,0,0,${dark})`, -width * 0.8, -width * 0.8);
  ctx.restore();
}

/** Perlage: overlapping little circular-grained spots, each showing a bow-tie of light. */
function perlage(ctx, rc, metal, R, { r = 0.36, depth = 0 } = {}) {
  // a few spot variants, so the pattern doesn't look stamped
  const spots = [0, 1, 2].map((v) => sprite(`perl|${metal}|${r}|${depth}|${v}`, r * 2.1, rc.s, (x) => {
    const g = conicFrom(x, LIGHT_DEG + 90 + (v - 1) * 14);
    const lift = -depth * 0.25 + (v - 1) * 0.03;
    for (const [o, t] of [[0, 0.8], [0.13, 0.58], [0.25, 0.38], [0.38, 0.58], [0.5, 0.78], [0.63, 0.57], [0.75, 0.36], [0.88, 0.57], [1, 0.8]]) g.addColorStop(o, metalAt(metal, t + lift));
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
    drawCentredTex(x, { s: 40 }, ringsTex(), r, 0.5);
    x.strokeStyle = 'rgba(0,0,0,0.1)'; x.lineWidth = r * 0.05; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke();
  }));
  const step = r * 1.1, rows = Math.ceil((R * 2) / (step * 0.82)) + 2, rnd = mulberry(7);
  for (let j = 0; j < rows; j++) {
    const y = -R - step + j * step * 0.82;
    for (let x = -R - step + (j % 2) * step * 0.5; x < R + step; x += step) {
      if (x * x + y * y > (R + r) * (R + r)) continue;
      const sp = spots[(rnd() * 3) | 0], jx = (rnd() - 0.5) * r * 0.25, jy = (rnd() - 0.5) * r * 0.25;
      ctx.drawImage(sp.canvas, x + jx - sp.mm / 2, y + jy - sp.mm / 2, sp.mm, sp.mm);
    }
  }
}
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Côtes de Genève: broad parallel waves, each lighter in the middle, with fine arcs from the cutting wheel. */
function geneva(ctx, rc, metal, R, { angle = 62, width = 1.15 } = {}) {
  ctx.save();
  ctx.rotate(angle * DEG);
  const n = Math.ceil(R / width) + 1;
  for (let i = -n; i <= n; i++) {
    const x0 = i * width - width / 2;
    const gr = ctx.createLinearGradient(x0, 0, x0 + width, 0);
    gr.addColorStop(0, metalAt(metal, 0.36)); gr.addColorStop(0.16, metalAt(metal, 0.6)); gr.addColorStop(0.48, metalAt(metal, 0.94));
    gr.addColorStop(0.78, metalAt(metal, 0.62)); gr.addColorStop(1, metalAt(metal, 0.38));
    ctx.fillStyle = gr; ctx.fillRect(x0, -R, width + 0.01, R * 2);
    // the arcs left by the turning wheel
    ctx.lineWidth = Math.max(0.012, 0.6 / rc.s);
    for (let a = 0; a < 7; a++) {
      ctx.strokeStyle = a % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
      const rr = width * 1.6 + a * width * 0.13;
      for (let yc = -R - rr; yc < R + rr; yc += rr * 1.6) {
        ctx.beginPath(); ctx.arc(x0 + width / 2 - rr, yc, rr, -0.42, 0.42); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Côtes circulaires: the same waves bent into rings round a point (used on rotors). */
function genevaRings(ctx, metal, R, width = 1.0) {
  for (let r0 = 0; r0 < R; r0 += width) {
    const gr = ctx.createRadialGradient(0, 0, r0, 0, 0, r0 + width);
    gr.addColorStop(0, metalAt(metal, 0.38)); gr.addColorStop(0.45, metalAt(metal, 0.92)); gr.addColorStop(1, metalAt(metal, 0.4));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, r0 + width, 0, TAU); ctx.arc(0, 0, r0, 0, TAU, true); ctx.fill();
  }
}

/** The surface of plates and bridges, clipped to whatever path is current. */
function surface(ctx, rc, d, metal, R, kind) {
  ctx.fillStyle = metalAt(metal, 0.55); ctx.fillRect(-R, -R, R * 2, R * 2);
  if (kind === 'geneva') geneva(ctx, rc, metal, R);
  else if (kind === 'perlage') perlage(ctx, rc, metal, R, { r: 0.4 });
  else {
    // frosted: fine grain with a soft light from the upper left
    const gr = ctx.createLinearGradient(-R, -R, R, R);
    gr.addColorStop(0, metalAt(metal, 0.72)); gr.addColorStop(1, metalAt(metal, 0.42));
    ctx.fillStyle = gr; ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = texPattern(ctx, rc, grainTex(), 0, 0.6); ctx.fillRect(-R, -R, R * 2, R * 2); ctx.restore();
  }
}

// ---------- small parts ----------
function jewel(ctx, rc, x, y, r, { sink = 'plate', metal = 'rhodium' } = {}) {
  ctx.save();
  // polished sink round the jewel
  const sr = r * 1.7;
  const sg = conicFrom(ctx, LIGHT_DEG + 180, x, y);
  for (const [o, t] of [[0, 0.2], [0.25, 0.75], [0.5, 1], [0.75, 0.7], [1, 0.2]]) sg.addColorStop(o, metalAt(sink === 'gold' ? 'yellow-gold' : metal, t));
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, sr, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = sr * 0.08; ctx.stroke();
  // the ruby
  const rg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
  rg.addColorStop(0, '#ffa0b4'); rg.addColorStop(0.35, '#e0244f'); rg.addColorStop(0.75, '#8e0b2b'); rg.addColorStop(1, '#3d0012');
  ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // oil sink and the pivot hole
  ctx.fillStyle = 'rgba(40,0,10,0.55)'; ctx.beginPath(); ctx.arc(x, y, r * 0.36, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a0006'; ctx.beginPath(); ctx.arc(x, y, r * 0.14, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(x - r * 0.42, y - r * 0.45, r * 0.2, r * 0.12, -0.7, 0, TAU); ctx.fill();
  ctx.restore();
}

function screw(ctx, rc, x, y, r, metal, slot = 30) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(x + r * 0.05, y + r * 0.08, r * 1.16, 0, TAU); ctx.fill();
  dropShadow(ctx, rc, 0.1, 0.5);
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.42, r * 0.05, x, y, r * 1.05);
  g.addColorStop(0, metalAt(metal, 1)); g.addColorStop(0.35, metalAt(metal, 0.66)); g.addColorStop(0.8, metalAt(metal, 0.3)); g.addColorStop(1, metalAt(metal, 0.12));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  noShadow(ctx);
  ctx.translate(x, y); ctx.rotate(slot * DEG);
  ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(-r * 0.98, -r * 0.13, r * 1.96, r * 0.26);
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-r * 0.9, r * 0.13, r * 1.8, r * 0.07);
  ctx.restore();
}

/** Shock protection: a lyre-shaped spring round the balance cap jewel. */
function incabloc(ctx, rc, x, y, r, rot) {
  jewel(ctx, rc, x, y, r * 0.55, { sink: 'gold' });
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot * DEG);
  ctx.strokeStyle = metalAt('steel', 0.85); ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.95);
  ctx.bezierCurveTo(-r * 1.35, -r * 0.55, -r * 1.25, r * 0.95, 0, r * 1.05);
  ctx.bezierCurveTo(r * 1.25, r * 0.95, r * 1.35, -r * 0.55, r * 0.62, -r * 0.95);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = r * 0.05; ctx.stroke();
  ctx.restore();
}

function engrave(ctx, text, x, y, rot, size, { color = '#d9b66a', font = '"Barlow Condensed"', weight = 600, spacing = 0.1 } = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot * DEG);
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * spacing}px`;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(text, -size * 0.03, -size * 0.04);
  ctx.fillStyle = color; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------- wheels ----------
function gearPath(x, r, teeth, kind = 'gear') {
  const p = TAU / teeth;
  const depth = kind === 'club' ? r * 0.32 : kind === 'ratchet' ? r * 0.075 : Math.min(r * 0.085, (TAU * r / teeth) * 0.7);
  const root = r - depth;
  x.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = i * p;
    const pt = (rr, aa, first) => { const X = Math.cos(aa) * rr, Y = Math.sin(aa) * rr; if (first) x.moveTo(X, Y); else x.lineTo(X, Y); };
    if (kind === 'club') {
      pt(root, a, i === 0); pt(root + depth * 0.3, a + p * 0.14); pt(r, a + p * 0.44); pt(r * 0.995, a + p * 0.56);
      pt(root + depth * 0.62, a + p * 0.5); pt(root, a + p * 0.62);
    } else if (kind === 'ratchet') {
      pt(root, a, i === 0); pt(r, a + p * 0.86); pt(root, a + p * 0.92);
    } else {
      pt(root, a, i === 0); pt(root, a + p * 0.12); pt(r - depth * 0.3, a + p * 0.26); pt(r, a + p * 0.36);
      pt(r, a + p * 0.5); pt(r - depth * 0.3, a + p * 0.6); pt(root, a + p * 0.74);
    }
  }
  x.closePath();
  return root;
}
function windowsPath(x, inner, outer, spokes, sw) {
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * TAU) / spokes + 0.4, a1 = ((i + 1) * TAU) / spokes + 0.4;
    const dO = Math.asin(Math.min(0.9, sw / 2 / outer)), dI = Math.asin(Math.min(0.9, sw / 2 / inner));
    if (a1 - a0 - 2 * dI <= 0.05) continue;
    x.moveTo(Math.cos(a0 + dI) * inner, Math.sin(a0 + dI) * inner);
    x.arc(0, 0, outer, a0 + dO, a1 - dO);
    x.arc(0, 0, inner, a1 - dI, a0 + dI, true);
    x.closePath();
  }
}
function wheelSprites(rc, spec, r, M, metal) {
  const size = r * 2 + 0.2, key = `${spec.kind || 'gear'}|${spec.teeth}|${spec.spokes || 0}|${r.toFixed(3)}|${spec.pin || 0}`;
  const inner = r * 0.24, rimIn = (rr) => rr - r * 0.1;
  const shape = sprite(`wshape|${key}`, size, rc.s, (x) => {
    x.fillStyle = '#000';
    const root = gearPath(x, r, spec.teeth, spec.kind); x.fill();
    if (spec.spokes) { x.globalCompositeOperation = 'destination-out'; x.beginPath(); windowsPath(x, inner, rimIn(root), spec.spokes, r * 0.12); x.fill(); }
  });
  const lit = sprite(`wlit|${metal}|${r.toFixed(3)}`, size, rc.s, (x, s) => {
    const g = conicFrom(x, LIGHT_DEG + 90);
    for (const [o, t] of [[0, 0.88], [0.12, 0.62], [0.25, 0.36], [0.38, 0.62], [0.5, 0.86], [0.62, 0.6], [0.75, 0.32], [0.88, 0.6], [1, 0.88]]) g.addColorStop(o, metalAt(metal, t));
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r + 0.1, 0, TAU); x.fill();
    drawCentredTex(x, s, ringsTex(), r + 0.1, 0.8);
  });
  const detail = sprite(`wdet|${key}|${M.toFixed(3)}`, size, rc.s, (x) => {
    const root = gearPath(x, r, spec.teeth, spec.kind);
    x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = Math.max(0.02, r * 0.008); x.stroke();
    if (spec.spokes) {
      x.beginPath(); windowsPath(x, inner, rimIn(root), spec.spokes, r * 0.12);
      x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = r * 0.03; x.stroke();
      x.save(); x.translate(r * 0.012, r * 0.012); x.strokeStyle = 'rgba(255,255,255,0.28)'; x.lineWidth = r * 0.012; x.stroke(); x.restore();
    }
    if (spec.pin) {
      const pr = spec.pin * M;
      x.save(); x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = pr * 2;
      gearPath(x, pr, spec.leaves || 8);
      const pg = x.createRadialGradient(-pr * 0.3, -pr * 0.3, 0, 0, 0, pr);
      pg.addColorStop(0, metalAt('steel', 1)); pg.addColorStop(0.6, metalAt('steel', 0.6)); pg.addColorStop(1, metalAt('steel', 0.25));
      x.fillStyle = pg; x.fill(); x.restore();
      x.fillStyle = metalAt('steel', 0.9); x.beginPath(); x.arc(0, 0, pr * 0.38, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = pr * 0.08; x.stroke();
    }
  });
  return { shape, lit, detail };
}
/**
 * Draw a wheel turned to `deg`. The grain light stays put while the teeth and
 * spokes turn, as it does on a real wheel with circular graining.
 */
function drawWheel(ctx, rc, spec, M, metal, x, y, deg, flip = false, shadow = 0.35) {
  const r = spec.r * M;
  const { shape, lit, detail } = wheelSprites(rc, spec, r, M, metal);
  const px = shape.px, t = tmpCanvas(px);
  t.drawImage(lit.canvas, 0, 0);
  t.globalCompositeOperation = 'destination-in';
  t.translate(px / 2, px / 2); t.rotate(deg * DEG); if (flip) t.scale(-1, 1); t.translate(-px / 2, -px / 2);
  t.drawImage(shape.canvas, 0, 0);
  t.globalCompositeOperation = 'source-atop';
  t.drawImage(detail.canvas, 0, 0);
  ctx.save();
  if (shadow) dropShadow(ctx, rc, shadow, 0.5);
  ctx.drawImage(tmp, 0, 0, px, px, x - shape.mm / 2, y - shape.mm / 2, shape.mm, shape.mm);
  ctx.restore();
}

// ---------- balance, hairspring, escapement ----------
function hairspring(ctx, rc, x, y, R, th, base, color, studAngle) {
  const turns = 11, r0 = R * 0.17, r1 = R * 0.6, N = turns * 36;
  ctx.save();
  ctx.lineWidth = Math.max(0.022, 0.85 / rc.s);
  ctx.strokeStyle = color; ctx.lineJoin = 'round';
  ctx.beginPath();
  let lx = 0, ly = 0;
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const a = base + f * turns * TAU + (1 - f) * th * DEG;
    const rr = r0 + (r1 - r0) * f;
    lx = x + Math.cos(a) * rr; ly = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(lx, ly); else ctx.moveTo(lx, ly);
  }
  // overcoil up to the stud
  const sx = x + Math.cos(studAngle) * R * 0.72, sy = y + Math.sin(studAngle) * R * 0.72;
  ctx.quadraticCurveTo(x + Math.cos(studAngle - 0.6) * R * 0.78, y + Math.sin(studAngle - 0.6) * R * 0.78, sx, sy);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth *= 0.4; ctx.stroke();
  // stud
  ctx.translate(sx, sy); ctx.rotate(studAngle);
  ctx.fillStyle = metalAt('steel', 0.7); ctx.fillRect(-R * 0.05, -R * 0.04, R * 0.1, R * 0.08);
  ctx.restore();
}

function balanceWheel(ctx, rc, x, y, R, angles, base, toFork) {
  // rim: a ring of glucydur, lit from the upper left (it looks the same however it turns)
  ctx.save();
  dropShadow(ctx, rc, 0.45, 0.45);
  const g = conicFrom(ctx, LIGHT_DEG + 180, x, y);
  for (const [o, t] of [[0, 0.25], [0.2, 0.7], [0.45, 0.98], [0.62, 0.62], [0.8, 0.3], [1, 0.25]]) g.addColorStop(o, metalAt('glucydur', t));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.arc(x, y, R * 0.86, 0, TAU, true); ctx.fill('evenodd');
  noShadow(ctx);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = R * 0.012;
  ctx.beginPath(); ctx.arc(x, y, R * 0.86, 0, TAU); ctx.stroke();
  ctx.restore();
  // arms and rim screws, smeared across the frame when it swings fast
  const n = angles.length, a0 = n > 1 ? Math.min(1, 1.6 / n) : 1;
  for (let j = 0; j < n; j++) {
    ctx.save();
    ctx.globalAlpha = j === 0 ? Math.max(a0, 0.6) : a0;
    ctx.translate(x, y); ctx.rotate(base + angles[j] * DEG);
    const ag = ctx.createLinearGradient(0, -R * 0.07, 0, R * 0.07);
    ag.addColorStop(0, metalAt('glucydur', 0.85)); ag.addColorStop(0.5, metalAt('glucydur', 0.55)); ag.addColorStop(1, metalAt('glucydur', 0.25));
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.roundRect(-R * 0.9, -R * 0.055, R * 1.8, R * 0.11, R * 0.03); ctx.fill();
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * TAU + TAU / 16;
      const sx = Math.cos(a) * R * 0.99, sy = Math.sin(a) * R * 0.99;
      const sg = ctx.createRadialGradient(sx - R * 0.02, sy - R * 0.02, 0, sx, sy, R * 0.06);
      sg.addColorStop(0, metalAt('yellow-gold', 1)); sg.addColorStop(1, metalAt('yellow-gold', 0.3));
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, R * 0.055, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // collet and roller with its impulse jewel
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = metalAt('steel', 0.8); ctx.beginPath(); ctx.arc(0, 0, R * 0.14, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = R * 0.015; ctx.stroke();
  ctx.rotate(toFork + angles[0] * DEG);
  ctx.fillStyle = '#c21d45'; ctx.fillRect(R * 0.07, -R * 0.022, R * 0.06, R * 0.044);
  ctx.fillStyle = metalAt('steel', 1); ctx.beginPath(); ctx.arc(0, 0, R * 0.05, 0, TAU); ctx.fill();
  ctx.restore();
}

function palletFork(ctx, rc, F, b) {
  const M = F.M, [px, py] = F.P(PIV.P), [bx, by] = F.P(PIV.B);
  const ax = Math.atan2(by - py, bx - px);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(ax + b.fork * 6 * DEG * F.sense); ctx.scale(M, M);
  dropShadow(ctx, { s: rc.s * M }, 0.012, 0.45);
  const steel = ctx.createLinearGradient(0, -0.03, 0, 0.03);
  steel.addColorStop(0, metalAt('steel', 0.95)); steel.addColorStop(0.5, metalAt('steel', 0.6)); steel.addColorStop(1, metalAt('steel', 0.3));
  ctx.fillStyle = steel;
  ctx.beginPath();
  // the lever and its fork
  ctx.moveTo(-0.02, -0.018); ctx.lineTo(0.19, -0.011); ctx.lineTo(0.237, -0.017); ctx.lineTo(0.237, -0.006); ctx.lineTo(0.207, -0.006);
  ctx.lineTo(0.207, 0.006); ctx.lineTo(0.237, 0.006); ctx.lineTo(0.237, 0.017); ctx.lineTo(0.19, 0.011); ctx.lineTo(-0.02, 0.018); ctx.closePath();
  // the anchor with its two pallet arms
  for (const s of [-1, 1]) {
    ctx.moveTo(0.005, s * 0.012); ctx.lineTo(-0.07, s * 0.07); ctx.lineTo(-0.088, s * 0.058); ctx.lineTo(-0.02, 0);
  }
  ctx.fill();
  noShadow(ctx);
  // pallet stones
  ctx.fillStyle = '#c8204a';
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(-0.085, s * 0.064); ctx.rotate(s * -0.7); ctx.fillRect(-0.016, -0.006, 0.03, 0.012); ctx.restore(); }
  ctx.fillStyle = metalAt('steel', 0.95); ctx.beginPath(); ctx.arc(0, 0, 0.016, 0, TAU); ctx.fill();
  ctx.restore();
}

function balanceAssembly(ctx, rc, d, F, b, blurSec) {
  const M = F.M, R = RB * M, [x, y] = F.P(PIV.B), [px, py] = F.P(PIV.P);
  const toFork = Math.atan2(py - y, px - x);
  const base = toFork + Math.PI / 2;
  const travel = b.speed * blurSec;
  const n = clamp(Math.ceil(travel / 14), 1, 7);
  const angles = [];
  for (let j = 0; j < n; j++) angles.push(b.thetaAt(b.t - (j * blurSec) / n) * F.sense);
  // the stud sits on the cock, towards its base
  const [cx, cy] = F.P([-0.3, 0.5]);
  const stud = Math.atan2(cy - y, cx - x);
  const spring = () => hairspring(ctx, rc, x, y, R, angles[0], base, springColour(d), stud);
  if (F.front) { spring(); balanceWheel(ctx, rc, x, y, R, angles, base, toFork); }
  else { balanceWheel(ctx, rc, x, y, R, angles, base, toFork); spring(); }
}

// ---------- barrel and rotor ----------
function barrel(ctx, rc, F, metal) {
  const M = F.M, [x, y] = F.P(PIV.BR), r = 0.39 * M;
  ctx.save();
  ctx.translate(x, y);
  dropShadow(ctx, rc, 0.4, 0.5);
  gearPath(ctx, r, 84);
  const g = conicFrom(ctx, LIGHT_DEG + 90);
  for (const [o, t] of [[0, 0.85], [0.25, 0.35], [0.5, 0.82], [0.75, 0.3], [1, 0.85]]) g.addColorStop(o, metalAt('brass', t));
  ctx.fillStyle = g; ctx.fill();
  noShadow(ctx);
  // the mainspring, seen through the drum's windows
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, TAU); ctx.clip();
  ctx.fillStyle = '#141518'; ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.lineWidth = r * 0.03;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? 'rgba(170,185,215,0.55)' : '#3b4048';
    ctx.beginPath();
    for (let i = 0; i <= 600; i++) {
      const f = i / 600, a = f * 9 * TAU, rr = r * (0.22 + 0.62 * f) + (pass ? r * 0.008 : 0);
      const X = Math.cos(a) * rr, Y = Math.sin(a) * rr;
      i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // drum cover with three windows
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, 0, TAU);
  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * TAU + 0.3, a1 = a0 + TAU / 3 - 0.55;
    ctx.moveTo(Math.cos(a0) * r * 0.3, Math.sin(a0) * r * 0.3);
    ctx.arc(0, 0, r * 0.78, a0, a1); ctx.arc(0, 0, r * 0.3, a1, a0, true); ctx.closePath();
  }
  const cg = conicFrom(ctx, LIGHT_DEG + 90);
  for (const [o, t] of [[0, 0.9], [0.25, 0.4], [0.5, 0.88], [0.75, 0.35], [1, 0.9]]) cg.addColorStop(o, metalAt(metal, t));
  ctx.fillStyle = cg; ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = r * 0.012; ctx.stroke();
  ctx.restore();
}

function rotorPath(c, M) {
  const Ro = M * 0.985, hub = M * 0.2;
  c.moveTo(Ro, -0.02 * M); c.arc(0, 0, Ro, -0.02, Math.PI + 0.02); c.closePath();
  c.moveTo(hub, 0); c.arc(0, 0, hub, 0, TAU);
}
function rotorSprite(rc, d, M) {
  const style = ['geneva', 'openwork', 'gold'].includes(mvOf(d).rotor) ? mvOf(d).rotor : 'geneva';
  const metal = style === 'gold' ? 'yellow-gold' : plateMetal(d);
  return sprite(`rotor|${style}|${metal}|${M.toFixed(3)}|${mvOf(d).screws}|${isAuto(d)}`, M * 2.02, rc.s, (x, s) => {
    const Ro = M * 0.985;
    x.save();
    x.beginPath(); rotorPath(x, M); x.clip();
    if (style === 'gold') {
      const g = conicFrom(x, LIGHT_DEG);
      for (const [o, t] of [[0, 0.9], [0.2, 0.45], [0.5, 0.75], [0.8, 0.4], [1, 0.9]]) g.addColorStop(o, metalAt(metal, t));
      x.fillStyle = g; x.fillRect(-Ro, -Ro, Ro * 2, Ro * 2);
      drawCentredTex(x, s, raysTex(), Ro, 0.7);
    } else {
      genevaRings(x, metal, Ro, M * 0.075);
    }
    // the heavy rim, in dark tungsten (or the rotor's own gold)
    x.beginPath(); x.arc(0, 0, Ro, -0.02, Math.PI + 0.02); x.arc(0, 0, M * 0.8, Math.PI + 0.02, -0.02, true); x.closePath();
    const rg = conicFrom(x, LIGHT_DEG);
    for (const [o, t] of [[0, 0.98], [0.12, 0.7], [0.3, 0.42], [0.5, 0.82], [0.68, 0.45], [0.85, 0.72], [1, 0.98]]) rg.addColorStop(o, metalAt(metal, t));
    x.fillStyle = rg; x.fill();
    drawCentredTex(x, s, ringsTex(), Ro, 0.6);
    x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = M * 0.008;
    x.beginPath(); x.arc(0, 0, M * 0.8, -0.02, Math.PI + 0.02); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.4)'; x.lineWidth = M * 0.004;
    x.beginPath(); x.arc(0, 0, M * 0.806, -0.02, Math.PI + 0.02); x.stroke();
    x.restore();
    if (style === 'openwork') {
      x.save(); x.globalCompositeOperation = 'destination-out';
      for (const [a0, a1] of [[0.22, 0.95], [1.12, 2.02], [2.19, 2.92]]) {
        x.beginPath(); x.arc(0, 0, M * 0.72, a0, a1); x.arc(0, 0, M * 0.32, a1, a0, true); x.closePath(); x.fill();
      }
      x.restore();
    }
    // engraving along the arc
    const text = 'CLAUDELIER', size = M * 0.085;
    x.save();
    x.font = `600 ${size}px "Barlow Condensed", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const R1 = style === 'openwork' ? M * 0.88 : M * 0.62;
    const step = (size * 0.72) / R1;
    [...text].forEach((ch, i) => {
      const a = Math.PI / 2 + (((text.length - 1) / 2 - i) * step);
      x.save(); x.translate(Math.cos(a) * R1, Math.sin(a) * R1); x.rotate(a - Math.PI / 2);
      x.fillStyle = style === 'openwork' ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.55)'; x.fillText(ch, 0, 0);
      if (style !== 'openwork') { x.fillStyle = style === 'gold' ? metalAt('yellow-gold', 0.35) : '#d9b66a'; x.fillText(ch, 0.03, 0.03); }
      x.restore();
    });
    if (style !== 'openwork') {
      const sub = 'AUTOMATIC · 25 JEWELS', s2 = M * 0.05, R2 = M * 0.47, st2 = (s2 * 0.66) / R2;
      x.font = `500 ${s2}px "Barlow Condensed", sans-serif`;
      [...sub].forEach((ch, i) => {
        const a = Math.PI / 2 + (((sub.length - 1) / 2 - i) * st2);
        x.save(); x.translate(Math.cos(a) * R2, Math.sin(a) * R2); x.rotate(a - Math.PI / 2);
        x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillText(ch, 0, 0); x.restore();
      });
    }
    x.restore();
    // hub: ball bearing and three screws
    const hub = M * 0.2;
    const hg = conicFrom(x, LIGHT_DEG + 180);
    for (const [o, t] of [[0, 0.3], [0.25, 0.8], [0.5, 1], [0.75, 0.7], [1, 0.3]]) hg.addColorStop(o, metalAt('steel', t));
    x.fillStyle = hg; x.beginPath(); x.arc(0, 0, hub, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = M * 0.008; x.stroke();
    x.fillStyle = '#2a2c30'; x.beginPath(); x.arc(0, 0, hub * 0.62, 0, TAU); x.fill();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU, bx = Math.cos(a) * hub * 0.5, by = Math.sin(a) * hub * 0.5;
      const bg = x.createRadialGradient(bx - hub * 0.03, by - hub * 0.03, 0, bx, by, hub * 0.09);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#5e636a');
      x.fillStyle = bg; x.beginPath(); x.arc(bx, by, hub * 0.085, 0, TAU); x.fill();
    }
    x.fillStyle = metalAt('steel', 0.85); x.beginPath(); x.arc(0, 0, hub * 0.36, 0, TAU); x.fill();
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i - 1) * 0.55, sx = Math.cos(a) * M * 0.27, sy = Math.sin(a) * M * 0.27;
      screw(x, s, sx, sy, M * 0.035, screwMetal(d), 20 + i * 50);
    }
  });
}
function rotorShadow(rc, M) {
  return sprite(`rotorsh|${M.toFixed(3)}`, M * 2.3, rc.s, (x, s) => {
    const far = M * 6;
    x.save(); x.translate(-far, 0);
    x.shadowColor = 'rgba(0,0,0,0.85)'; x.shadowBlur = M * 0.06 * s.s; x.shadowOffsetX = far * s.s;
    x.fillStyle = '#000'; x.beginPath(); rotorPath(x, M); x.fill();
    x.restore();
  });
}
function drawRotor(ctx, rc, d, M, phiDeg) {
  const sh = rotorShadow(rc, M), sp = rotorSprite(rc, d, M);
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.translate(M * 0.035, M * 0.05); ctx.rotate(phiDeg * DEG);
  ctx.drawImage(sh.canvas, -sh.mm / 2, -sh.mm / 2, sh.mm, sh.mm);
  ctx.restore();
  ctx.save();
  ctx.rotate(phiDeg * DEG);
  ctx.drawImage(sp.canvas, -sp.mm / 2, -sp.mm / 2, sp.mm, sp.mm);
  ctx.restore();
  // light from the studio, which stays put while the rotor turns
  ctx.save();
  ctx.rotate(phiDeg * DEG); ctx.beginPath(); rotorPath(ctx, M); ctx.rotate(-phiDeg * DEG); ctx.clip();
  const lg = ctx.createLinearGradient(-M, -M, M, M);
  lg.addColorStop(0, 'rgba(255,255,255,0.22)'); lg.addColorStop(0.5, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = lg; ctx.fillRect(-M, -M, M * 2, M * 2);
  ctx.restore();
}

// ---------- the whole movement, one layer at a time ----------
const STILL = { t: 0.031, phi: 0, ratchet: 0, blur: 0 };

/**
 * Draw one layer of the movement for one side.
 * layer: 'under' | 'over' (cached) or 'lower' | 'upper' (every frame).
 * Expects the caller to have clipped to the dial (front) or caseback window (back).
 */
export function drawMovement(ctx, rc, d, g, env, side, layer) {
  const F = frameOf(d, g, side), M = F.M, metal = plateMetal(d);
  const mv = env?.mv || STILL;
  const skeleton = isSkeleton(d), open = mvOf(d).open;
  const deco = ['geneva', 'perlage', 'frosted'].includes(mvOf(d).deco) ? mvOf(d).deco : 'geneva';
  const sm = screwMetal(d);

  if (layer === 'under') {
    const R = Math.max(M, g.dialR, g.R) * 1.05;
    // deep in the case: dark, lit a little from the top
    const deep = ctx.createRadialGradient(-M * 0.3, -M * 0.4, 0, 0, 0, R);
    deep.addColorStop(0, '#2a2c30'); deep.addColorStop(1, '#08090a');
    ctx.fillStyle = deep; ctx.fillRect(-R, -R, R * 2, R * 2);
    if (side === 'back') drawSpacer(ctx, rc, d, g);
    if (side === 'front' && !skeleton) {
      // looking through the heart: the underside of the balance cock
      ctx.save();
      ctx.beginPath(); traceSolid(ctx, F, 'cock'); traceSolid(ctx, F, 'cock-arm');
      ctx.fillStyle = metalAt(metal, 0.28); ctx.fill('nonzero');
      ctx.restore();
      const [bx, by] = F.P(PIV.B);
      jewel(ctx, rc, bx, by, M * 0.022, { metal });
      return;
    }
    if (skeleton) {
      // the far side's openwork, dim and out of focus, then the barrel with its spring
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); traceWork(ctx, side === 'front' ? BRIDGES : PLATE, F);
      ctx.fillStyle = metalAt(metal, 0.14); ctx.fill('nonzero');
      ctx.restore();
      barrel(ctx, rc, F, metal);
      return;
    }
    // back, closed: the main plate with perlage and a sink for the balance
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, M, 0, TAU); ctx.clip();
    perlage(ctx, rc, metal, M, { r: 0.45 * M / 13 });
    const [bx, by] = F.P(PIV.B);
    ctx.beginPath(); ctx.arc(bx, by, RB * M * 1.12, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
    innerShadow(ctx, rc, (c) => c.arc(bx, by, RB * M * 1.12, 0, TAU), { blur: 0.5, dx: 0.25, dy: 0.35, strength: 0.6 });
    ctx.restore();
    return;
  }

  if (layer === 'lower') {
    const b = beat(mv.t, mvOf(d).bph || 28800);
    b.t = mv.t;
    const fourth = (6 * b.steps) / b.perSec; // degrees, seen from the dial
    const showTrain = skeleton || side === 'back';
    if (showTrain) {
      for (const w of TRAIN) {
        const [x, y] = F.P(PIV[w.at]);
        drawWheel(ctx, rc, w, M, 'brass', x, y, fourth * w.ratio * F.sense + w.r * 300, false, 0.3);
      }
      const [ex, ey] = F.P(PIV.E);
      drawWheel(ctx, rc, ESCAPE, M, 'steel', ex, ey, -9 * b.steps * F.sense, F.front, 0.25);
      palletFork(ctx, rc, F, b);
    }
    balanceAssembly(ctx, rc, d, F, b, mv.blur || 0);
    return;
  }

  if (layer === 'over') {
    if (side === 'front' && !skeleton) {
      // the dial-side plate, cut away round the balance
      const [bx, by] = F.P(PIV.B), hole = RB * M * 1.1;
      const trace = (c) => { c.arc(0, 0, M * 1.2, 0, TAU); c.moveTo(bx + hole, by); c.arc(bx, by, hole, 0, TAU, true); };
      ctx.save();
      ctx.beginPath(); trace(ctx); ctx.clip('nonzero');
      perlage(ctx, rc, metal, M * 1.2, { r: 0.42 * M / 13 });
      ctx.restore();
      bevel(ctx, rc, trace, { width: 0.1 });
      innerShadow(ctx, rc, (c) => c.arc(bx, by, hole, 0, TAU), { blur: 0.6, dx: 0.3, dy: 0.45, strength: 0.65 });
      return;
    }
    if (skeleton) {
      const work = side === 'front' ? PLATE : BRIDGES;
      const trace = (c) => traceWork(c, work, F);
      ctx.save(); ctx.beginPath(); trace(ctx); dropShadow(ctx, rc, 0.9, 0.65, 1.3); ctx.fillStyle = metalAt(metal, 0.5); ctx.fill('nonzero'); ctx.restore();
      ctx.save(); ctx.beginPath(); trace(ctx); ctx.clip('nonzero');
      surface(ctx, rc, d, metal, M * 1.05, deco === 'geneva' ? 'frosted' : deco);
      ctx.restore();
      bevel(ctx, rc, trace, { width: 0.16, light: 0.95, dark: 0.6 });
      for (const id of ['T', 'F', 'E', 'P']) { const [x, y] = F.P(PIV[id]); jewel(ctx, rc, x, y, M * 0.022, { metal }); }
      const [bx, by] = F.P(PIV.B); incabloc(ctx, rc, bx, by, M * 0.045, F.rot);
      for (const arm of work.arms) for (const p of [arm[0], arm[1]]) if (Math.hypot(...p) > 0.9) { const [x, y] = F.P(A(0.95, angleOfL(p))); screw(ctx, rc, x, y, M * 0.032, sm, 40); }
      const [cx, cy] = F.P(PIV.C); screw(ctx, rc, cx, cy, M * 0.045, 'steel', 10);
      return;
    }
    // back, closed: solid bridges
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, M * 0.995, 0, TAU); ctx.clip();
    const all = (c) => traceAllSolid(c, F);
    ctx.save(); ctx.beginPath(); all(ctx); dropShadow(ctx, rc, 0.8, 0.6, 1.2); ctx.fillStyle = metalAt(metal, 0.5); ctx.fill('nonzero'); ctx.restore();
    ctx.save(); ctx.beginPath(); all(ctx); ctx.clip('nonzero');
    surface(ctx, rc, d, metal, M, deco);
    ctx.restore();
    bevel(ctx, rc, all, { width: 0.13 });
    // regulator and its + − scale on the cock
    const [bx, by] = F.P(PIV.B), [tx, ty] = F.P([-0.31, 0.44]);
    ctx.save();
    ctx.strokeStyle = metalAt('steel', 0.95); ctx.lineWidth = M * 0.012; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = M * 0.004; ctx.stroke();
    ctx.restore();
    const [mx, my] = F.P([-0.36, 0.4]), [px2, py2] = F.P([-0.36, 0.5]);
    engrave(ctx, '−', mx, my, F.rot, M * 0.06); engrave(ctx, '+', px2, py2, F.rot, M * 0.06);
    // jewels, screws, engraving
    for (const id of ['T', 'F', 'E', 'P']) { const [x, y] = F.P(PIV[id]); jewel(ctx, rc, x, y, M * 0.024, { metal }); }
    const [cx, cy] = F.P([0.02, 0.02]); jewel(ctx, rc, cx, cy, M * 0.026, { metal });
    incabloc(ctx, rc, bx, by, M * 0.05, F.rot);
    SOLID_SCREWS.forEach((p, i) => { const [x, y] = F.P(p); screw(ctx, rc, x, y, M * 0.036, sm, 25 + i * 37); });
    const jewels = isAuto(d) ? 25 : 17;
    const [lx, ly] = F.P([0.64, -0.3]);
    engrave(ctx, `${jewels} JEWELS`, lx, ly, F.rot, M * 0.07);
    const [nx, ny] = F.P([0.66, -0.12]);
    engrave(ctx, 'ADJUSTED · 5 POSITIONS', nx, ny, F.rot, M * 0.042, { weight: 500 });
    const [kx, ky] = F.P([-0.5, -0.66]);
    engrave(ctx, 'CLAUDELIER', kx, ky, F.rot, M * 0.08, { font: '"Cinzel"', weight: 700 });
    const [cal, caly] = F.P([-0.46, -0.52]);
    engrave(ctx, isAuto(d) ? 'CAL. C-01 AUTOMATIC' : 'CAL. C-01 HAND-WOUND', cal, caly, F.rot, M * 0.045, { weight: 500 });
    ctx.restore();
    return;
  }

  if (layer === 'upper' && side === 'back') {
    // ratchet and crown wheels on the barrel bridge, turned by winding
    const [rx, ry] = F.P(PIV.BR), [cx, cy] = F.P(PIV.CW);
    const rat = mv.ratchet || 0;
    drawWheel(ctx, rc, { r: 0.27, teeth: 60, kind: 'ratchet' }, M, 'steel', rx, ry, rat, false, 0.3);
    drawWheel(ctx, rc, { r: 0.12, teeth: 30 }, M, 'steel', cx, cy, -rat * 2.25, false, 0.25);
    screw(ctx, rc, rx, ry, M * 0.07, 'steel', 35 + rat);
    screw(ctx, rc, cx, cy, M * 0.04, 'steel', 60 - rat * 2.25);
    if (isAuto(d)) drawRotor(ctx, rc, d, M, mv.phi || 0);
  }
}
const angleOfL = ([x, y]) => ((Math.atan2(x, -y) / DEG) % 360 + 360) % 360;

// ---------- the caseback ----------
const MATERIAL_TEXT = {
  steel: 'STAINLESS STEEL', titanium: 'TITANIUM', 'yellow-gold': '18K YELLOW GOLD', 'rose-gold': '18K ROSE GOLD',
  bronze: 'BRONZE', 'black-pvd': 'PVD-COATED STEEL',
};

/** The case seen from behind: the same case with the crown on the other side. */
export function backGeometry(g) {
  return { ...g, crownAngle: 360 - g.crownAngle, pushers: g.pushers.map((p) => ({ ...p, angle: 360 - p.angle })) };
}
export function casebackShape(g) {
  return g.round ? circleShape(g.bezelOuter.r * 0.93) : g.bezelOuter.inset(0.9 * g.k);
}
/** Radius of the sapphire window in the caseback (0 for a solid back). */
export function backWindow(d, g) {
  if (mvOf(d).caseback === 'solid') return 0;
  return Math.max(4, Math.min(movementRadius(g) * 1.03, casebackShape(g).min - 2.6 * g.k));
}

function arcText(ctx, text, R, size, { font = '"Barlow Condensed"', weight = 500, start = 0 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const gap = Math.max(0, (TAU * R - total) / text.length);
  let a = start;
  [...text].forEach((ch, i) => {
    const w = widths[i] + gap, mid = a + (w / 2) / R;
    ctx.save(); ctx.rotate(mid); ctx.translate(0, -R);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillText(ch, size * 0.03, size * 0.05);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(ch, 0, 0);
    ctx.restore();
    a += w / R;
  });
  ctx.restore();
}

/** The caseback plate (below the movement): brushed metal, notches or screws, engraving. */
export function drawCaseback(ctx, rc, d, g) {
  const metal = d.case.material, plate = casebackShape(g), k = g.k;
  const W = backWindow(d, g);
  ctx.save();
  ctx.beginPath(); plate.trace(ctx);
  ctx.fillStyle = brushedConic(ctx, metal); ctx.fill();
  ctx.clip();
  drawCentredTex(ctx, rc, ringsTex(), plate.max, 0.9);
  ctx.beginPath(); plate.trace(ctx);
  ctx.lineWidth = 1.4 * k; ctx.strokeStyle = polishedConic(ctx, metal, 0, 0, 12); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.1;
  ctx.beginPath(); plate.trace(ctx); ctx.stroke();
  // engraving round the window (or round the medallion on a solid back)
  const wr = ['dive', 'countdown'].includes(d.bezel.type) ? '300 M' : g.integrated || ['gmt', 'tachymeter', 'twelve', 'minimal'].includes(d.bezel.type) ? '100 M' : '50 M';
  const serial = 1000 + (hashStr(d.name || 'watch') % 9000);
  const textR = W ? W + 1.65 * k : plate.min * 0.74;
  const ring = `${MATERIAL_TEXT[metal] || 'STAINLESS STEEL'} · ${W ? 'SAPPHIRE CRYSTAL' : 'SCREW-DOWN CASEBACK'} · WATER RESISTANT ${wr} · No. ${serial} · `;
  const fit = Math.min(0.95 * k, (TAU * textR) / (ring.length * 0.62));
  arcText(ctx, ring, textR, fit, { start: -0.4 });
  // grip notches for a case wrench, or screws on shaped backs
  if (g.round && !g.integrated) {
    for (let i = 0; i < 6; i++) {
      const a = 30 + i * 60, r = plate.r;
      ctx.save(); ctx.rotate(a * DEG);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.roundRect(-0.9 * k, -r - 0.1, 1.8 * k, 0.95 * k, 0.2 * k); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-0.9 * k, -r + 0.8 * k, 1.8 * k, 0.12 * k);
      ctx.restore();
    }
  } else {
    const n = g.integrated ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = (n === 8 ? 22.5 : 45) + (i * 360) / n;
      const [x, y] = polar(plate.dist(a) - 1.5 * k, a);
      screw(ctx, rc, x, y, 0.62 * k, metal, a + 20);
    }
  }
  if (!W) drawMedallion(ctx, rc, d, g, textR - 1.4 * k);
}

function drawMedallion(ctx, rc, d, g, r) {
  const metal = d.case.material;
  ctx.save();
  const pg = polishedConic(ctx, metal, 0, 0, 30);
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.clip();
  drawCentredTex(ctx, rc, ringsTex(), r, 0.5);
  innerShadow(ctx, rc, (c) => c.arc(0, 0, r, 0, TAU), { blur: 0.4, dx: 0.15, dy: 0.22, strength: 0.5 });
  ctx.restore();
  // engraved emblem: a watch face with its hands at 10:10
  const e = r * 0.36;
  ctx.save();
  ctx.translate(0, -r * 0.18);
  for (const [col, off] of [['rgba(255,255,255,0.55)', 0.05], ['rgba(0,0,0,0.6)', 0]]) {
    ctx.save(); ctx.translate(off, off * 1.4);
    ctx.strokeStyle = col; ctx.lineWidth = e * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, e, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(...polar(e * 0.55, 300)); ctx.moveTo(0, 0); ctx.lineTo(...polar(e * 0.78, 60)); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  engrave(ctx, 'CLAUDELIER', 0, r * 0.42, 0, r * 0.16, { color: 'rgba(0,0,0,0.6)', font: '"Cinzel"', weight: 700, spacing: 0.15 });
  engrave(ctx, isAuto(d) ? 'AUTOMATIC' : 'HAND-WOUND', 0, r * 0.62, 0, r * 0.09, { color: 'rgba(0,0,0,0.55)', spacing: 0.3 });
}

/** The spacer ring that holds a small movement in a bigger case. */
export function drawSpacer(ctx, rc, d, g) {
  const W = backWindow(d, g), M = movementRadius(g);
  if (W <= M) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, W + 0.1, 0, TAU); ctx.arc(0, 0, M, 0, TAU, true);
  ctx.fillStyle = '#34363b'; ctx.fill('evenodd');
  ctx.clip('evenodd');
  ctx.fillStyle = texPattern(ctx, rc, grainTex(), 0, 0.6); ctx.globalAlpha = 0.5; ctx.fillRect(-W, -W, W * 2, W * 2);
  ctx.restore();
}

/** Window bezel, depth shadow and sapphire reflections, over everything inside. */
export function drawBackGlass(ctx, rc, d, g) {
  const W = backWindow(d, g), k = g.k, metal = d.case.material;
  if (!W) return;
  innerShadow(ctx, rc, (c) => c.arc(0, 0, W, 0, TAU), { blur: 1.2, dx: 0.45, dy: 0.65, strength: 0.75 });
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, W, 0, TAU); ctx.clip();
  const gl = ctx.createLinearGradient(-W, -W, W * 0.4, W * 0.4);
  gl.addColorStop(0, 'rgba(255,255,255,0.2)'); gl.addColorStop(0.35, 'rgba(255,255,255,0.05)'); gl.addColorStop(0.36, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(-W, -W, W * 2, W * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = W * 0.012;
  ctx.beginPath(); ctx.arc(0, 0, W * 0.9, 200 * DEG, 250 * DEG); ctx.stroke();
  ctx.restore();
  // the polished ring round the window
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, W + 0.8 * k, 0, TAU); ctx.arc(0, 0, W, 0, TAU, true);
  ctx.fillStyle = polishedConic(ctx, metal, 0, 0, 20); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.07;
  ctx.beginPath(); ctx.arc(0, 0, W, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, W + 0.8 * k, 0, TAU); ctx.stroke();
  ctx.restore();
}
