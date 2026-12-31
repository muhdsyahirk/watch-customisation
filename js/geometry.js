// Shapes and measurements of a watch, worked out from the design.
// Every shape knows how far its edge is from the centre at any angle (dist),
// which lets markers, bezel numbers and minute tracks follow round, square,
// tonneau or octagonal outlines with the same code.

import { DEG, TAU, polar, angleOf } from './util.js';

// ---------- shapes ----------
export function circleShape(r) {
  return {
    kind: 'circle', r, min: r, max: r, w: r, h: r,
    dist: () => r,
    trace(ctx) { ctx.moveTo(r, 0); ctx.arc(0, 0, r, 0, TAU); },
    inset: (d) => circleShape(Math.max(0.1, r - d)),
  };
}

/** Build a shape from a function giving the radius at each angle. */
function tableShape(fn, extra = {}) {
  const N = 720, tab = new Float32Array(N + 1);
  let min = Infinity, max = 0;
  for (let i = 0; i <= N; i++) {
    tab[i] = fn((i * 360) / N);
    min = Math.min(min, tab[i]); max = Math.max(max, tab[i]);
  }
  const dist = (deg) => {
    const f = ((((deg % 360) + 360) % 360) / 360) * N, i = Math.floor(f), t = f - i;
    return tab[i] * (1 - t) + tab[Math.min(N, i + 1)] * t;
  };
  return {
    kind: 'table', min, max, dist,
    w: dist(90), h: dist(0),
    trace(ctx) {
      for (let i = 0; i < N; i += 2) {
        const [x, y] = polar(tab[i], (i * 360) / N);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    },
    inset: (d) => tableShape((deg) => Math.max(0.1, dist(deg) - d)),
    ...extra,
  };
}

/** Superellipse: n=2 is an ellipse, higher n gets closer to a rounded rectangle. */
export function superShape(a, b, n) {
  const s = tableShape((deg) => {
    const t = deg * DEG, sx = Math.abs(Math.sin(t)), cy = Math.abs(Math.cos(t));
    return Math.pow(Math.pow(sx / a, n) + Math.pow(cy / b, n), -1 / n);
  });
  s.kind = 'super';
  s.inset = (d) => superShape(Math.max(0.1, a - d), Math.max(0.1, b - d), n);
  return s;
}

/** Regular polygon with circumradius R; rot = angle of the first corner. */
export function polygonShape(n, R, rot = 0) {
  const seg = 360 / n, ap = R * Math.cos(Math.PI / n);
  const s = tableShape((deg) => {
    let d = (((deg - rot - seg / 2) % seg) + seg) % seg;
    if (d > seg / 2) d -= seg;
    return ap / Math.cos(d * DEG);
  });
  s.kind = 'polygon';
  s.corners = Array.from({ length: n }, (_, k) => rot + k * seg);
  s.trace = (ctx) => {
    s.corners.forEach((a, k) => { const [x, y] = polar(R, a); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath();
  };
  s.inset = (d) => polygonShape(n, Math.max(0.1, (ap - d) / Math.cos(Math.PI / n)), rot);
  return s;
}

/** Barrel shape: wider in the middle, gently narrower and rounded at top and bottom. */
export function tonneauShape(a, b) {
  const pts = [];
  for (let i = 0; i < 720; i++) {
    const t = (i / 720) * TAU, s = Math.sin(t), c = Math.cos(t);
    const px = a * Math.sign(s) * Math.pow(Math.abs(s), 0.72) * (1 - 0.17 * c * c);
    const py = -b * Math.sign(c) * Math.pow(Math.abs(c), 0.78);
    pts.push([angleOf(px, py), Math.hypot(px, py)]);
  }
  const fn = (deg) => {
    for (let i = 0; i < pts.length; i++) {
      const [a0, r0] = pts[i], [a1raw, r1] = pts[(i + 1) % pts.length];
      const a1 = a1raw < a0 ? a1raw + 360 : a1raw;
      const d = deg < a0 ? deg + 360 : deg;
      if (d >= a0 && d <= a1) return a1 === a0 ? r0 : r0 + ((r1 - r0) * (d - a0)) / (a1 - a0);
    }
    return pts[0][1];
  };
  const s = tableShape(fn);
  s.kind = 'tonneau';
  s.inset = (d) => tonneauShape(Math.max(0.1, a - d), Math.max(0.1, b - d));
  return s;
}

// ---------- case shapes ----------
// R = half the case size. Each entry returns the case outline, the bezel outline,
// how the strap attaches, and how wide the bracelet starts.
const CASES = {
  round: (R, lw) => ({ caseShape: circleShape(R), bezelOuter: circleShape(R - 0.35 * R / 20), lugs: 'standard', l2l: 1.19 }),
  cushion: (R, lw) => ({ caseShape: superShape(R * 1.0, R * 1.0, 3.3), bezelOuter: circleShape(R * 0.86), lugs: 'short', l2l: 1.16 }),
  tonneau: (R, lw) => ({ caseShape: tonneauShape(R * 0.84, R * 1.17), bezelOuter: tonneauShape(R * 0.77, R * 1.08), lugs: 'hidden', l2l: 1.17 }),
  square: (R, lw) => ({ caseShape: superShape(R * 0.95, R * 0.95, 6), bezelOuter: superShape(R * 0.87, R * 0.87, 5.5), lugs: 'short', l2l: 1.14 }),
  rectangle: (R, lw) => ({ caseShape: superShape(R * 0.66, R * 0.9, 9), bezelOuter: superShape(R * 0.6, R * 0.83, 8), lugs: 'brancard', l2l: 1.02 }),
  hexagon: (R, lw) => ({ caseShape: polygonShape(6, R * 1.06, 0), bezelOuter: circleShape(R * 0.88), lugs: 'standard', l2l: 1.2 }),
  // a round case under an eight-sided bezel; only a sliver of case shows round each flat
  octagon: (R, lw) => ({ caseShape: circleShape(R * 1.01), bezelOuter: polygonShape(8, R * 0.975, 22.5), lugs: 'integrated', integrated: true, l2l: 1.1 }),
  porthole: (R, lw) => ({ caseShape: circleShape(R * 0.97), bezelOuter: superShape(R * 0.94, R * 0.86, 2.7), lugs: 'integrated', integrated: true, ears: true, l2l: 1.08 }),
  'round-integrated': (R, lw) => ({ caseShape: superShape(R * 1.02, R * 0.98, 2.7), bezelOuter: circleShape(R * 0.9), lugs: 'integrated', integrated: true, l2l: 1.1 }),
};
export const CASE_SHAPES = Object.keys(CASES);

// How wide each bezel style is, in mm for a 40 mm watch (scaled for other sizes).
export const BEZEL_WIDTH = {
  none: 0.85, polished: 2.4, fluted: 2.4, dive: 3.8, countdown: 3.8, gmt: 3.8,
  tachymeter: 3.4, twelve: 3.7, minimal: 3.3,
};
export const hasInsert = (type) => !['none', 'polished', 'fluted'].includes(type);

// Cases whose bezel is round. Only these can wear a bezel with an insert
// (dive, GMT, tachymeter…); the rest get thin, polished or fluted bezels.
export const ROUND_BEZEL_CASES = new Set(CASE_SHAPES.filter((id) => CASES[id](20, 20).bezelOuter.kind === 'circle'));
export const insertAllowed = (shape) => ROUND_BEZEL_CASES.has(shape);
/** Swap an insert bezel for a polished one when the case can't take it. Changes d in place. */
export function fitBezel(d) {
  if (!insertAllowed(d.case.shape) && hasInsert(d.bezel.type)) { d.bezel.type = 'polished'; d.bezel.rotation = 0; }
  return d;
}

/** Minute-track widths decide how far in the hour markers sit. */
export const TRACK_WIDTH = { none: 0.35, ticks: 1.6, railroad: 1.75, dots: 1.3, numbers: 2.9, fifths: 2.0, h24: 1.6 };

/** Work out every measurement the renderers need from a design. */
export function buildGeometry(d) {
  const D = d.case.size, R = D / 2, k = R / 20, lw = d.case.lugWidth;
  const c = (CASES[d.case.shape] || CASES.round)(R, lw);
  const bezelW = (BEZEL_WIDTH[d.bezel.type] ?? 2.4) * k;
  const bezelOuter = c.bezelOuter;
  const bezelInner = bezelOuter.inset(bezelW);
  const rehaut = 1.05 * k;
  // Shapes whose bezel is round get a round dial; others follow the bezel opening.
  const dial = bezelInner.kind === 'circle' ? circleShape(bezelInner.r - rehaut) : bezelInner.inset(rehaut);
  const dialR = dial.min;
  const u = dialR / 15; // size unit for markers and hands (≈1 mm on a 40 mm watch)
  const trackW = (TRACK_WIDTH[d.track?.style] ?? 1.5) * u;

  // Bracelet start: integrated bracelets are wider than the lugs.
  const integrated = !!c.integrated;
  const braceletW = integrated ? D * 0.64 : lw;
  const caseTop = c.caseShape.dist(0);
  const l2l = D * c.l2l;
  let attachY;
  if (c.lugs === 'standard' || c.lugs === 'short') attachY = l2l / 2 - 1.6 * k;
  else if (c.lugs === 'brancard') attachY = caseTop + 2.2 * k;
  else if (integrated) attachY = caseTop + 1.4 * k;
  else attachY = caseTop - 0.8 * k;

  const crownAngle = d.case.crownAt === 4 && d.comp.chrono === 'none' ? 120 : 90;

  return {
    D, R, k, lw, ...c,
    bezelOuter, bezelInner, bezelW, dial, dialR, u, trackW, rehaut,
    integrated, braceletW, attachY, l2l,
    round: bezelOuter.kind === 'circle',
    crownAngle,
    pushers: d.comp.chrono !== 'none' ? [{ angle: 60, role: 'start' }, { angle: 120, role: 'reset' }] : [],
  };
}

/** Where hour slot i (0 = 12 o'clock) sits, for a marker reaching `len` mm inwards. */
export function slotPosition(g, i, len = 0) {
  const a = i * 30;
  const outer = g.dial.dist(a) - g.trackW - 0.35 * g.u;
  const r = outer - len / 2;
  const [x, y] = polar(r, a);
  return { x, y, a, r, outer };
}

/** Subdials and other small dials, from the complications chosen. */
export function subdials(d, g) {
  const R = g.dialR, out = [];
  const at = (angle, dist, r, kind, extra = {}) => {
    const [x, y] = polar(R * dist, angle);
    out.push({ angle, x, y, r: R * r, kind, ...extra });
  };
  const chrono = d.comp.chrono;
  if (chrono === 'tri') {
    at(90, 0.47, 0.245, 'minutes30');
    at(180, 0.47, 0.245, 'hours12');
    at(270, 0.47, 0.245, 'seconds');
  } else if (chrono === 'bi') {
    at(90, 0.45, 0.27, 'minutes30');
    at(270, 0.45, 0.27, 'seconds');
  } else if (chrono === 'bi-vertical') {
    at(0, 0.45, 0.25, 'minutes30');
    at(180, 0.45, 0.25, 'seconds');
  }
  const hasSecondsDial = out.some((s) => s.kind === 'seconds');
  if (!hasSecondsDial && d.comp.smallSeconds !== 'none') {
    const ang = { '9': 270, '3': 90 }[d.comp.smallSeconds] ?? 180;
    at(ang, 0.5, 0.25, 'seconds', { style: d.comp.secondsStyle || 'sunken', small: true });
  }
  if (d.comp.power !== 'none') {
    const ang = { '12': 0, '9': 270, '3': 90, '6': 180 }[d.comp.power] ?? 0;
    const style = d.comp.powerStyle || 'subdial';
    if (style === 'fan') {
      // a printed fan: the hand pivots low and sweeps an arc above it
      const [x, y] = polar(R * 0.5, ang);
      const r = R * 0.27;
      out.push({ angle: ang, x, y: y + r * 0.45, r, kind: 'power', style, cx: x, cy: y });
    } else if (style === 'linear') {
      const [x, y] = polar(R * 0.52, ang);
      out.push({ angle: ang, x, y, r: R * 0.2, kind: 'power', style, len: R * 0.36, hgt: R * 0.075 });
    } else at(ang, 0.5, 0.24, 'power', { style: 'subdial' });
  }
  return out;
}

// Hour spots for windows, as watch angles.
const SPOT_ANGLE = { '12': 0, '1.5': 45, '3': 90, '4.5': 135, '6': 180, '7.5': 225, '9': 270, '10.5': 315 };
export const spotAngle = (pos) => SPOT_ANGLE[pos];

/** Where a w × h window sits at a spot: just inside the minute track, without touching it. */
function atSpot(g, angle, w, h) {
  const u = g.u, a = angle * DEG;
  const reach = (w / 2) * Math.abs(Math.sin(a)) + (h / 2) * Math.abs(Math.cos(a));
  const r = g.dial.dist(angle) - g.trackW - 1.2 * u - reach;
  const [x, y] = polar(r, angle);
  return { x, y, w, h, angle };
}
/** Keep a freely placed window inside the dial. */
function inside(g, x, y, w, h) {
  const a = angleOf(x, y), r = Math.hypot(x, y), max = Math.max(0, g.dial.dist(a) - Math.hypot(w, h) / 2 - 0.3 * g.u);
  if (r > max && r > 0) { x *= max / r; y *= max / r; }
  return [x, y];
}

/** The date window (or none), placed where the design asks. */
export function dateWindow(d, g) {
  if (d.comp.date === 'none') return null;
  const u = g.u, w = 2.75 * u, h = 2.2 * u, pos = d.comp.datePos;
  if (pos === 'free') {
    const [x, y] = inside(g, d.comp.dateX || 0, d.comp.dateY || 0, w, h);
    return { x, y, w, h, angle: angleOf(x, y), free: true };
  }
  return atSpot(g, SPOT_ANGLE[pos] ?? 90, w, h);
}
export function dayWindow(d, g) {
  if (d.comp.date !== 'day-date') return null;
  const u = g.u, dw = dateWindow(d, g), pos = d.comp.dayPos || 'beside';
  if (pos === 'free') {
    const w = 4.4 * u, h = dw.h;
    const [x, y] = inside(g, d.comp.dayX || 0, d.comp.dayY || 0, w, h);
    return { x, y, w, h, angle: angleOf(x, y), free: true };
  }
  if (pos === '12' && d.comp.datePos !== '12') {
    // a wide window tucked under the 12 o'clock marker, as on most day-date dials
    const w = 6.6 * u, h = 2.3 * u;
    const r = g.dial.dist(0) - g.trackW - 4.3 * u - h / 2;
    return { x: 0, y: -r, w, h, angle: 0 };
  }
  if (pos !== 'beside' && SPOT_ANGLE[pos] != null && pos !== d.comp.datePos) return atSpot(g, SPOT_ANGLE[pos], 4.4 * u, dw.h);
  // beside the date, on the side towards the centre of the dial
  const w = 4.4 * u, gap = 0.15 * u;
  const dir = Math.abs(dw.x) > 0.5 ? -Math.sign(dw.x) : -1;
  return { x: dw.x + dir * (dw.w / 2 + w / 2 + gap), y: dw.y, w, h: dw.h, angle: dw.angle };
}
export function moonWindow(d, g) {
  if (d.comp.moon === 'none') return null;
  const angle = { '12': 0, '3': 90, '9': 270 }[d.comp.moon] ?? 180;
  const style = d.comp.moonStyle || 'classic';
  const [x, y] = polar(g.dialR * 0.5, angle);
  return { x, y, r: g.dialR * (style === 'realistic' ? 0.21 : 0.27), angle, style };
}
