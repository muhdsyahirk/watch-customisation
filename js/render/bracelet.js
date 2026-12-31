// Straps and bracelets, drawn above and below the case. Links get shorter and
// darker the further they are from the case, as the bracelet curves away
// round the wrist. That small cue does a lot for realism.

import { clamp, lighten, darken, mix, rng, alpha, lum, facing, LIGHT } from '../util.js';
import { metalAt, polishedLinear, brushTex, grainTex, texPattern, dropShadow } from '../materials.js';
import { isStrap } from '../catalog.js';

const T_MAX = 80;
/** Distance along the strap (t) → distance on screen: slowly compresses. */
const fold = (t) => 52 * (1 - Math.exp(-t / 52));

// A column of links: share of the width, finish (B brushed / P polished), pitch in mm.
// Profiles say how each link curves, which is what makes metal read as metal:
//   px (across the width): 'outer' falls away at the bracelet's edge, 'dome' is rounded, 'flat' is flat
//   py (along the length): 'flat' has softly rounded ends, 'half' is a half-cylinder (President), 'dome' in between
// round = corner radius in mm, raise = sits higher than its neighbours (casts a shadow on them).
const col = (w, finish, pitch, o = {}) => ({ w, finish, pitch, phase: 0, len: 0.965, round: 0.3, raise: 0, px: 'flat', py: 'flat', amp: 0.6, ends: 0.13, ...o });
const outer = (w, finish, pitch, o = {}) => col(w, finish, pitch, { px: 'outer', ...o });
const OYSTER = (centre) => {
  const o = { len: 0.982, round: 0.14, ends: 0.05 };
  return [outer(0.345, 'B', 7.6, o), col(0.31, centre, 7.6, { ...o, raise: 1, px: 'dome', amp: centre === 'P' ? 0.6 : 0.6 }), outer(0.345, 'B', 7.6, o)];
};
const LINKS = {
  // Oyster-style: broad brushed outer links, a slightly domed centre link standing proud
  // links butt together with hairline joins, so the rows read as long brushed strips
  oyster: { cols: OYSTER('B'), gap: 0.2 },
  'oyster-polished': { cols: OYSTER('P'), gap: 0.2 },
  'oyster-taper': { cols: OYSTER('B'), gap: 0.2, taper: 0.26 },
  'five-link': { cols: [outer(0.25, 'B', 6), col(0.13, 'P', 6, { raise: 1, px: 'dome', amp: 0.8 }), col(0.24, 'B', 6, { px: 'dome', amp: 0.25 }), col(0.13, 'P', 6, { raise: 1, px: 'dome', amp: 0.8 }), outer(0.25, 'B', 6)] },
  jubilee: {
    cols: [outer(0.27, 'B', 5.6), col(0.15, 'P', 2.8, { phase: 0.5, len: 0.88, round: 0.55, raise: 1, px: 'dome', py: 'dome', amp: 0.85 }),
      col(0.16, 'P', 2.8, { len: 0.88, round: 0.55, raise: 1, px: 'dome', py: 'dome', amp: 0.85 }),
      col(0.15, 'P', 2.8, { phase: 0.5, len: 0.88, round: 0.55, raise: 1, px: 'dome', py: 'dome', amp: 0.85 }), outer(0.27, 'B', 5.6)],
  },
  // President-style: short three-piece links with a half-round profile, polished centre
  president: {
    cols: [outer(0.35, 'B', 4.8, { py: 'half', round: 0.7, len: 0.93 }), col(0.3, 'P', 4.8, { py: 'half', px: 'dome', amp: 0.5, round: 0.7, len: 0.93 }),
      outer(0.35, 'B', 4.8, { py: 'half', round: 0.7, len: 0.93 })],
    gap: 0.16,
  },
  'h-link': { cols: [outer(0.34, 'B', 6.6), col(0.32, 'P', 6.6, { len: 0.42, phase: 0.29, px: 'dome', py: 'dome', round: 0.4 }), outer(0.34, 'B', 6.6)] },
  beads: {
    cols: [outer(0.18, 'B', 4), col(0.21, 'P', 2.2, { len: 0.8, round: 1, phase: 0.5, px: 'dome', py: 'dome', amp: 0.9 }), col(0.22, 'P', 2.2, { len: 0.8, round: 1, px: 'dome', py: 'dome', amp: 0.9 }),
      col(0.21, 'P', 2.2, { len: 0.8, round: 1, phase: 0.5, px: 'dome', py: 'dome', amp: 0.9 }), outer(0.18, 'B', 4)],
  },
  'integrated-h': { cols: [outer(0.34, 'B', 6.2), col(0.32, 'P', 3.1, { len: 0.86, raise: 1, px: 'dome', amp: 0.5 }), outer(0.34, 'B', 6.2)], taper: 0.36 },
  'integrated-3': { cols: [outer(0.37, 'B', 5.4), col(0.26, 'P', 5.4, { raise: 1, px: 'dome', amp: 0.5 }), outer(0.37, 'B', 5.4)], taper: 0.3 },
  'integrated-flat': { cols: [col(0.07, 'P', 5.8, { px: 'dome', amp: 0.9 }), col(0.86, 'B', 5.8, { amp: 0.3 }), col(0.07, 'P', 5.8, { px: 'dome', amp: 0.9 })], taper: 0.3 },
};

// ---------- link shading ----------
/** Sideways tilt of a link's surface at u (0 = left edge, 1 = right edge). */
function slopeX(c, u, side) {
  if (c.px === 'outer') {
    const s = side > 0 ? u : 1 - u; // 1 at the bracelet's outer edge
    const fall = s > 0.55 ? Math.pow((s - 0.55) / 0.45, 1.35) * 1.05 : 0; // rolls off towards the edge
    const lip = s < 0.07 ? ((0.07 - s) / 0.07) * 0.45 : 0; // small round-over at the inner edge
    return side * (fall - lip);
  }
  if (c.px === 'dome') return Math.sin((u - 0.5) * Math.PI) * c.amp;
  return u < 0.07 ? -((0.07 - u) / 0.07) * 0.5 : u > 0.93 ? ((u - 0.93) / 0.07) * 0.5 : 0;
}
/** Tilt along the link's length at v (0 = upper end, 1 = lower end). */
function slopeY(c, v) {
  if (c.py === 'half') return (2 * v - 1) * 0.95;
  if (c.py === 'dome') return (2 * v - 1) * 0.6;
  const e = c.ends;
  return v < e ? -((e - v) / e) * 0.7 : v > 1 - e ? ((v - (1 - e)) / e) * 0.7 : 0;
}
// Brushed steel scatters the light softly; polished steel mirrors the studio:
// a bright softbox up and to the left, a dimmer one opposite, dark in between.
const brushedTone = (n) => clamp(0.5 + n * 0.62, 0.04, 0.97);
const polishedTone = (n) => clamp(0.16 + 0.82 * Math.exp(-(((n - 0.28) / 0.17) ** 2)) + 0.3 * Math.exp(-(((n + 0.45) / 0.22) ** 2)), 0, 1);
const towardLight = (nx, ny) => nx * LIGHT[0] + ny * LIGHT[1];

const U_STEPS = [0, 0.03, 0.08, 0.16, 0.26, 0.38, 0.5, 0.62, 0.74, 0.84, 0.92, 0.97, 1];

function shadeLink(ctx, rc, c, metal, x0, y0, x1, y1, r, tilt, outerSide) {
  const path = () => { ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, r); };
  // across the width: the main colour of the metal
  const gx = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const u of U_STEPS) {
    const n = towardLight(slopeX(c, u, outerSide), 0);
    const t = c.finish === 'P' ? polishedTone(n) : brushedTone(n);
    gx.addColorStop(u, metalAt(metal, t - tilt * 0.22));
  }
  ctx.fillStyle = gx; path(); ctx.fill();
  ctx.save();
  path(); ctx.clip();
  if (c.finish === 'B') {
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = texPattern(ctx, rc, brushTex(), 90); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.globalAlpha = 1;
  }
  // along the length: ends that turn towards the light brighten, the others fall into shadow
  const gy = ctx.createLinearGradient(0, y0, 0, y1);
  const e = c.ends;
  const steps = c.py === 'flat' ? [0, e * 0.3, e * 0.7, e, 1 - e, 1 - e * 0.7, 1 - e * 0.3, 1] : [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  for (const v of steps) {
    const n = towardLight(0, slopeY(c, v));
    const k = c.finish === 'P' ? 1.1 : 0.8;
    gy.addColorStop(v, n >= 0 ? `rgba(255,255,255,${(n * 0.55 * k).toFixed(3)})` : `rgba(0,0,0,${(-n * 0.75 * k).toFixed(3)})`);
  }
  ctx.fillStyle = gy; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // a polished half-round link shows a crisp reflection band near its upper edge
  if (c.finish === 'P' && c.py !== 'flat') {
    const h = y1 - y0, band = ctx.createLinearGradient(0, y0 + h * 0.12, 0, y0 + h * 0.42);
    band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.45, 'rgba(255,255,255,0.55)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band; ctx.fillRect(x0, y0 + h * 0.12, x1 - x0, h * 0.3);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.05; path(); ctx.stroke();
}

let meshTex = null, weaveTex = null;
function mesh() {
  if (meshTex) return meshTex;
  const c = document.createElement('canvas'); c.width = c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 24, 24);
  for (let y = 0; y < 24; y += 6) for (let x = 0; x < 24; x += 6) {
    const gr = g.createLinearGradient(x, y, x + 6, y + 6);
    gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0.05)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x + 3 + ((y / 6) % 2) * 3, y + 3, 3.2, 1.6, 0.6, 0, Math.PI * 2); g.fill();
  }
  return (meshTex = c);
}
function weave() {
  if (weaveTex) return weaveTex;
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  for (let y = 0; y < 16; y += 2) { g.fillStyle = y % 4 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.1)'; g.fillRect(0, y, 16, 1); }
  for (let x = 0; x < 16; x += 4) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 1, 16); }
  return (weaveTex = c);
}

function widthAt(w0, taper, t) { return w0 * (1 - taper * clamp(t / 60, 0, 1)); }

/** Outline of one strap half (side −1 = top, +1 = bottom). */
function strapOutline(g, w0, taper, side) {
  const left = [], right = [];
  for (let t = -4; t <= T_MAX; t += 1.5) {
    const w = widthAt(w0, taper, Math.max(0, t)), y = side * (g.attachY + fold(Math.max(-4, t)));
    left.push([-w / 2, y]); right.push([w / 2, y]);
  }
  return [...left, ...right.reverse()];
}
const fillPts = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

function curveAway(ctx, g, side, strength = 0.6) {
  const y0 = side * (g.attachY + 3), y1 = side * (g.attachY + fold(T_MAX));
  const gr = ctx.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(0.55, `rgba(0,0,0,${strength * 0.45})`);
  gr.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = gr;
  ctx.fillRect(-40, Math.min(y0, y1), 80, Math.abs(y1 - y0));
}

// ---------- metal bracelets ----------
function drawLinks(ctx, rc, d, g, side, spec, metal, w0) {
  const taper = spec.taper ?? d.bracelet.taper ?? 0.15;
  const outline = strapOutline(g, w0, taper, side);
  ctx.save();
  fillPts(ctx, outline); ctx.clip();
  // what shows through the gaps: the dark insides of the bracelet
  ctx.fillStyle = metalAt(metal, 0.02);
  fillPts(ctx, outline); ctx.fill();

  const gap = spec.gap ?? 0.2;
  let fx = 0;
  const cols = spec.cols.map((c) => { const o = { ...c, f0: fx, f1: fx + c.w }; fx += c.w; return o; });
  // draw raised columns last so their shadow falls on the others
  const order = [...cols].sort((a, b) => a.raise - b.raise);
  for (const c of order) {
    const outerSide = c.f0 === 0 ? -1 : 1;
    for (let k = -1; ; k++) {
      const t0 = (k + c.phase) * c.pitch, t1 = t0 + c.len * c.pitch;
      if (t0 > T_MAX) break;
      if (t1 < -3) continue;
      const tm = (t0 + t1) / 2, w = widthAt(w0, taper, Math.max(0, tm));
      const x0 = -w / 2 + c.f0 * w + gap / 2, x1 = -w / 2 + c.f1 * w - gap / 2;
      const ya = side * (g.attachY + fold(Math.max(-4, t0))), yb = side * (g.attachY + fold(Math.max(-4, t1)));
      const y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
      const r = Math.max(0.08, Math.min(c.round, (x1 - x0) / 2, (y1 - y0) / 2));
      const tilt = clamp(Math.abs(tm) / T_MAX, 0, 1);
      if (c.raise) {
        ctx.save();
        dropShadow(ctx, rc, 0.22, 0.6);
        ctx.fillStyle = metalAt(metal, 0.3);
        ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, r); ctx.fill();
        ctx.restore();
      }
      shadeLink(ctx, rc, c, metal, x0, y0, x1, y1, r, tilt, outerSide);
    }
  }
  curveAway(ctx, g, side, 0.62);
  ctx.restore();
}

function drawMesh(ctx, rc, d, g, side, metal, w0) {
  const outline = strapOutline(g, w0, 0, side);
  ctx.save();
  fillPts(ctx, outline); ctx.clip();
  const gr = ctx.createLinearGradient(-w0 / 2, 0, w0 / 2, 0);
  gr.addColorStop(0, metalAt(metal, 0.3)); gr.addColorStop(0.25, metalAt(metal, 0.75));
  gr.addColorStop(0.6, metalAt(metal, 0.55)); gr.addColorStop(1, metalAt(metal, 0.25));
  ctx.fillStyle = gr; fillPts(ctx, outline); ctx.fill();
  ctx.fillStyle = texPattern(ctx, rc, mesh(), 0, 0.07 * rc.s);
  ctx.globalCompositeOperation = 'overlay';
  fillPts(ctx, outline); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  curveAway(ctx, g, side, 0.6);
  ctx.restore();
}

// ---------- straps ----------
const STRIPES = {
  solid: (B) => [[1, B.color]],
  centre: (B) => [[0.34, B.color], [0.32, B.color2], [0.34, B.color]],
  regimental: (B) => [[0.2, B.color], [0.12, B.color2], [0.07, B.color], [0.22, B.color3], [0.07, B.color], [0.12, B.color2], [0.2, B.color]],
};

function drawStrap(ctx, rc, d, g, side, w0) {
  const B = d.bracelet, type = B.type;
  const taper = type === 'nato' ? 0 : B.taper ?? 0.18;
  const outline = strapOutline(g, w0, taper, side);
  const base = B.color;
  ctx.save();
  fillPts(ctx, outline); ctx.clip();
  ctx.fillStyle = base; fillPts(ctx, outline); ctx.fill();

  const yNear = side * g.attachY, yFar = side * (g.attachY + fold(T_MAX));
  const yMin = Math.min(yNear, yFar) - 5, yH = Math.abs(yFar - yNear) + 10;

  if (type === 'nato') {
    let fx = 0;
    for (const [w, c] of (STRIPES[B.stripes] || STRIPES.solid)(B)) {
      ctx.fillStyle = c; ctx.fillRect(-w0 / 2 + fx * w0, yMin, w * w0 + 0.02, yH); fx += w;
    }
    ctx.fillStyle = texPattern(ctx, rc, weave(), 0, 0.06 * rc.s); ctx.fillRect(-w0, yMin, w0 * 2, yH);
  } else if (type === 'canvas') {
    ctx.fillStyle = texPattern(ctx, rc, weave(), 45, 0.05 * rc.s); ctx.fillRect(-w0, yMin, w0 * 2, yH);
    ctx.fillStyle = texPattern(ctx, rc, weave(), -45, 0.05 * rc.s); ctx.fillRect(-w0, yMin, w0 * 2, yH);
  } else if (type === 'tropic') {
    const r = rng(2);
    for (let t = 2; t < T_MAX; t += 1.7) {
      const w = widthAt(w0, taper, t), y = side * (g.attachY + fold(t)), hh = 0.75 * (fold(t + 1.7) - fold(t)) / 1.7;
      for (let x = -w * 0.32; x <= w * 0.32 + 0.01; x += 1.45) {
        ctx.fillStyle = darken(base, 0.55); ctx.beginPath(); ctx.roundRect(x - 0.45, y - hh * 0.5, 0.9, hh * 0.9, 0.2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x - 0.45, y + hh * 0.4, 0.9, 0.12);
      }
    }
  } else if (type === 'rubber') {
    for (let t = 1.5; t < 14; t += 1.2) {
      const y = side * (g.attachY + fold(t));
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-w0, y, w0 * 2, 0.22);
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(-w0, y + side * 0.25, w0 * 2, 0.12);
    }
  } else if (B.texture === 'croc') {
    const r = rng(8);
    ctx.fillStyle = darken(base, 0.4); fillPts(ctx, outline); ctx.fill();
    for (let t = -3; t < T_MAX;) {
      const step = 2.1 + r() * 1.5, y0 = side * (g.attachY + fold(t)), y1 = side * (g.attachY + fold(t + step));
      const w = widthAt(w0, taper, Math.max(0, t));
      const cells = [-0.5, -0.38, -0.2, 0.2, 0.38, 0.5];
      for (let i = 0; i < cells.length - 1; i++) {
        const x0 = cells[i] * w + 0.12, x1 = cells[i + 1] * w - 0.12;
        const tone = r();
        ctx.fillStyle = tone < 0.5 ? lighten(base, 0.03 + tone * 0.1) : darken(base, (tone - 0.5) * 0.18);
        ctx.beginPath(); ctx.roundRect(x0, Math.min(y0, y1) + 0.12, x1 - x0, Math.abs(y1 - y0) - 0.24, 0.6); ctx.fill();
      }
      t += step;
    }
  } else {
    ctx.save(); ctx.globalAlpha = B.texture === 'suede' ? 1 : 0.55;
    ctx.fillStyle = texPattern(ctx, rc, grainTex()); ctx.fillRect(-w0, yMin, w0 * 2, yH);
    ctx.restore();
  }

  // light across the strap: rounded edges, highlight a little left of centre
  const sheen = type === 'rubber' || type === 'tropic' ? 1.4 : B.texture === 'suede' ? 0.4 : 1;
  const gr = ctx.createLinearGradient(-w0 / 2, 0, w0 / 2, 0);
  gr.addColorStop(0, `rgba(0,0,0,${0.45 * sheen})`); gr.addColorStop(0.1, 'rgba(0,0,0,0.05)');
  gr.addColorStop(0.32, `rgba(255,255,255,${0.12 * sheen})`); gr.addColorStop(0.55, 'rgba(255,255,255,0)');
  gr.addColorStop(0.9, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, `rgba(0,0,0,${0.5 * sheen})`);
  ctx.fillStyle = gr; ctx.fillRect(-w0, yMin, w0 * 2, yH);

  // painted edges + stitching on leather and canvas
  if (type === 'leather' || type === 'canvas') {
    ctx.lineWidth = 0.45; ctx.strokeStyle = darken(base, 0.55);
    fillPts(ctx, outline); ctx.stroke();
    const stitch = B.stitch || '#e8e2d4';
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let t = -2; t <= T_MAX; t += 1) pts.push([sx * (widthAt(w0, taper, Math.max(0, t)) / 2 - 1.05), side * (g.attachY + fold(t))]);
      const line = () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
      ctx.setLineDash([0.85, 0.6]); ctx.lineCap = 'round';
      ctx.lineWidth = 0.32; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.save(); ctx.translate(0.07, 0.1); line(); ctx.stroke(); ctx.restore();
      ctx.lineWidth = 0.26; ctx.strokeStyle = stitch; line(); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  curveAway(ctx, g, side, 0.6);
  ctx.restore();

  // NATO keeper ring
  if (type === 'nato' && side > 0) {
    const y = g.attachY + fold(13), metal = d.bracelet.material || d.case.material;
    ctx.save(); dropShadow(ctx, rc, 0.3, 0.5);
    ctx.fillStyle = polishedLinear(ctx, metal, 0, y, 0, y + 1.8, 2);
    ctx.beginPath(); ctx.roundRect(-w0 / 2 - 0.5, y, w0 + 1, 1.8, 0.6); ctx.fill();
    ctx.restore();
  }
}

/** Outline of everything the bracelet covers (for the background shadow). */
export function traceBraceletSilhouette(ctx, d, g) {
  const w0 = d.bracelet.type.startsWith('integrated') ? g.braceletW : g.lw;
  for (const side of [-1, 1]) {
    const pts = strapOutline(g, w0, 0.15, side);
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
}

export function drawBracelet(ctx, rc, d, g, env) {
  const B = d.bracelet, metal = B.material || d.case.material;
  const integrated = B.type.startsWith('integrated');
  const w0 = integrated ? g.braceletW : g.lw;
  for (const side of [-1, 1]) {
    if (isStrap(B.type)) drawStrap(ctx, rc, d, g, side, w0);
    else if (B.type === 'mesh') drawMesh(ctx, rc, d, g, side, metal, w0);
    else drawLinks(ctx, rc, d, g, side, LINKS[B.type] || LINKS.oyster, metal, w0);
  }
}
