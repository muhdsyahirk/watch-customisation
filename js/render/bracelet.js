// Straps and bracelets, drawn above and below the case. Links get shorter and
// darker the further they are from the case, as the bracelet curves away
// round the wrist. That small cue does a lot for realism.

import { clamp, lighten, darken, mix, rng, alpha, lum, facing } from '../util.js';
import { metalAt, polishedLinear, brushTex, grainTex, texPattern, dropShadow } from '../materials.js';
import { isStrap } from '../catalog.js';

const T_MAX = 80;
/** Distance along the strap (t) → distance on screen: slowly compresses. */
const fold = (t) => 52 * (1 - Math.exp(-t / 52));

// column: share of the width, finish (B brushed / P polished), pitch in mm, options
const col = (w, finish, pitch, o = {}) => ({ w, finish, pitch, phase: 0, len: 0.96, round: 0.25, raise: 0, ...o });
const LINKS = {
  oyster: { cols: [col(0.35, 'B', 7.2), col(0.3, 'B', 7.2, { raise: 1 }), col(0.35, 'B', 7.2)] },
  'oyster-polished': { cols: [col(0.35, 'B', 7.2), col(0.3, 'P', 7.2, { raise: 1 }), col(0.35, 'B', 7.2)] },
  'oyster-taper': { cols: [col(0.35, 'B', 7.2), col(0.3, 'B', 7.2, { raise: 1 }), col(0.35, 'B', 7.2)], taper: 0.26 },
  'five-link': { cols: [col(0.24, 'B', 6), col(0.14, 'P', 6, { raise: 1 }), col(0.24, 'B', 6), col(0.14, 'P', 6, { raise: 1 }), col(0.24, 'B', 6)] },
  jubilee: {
    cols: [col(0.27, 'B', 5.6), col(0.15, 'P', 2.8, { phase: 0.5, len: 0.86, round: 0.7, raise: 1 }), col(0.16, 'P', 2.8, { len: 0.86, round: 0.7, raise: 1 }),
      col(0.15, 'P', 2.8, { phase: 0.5, len: 0.86, round: 0.7, raise: 1 }), col(0.27, 'B', 5.6)],
  },
  president: { cols: [col(0.33, 'B', 4.4, { round: 1.2, dome: 1 }), col(0.34, 'P', 4.4, { round: 1.2, dome: 1 }), col(0.33, 'B', 4.4, { round: 1.2, dome: 1 })] },
  'h-link': { cols: [col(0.34, 'B', 6.6), col(0.32, 'P', 6.6, { len: 0.42, phase: 0.29 }), col(0.34, 'B', 6.6)] },
  beads: {
    cols: [col(0.18, 'B', 4), col(0.21, 'P', 2.2, { len: 0.78, round: 1, phase: 0.5, dome: 1 }), col(0.22, 'P', 2.2, { len: 0.78, round: 1, dome: 1 }),
      col(0.21, 'P', 2.2, { len: 0.78, round: 1, phase: 0.5, dome: 1 }), col(0.18, 'B', 4)],
  },
  'integrated-h': { cols: [col(0.34, 'B', 6.2), col(0.32, 'P', 3.1, { len: 0.86, raise: 1 }), col(0.34, 'B', 6.2)], taper: 0.36 },
  'integrated-3': { cols: [col(0.37, 'B', 5.4), col(0.26, 'P', 5.4, { raise: 1 }), col(0.37, 'B', 5.4)], taper: 0.3 },
  'integrated-flat': { cols: [col(0.07, 'P', 5.8), col(0.86, 'B', 5.8), col(0.07, 'P', 5.8)], taper: 0.3 },
};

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
  ctx.fillStyle = metalAt(metal, 0.04);
  fillPts(ctx, outline); ctx.fill();

  const gap = 0.22;
  let fx = 0;
  const cols = spec.cols.map((c) => { const o = { ...c, f0: fx, f1: fx + c.w }; fx += c.w; return o; });
  // draw raised columns last so their shadow falls on the others
  const order = [...cols].sort((a, b) => a.raise - b.raise);
  for (const c of order) {
    for (let k = -1; ; k++) {
      const t0 = (k + c.phase) * c.pitch, t1 = t0 + c.len * c.pitch;
      if (t0 > T_MAX) break;
      if (t1 < -3) continue;
      const tm = (t0 + t1) / 2, w = widthAt(w0, taper, Math.max(0, tm));
      const x0 = -w / 2 + c.f0 * w + gap / 2, x1 = -w / 2 + c.f1 * w - gap / 2;
      const ya = side * (g.attachY + fold(Math.max(-4, t0))), yb = side * (g.attachY + fold(Math.max(-4, t1)));
      const y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
      const r = Math.min(c.round * (x1 - x0) * 0.5, (y1 - y0) * 0.5);
      ctx.save();
      if (c.raise) dropShadow(ctx, rc, 0.25, 0.55);
      ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, Math.max(0.15, r));
      // Each link is gently domed along its length: the half facing the light is
      // brighter. Links further from the case are tilted away, so start darker.
      const tilt = clamp(Math.abs(tm) / T_MAX, 0, 1);
      const centre = (c.f0 + c.f1) / 2 - 0.5;
      const lit = facing(centre * 1.2 - 0.25, -0.6) - tilt * 0.25;
      const up = side < 0 ? 1 : 0; // on the top half the link's upper end faces the light more
      if (c.finish === 'P') {
        const gr = ctx.createLinearGradient(x0, y0, x0 + (x1 - x0) * 0.35, y1);
        [[0, 0.95], [0.22, 0.55], [0.4, 0.18], [0.55, 0.42], [0.72, 0.85], [0.86, 0.5], [1, 0.2]]
          .forEach(([o, t]) => gr.addColorStop(o, metalAt(metal, t - tilt * 0.2)));
        ctx.fillStyle = gr;
      } else {
        const gr = ctx.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, metalAt(metal, 0.5 + lit * 0.35 + up * 0.05));
        gr.addColorStop(0.45, metalAt(metal, 0.42 + lit * 0.3));
        gr.addColorStop(1, metalAt(metal, 0.26 + lit * 0.22 - (1 - up) * 0.04));
        ctx.fillStyle = gr;
      }
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, Math.max(0.15, r)); ctx.clip();
      if (c.finish === 'B') {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = texPattern(ctx, rc, brushTex(), 90); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.globalAlpha = 1;
      }
      // polished chamfer along the outside edge of the outer links
      if (c.f0 === 0 || c.f1 > 0.999) {
        const ex = c.f0 === 0 ? x0 : x1, dir = c.f0 === 0 ? 1 : -1, bw = Math.min(0.55, (x1 - x0) * 0.18);
        const eg = ctx.createLinearGradient(ex, 0, ex + dir * bw, 0);
        const el = c.f0 === 0 ? 0.95 : 0.35;
        eg.addColorStop(0, metalAt(metal, el * 0.6)); eg.addColorStop(0.5, metalAt(metal, el)); eg.addColorStop(1, metalAt(metal, el * 0.7));
        ctx.fillStyle = eg; ctx.fillRect(Math.min(ex, ex + dir * bw), y0, bw, y1 - y0);
      }
      // rounded top edge catches light, bottom edge falls into shadow
      const sh = ctx.createLinearGradient(0, y0, 0, y1);
      if (c.dome) {
        sh.addColorStop(0, 'rgba(255,255,255,0.0)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.35)');
        sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.5)');
      } else {
        sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.08, 'rgba(255,255,255,0)');
        sh.addColorStop(0.88, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
      }
      ctx.fillStyle = sh; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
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
