// Hour markers. Each shape is built from faces: every face is tilted a little,
// and how much light it catches depends on where it sits on the dial. That's what
// makes applied (raised, polished) markers sparkle differently all the way round.

import { DEG, TAU, facing, rotateVec, darken, lum } from '../util.js';
import { metalAt, lumeOf, dropShadow, noShadow, polishedLinear } from '../materials.js';
import { slotPosition } from '../geometry.js';
import { fontCss, inPixels } from './textutil.js';

// ---------- small geometry helpers (marker frame: −y points to the dial edge) ----------
const path = (pts) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
const rectPts = (hw, hl, cx = 0, cy = 0) => [[cx - hw, cy - hl], [cx + hw, cy - hl], [cx + hw, cy + hl], [cx - hw, cy + hl]];
const centroid = (pts) => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);

/** Inset a convex polygon by d (each edge moves inwards). */
function insetPoly(pts, d) {
  const n = pts.length, c = centroid(pts), lines = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    let nx = q[1] - p[1], ny = p[0] - q[0];
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if ((mx - c[0]) * nx + (my - c[1]) * ny < 0) { nx = -nx; ny = -ny; }
    lines.push([p[0] - nx * d, p[1] - ny * d, q[0] - nx * d, q[1] - ny * d]);
  }
  return lines.map((L1, i) => {
    const L0 = lines[(i - 1 + n) % n];
    return intersect(L0, L1) || [L1[0], L1[1]];
  });
}
function intersect([x1, y1, x2, y2], [x3, y3, x4, y4]) {
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
}
/** Faces of a pyramid/roof: each outline edge slopes up to the nearest apex point. */
function roof(outline, apexes) {
  const n = outline.length, faces = [];
  const nearest = (p) => apexes.reduce((b, a) => (Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b));
  for (let i = 0; i < n; i++) {
    const p = outline[i], q = outline[(i + 1) % n];
    const ap = nearest(p), aq = nearest(q);
    const pts = ap === aq ? [p, q, ap] : [p, q, aq, ap];
    const top = ap === aq ? ap : [(ap[0] + aq[0]) / 2, (ap[1] + aq[1]) / 2];
    let nx = q[1] - p[1], ny = p[0] - q[0];
    const mx = (p[0] + q[0]) / 2 - top[0], my = (p[1] + q[1]) / 2 - top[1];
    if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    faces.push({ pts, n: [nx, ny] });
  }
  return faces;
}
/** A raised frame: bevelled edge round a flat top (which can hold lume). */
function frame(outline, d) {
  const inner = insetPoly(outline, d), n = outline.length, faces = [];
  for (let i = 0; i < n; i++) {
    const p = outline[i], q = outline[(i + 1) % n], pi = inner[i], qi = inner[(i + 1) % n];
    let nx = q[1] - p[1], ny = p[0] - q[0];
    const c = centroid(outline), mx = (p[0] + q[0]) / 2 - c[0], my = (p[1] + q[1]) / 2 - c[1];
    if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    faces.push({ pts: [p, q, qi, pi], n: [nx, ny] });
  }
  return { faces, inner };
}

/**
 * The shape of each marker type at size s (mm per unit). Returns:
 *  outline   – silhouette points (or circle)
 *  faces     – tilted faces for the applied finish
 *  top       – flat top area (polished, or filled with lume)
 *  lume      – the lume area if the marker has one built in
 *  len, wid  – size along and across the radius, for placement
 */
function build(type, s, withLume) {
  const S = (pts) => pts.map(([x, y]) => [x * s, y * s]);
  switch (type) {
    case 'baton': {
      const o = S(rectPts(0.55, 1.95));
      if (withLume) { const f = frame(o, 0.24 * s); return { outline: o, faces: f.faces, lume: f.inner, len: 3.9 * s, wid: 1.1 * s }; }
      return { outline: o, faces: roof(o, S([[0, -1.55], [0, 1.55]])), len: 3.9 * s, wid: 1.1 * s };
    }
    case 'stick': {
      const o = S(rectPts(0.17, 1.6));
      return { outline: o, faces: roof(o, S([[0, -1.45], [0, 1.45]])), len: 3.2 * s, wid: 0.34 * s, noLume: true };
    }
    case 'prism': {
      const o = S([[-0.55, -1.7], [0.55, -1.7], [0.55, 1.0], [0, 1.8], [-0.55, 1.0]]);
      return { outline: o, faces: roof(o, S([[0, -1.25], [0, 1.25]])), len: 3.5 * s, wid: 1.1 * s, noLume: true };
    }
    case 'double-baton': {
      const parts = [-0.72, 0.72].map((cx) => S(rectPts(0.42, 2.0, cx)));
      const out = { parts: [], len: 4.0 * s, wid: 2.3 * s };
      for (const o of parts) {
        if (withLume) { const f = frame(o, 0.2 * s); out.parts.push({ outline: o, faces: f.faces, lume: f.inner }); }
        else { const c = centroid(o); out.parts.push({ outline: o, faces: roof(o, [[c[0], c[1] - 1.6 * s], [c[0], c[1] + 1.6 * s]]) }); }
      }
      return out;
    }
    case 'wedge': {
      const o = S([[-0.78, -2.1], [0.78, -2.1], [0.3, 2.1], [-0.3, 2.1]]);
      return { outline: o, faces: roof(o, S([[0, -1.55], [0, 1.85]])), len: 4.2 * s, wid: 1.56 * s, noLume: true };
    }
    case 'dagger': {
      const o = S([[-0.72, -2.1], [0.72, -2.1], [0, 2.25]]);
      return { outline: o, faces: roof(o, S([[0, -1.6], [0, 1.4]])), len: 4.35 * s, wid: 1.44 * s, noLume: true };
    }
    case 'deltoid': {
      const o = S([[0, -2.3], [0.88, -0.55], [0, 2.1], [-0.88, -0.55]]);
      return { outline: o, faces: roof(o, S([[0, -0.55]])), len: 4.4 * s, wid: 1.76 * s, noLume: true };
    }
    case 'diamond': {
      const o = S([[-0.48, -1.95], [0.48, -1.95], [0.92, -0.5], [0, 2.0], [-0.92, -0.5]]);
      return { outline: o, faces: roof(o, S([[0, -0.75]])), len: 3.95 * s, wid: 1.84 * s, noLume: true };
    }
    case 'arrow': {
      const o = S([[-1.25, -1.4], [1.25, -1.4], [0, 1.75]]);
      return { outline: o, faces: roof(o, S([[0, -0.4]])), len: 3.15 * s, wid: 2.5 * s, noLume: true };
    }
    case 'triangle': {
      const o = S([[-1.45, -1.3], [1.45, -1.3], [0, 1.6]]);
      const f = frame(o, 0.3 * s);
      return { outline: o, faces: f.faces, top: f.inner, lume: withLume ? f.inner : null, len: 2.9 * s, wid: 2.9 * s };
    }
    case 'lume-bar': {
      const o = S(rectPts(0.7, 1.85));
      const f = frame(o, 0.26 * s);
      return { outline: o, faces: f.faces, top: f.inner, lume: withLume ? f.inner : null, len: 3.7 * s, wid: 1.4 * s };
    }
    case 'square': {
      const o = S(rectPts(0.82, 0.82));
      const f = frame(o, 0.26 * s);
      return { outline: o, faces: f.faces, top: f.inner, lume: withLume ? f.inner : null, len: 1.64 * s, wid: 1.64 * s };
    }
    case 'square-tip': {
      const o = S([[0, -1.15], [1.15, 0], [0, 1.15], [-1.15, 0]]);
      return { outline: o, faces: roof(o, [[0, 0]]), len: 2.3 * s, wid: 2.3 * s, noLume: true };
    }
    case 'star': {
      const o = [];
      for (let k = 0; k < 10; k++) { const r = (k % 2 ? 0.5 : 1.25) * s, a = k * 36 * DEG; o.push([r * Math.sin(a), -r * Math.cos(a)]); }
      return { outline: o, faces: roof(o, [[0, 0]]), len: 2.5 * s, wid: 2.4 * s, noLume: true };
    }
    case 'circle-lume': return { circle: 1.25 * s, ring: 0.3 * s, lumeCircle: withLume, len: 2.5 * s, wid: 2.5 * s };
    case 'dot': return { circle: 0.55 * s, len: 1.1 * s, wid: 1.1 * s, dome: true };
    case 'gem': return { circle: 0.95 * s, ring: 0.24 * s, gem: true, len: 1.9 * s, wid: 1.9 * s, noLume: true };
    default: return null;
  }
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const isNumeral = (t) => t === 'arabic' || t === 'roman' || t === 'breguet';
function numeralText(type, value) {
  const i = ((value % 12) + 12) % 12;
  return type === 'roman' ? ROMAN[i] : String(i === 0 ? 12 : i);
}
function numeralFont(spec) {
  if (spec.font) return spec.font;
  return spec.type === 'roman' ? 'Cinzel' : spec.type === 'breguet' ? 'Cormorant Garamond' : 'Montserrat';
}

/** Height of a numeral in mm. */
const numeralH = (spec, u) => (spec.type === 'roman' ? 2.6 : spec.type === 'breguet' ? 3.2 : 3.0) * u * (spec.size || 1);

/** Size of a marker along the radius, used to place it inside the minute track. */
export function markerExtent(ctx, rc, spec, u, angle) {
  if (isNumeral(spec.type)) {
    const { w, hgt } = numeralBox(ctx, spec, u, 0);
    const radial = spec.orient === 'radial' || (spec.orient == null && spec.type === 'roman');
    if (radial) return { len: hgt, r: Math.max(w, hgt) / 2 };
    const a = angle * DEG;
    return { len: Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * hgt, r: Math.max(w, hgt) / 2 };
  }
  const g = build(spec.type, u * (spec.size || 1), spec.lume);
  if (!g) return { len: 0, r: 0 };
  return { len: g.len, r: Math.max(g.len, g.wid) / 2 };
}
function numeralBox(ctx, spec, u, value) {
  const hgt = numeralH(spec, u), em = hgt / 0.72;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = fontCss(numeralFont(spec), 100, spec.type === 'arabic' ? 600 : 500, spec.type === 'breguet');
  const w = (ctx.measureText(numeralText(spec.type, value)).width / 100) * em;
  ctx.restore();
  return { w, hgt, em };
}

// ---------- drawing ----------
function fillPts(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }

/** Draw one marker at (x, y), rotated by `rot` degrees (0 = pointing to 12). */
export function drawMarker(ctx, rc, spec, x, y, rot, u, env, value = 0) {
  if (!spec || spec.type === 'none') return;
  const lume = lumeOf(env.design);
  ctx.save();
  ctx.translate(x, y);
  if (isNumeral(spec.type)) { drawNumeral(ctx, rc, spec, rot, u, lume, value); ctx.restore(); return; }
  ctx.rotate(rot * DEG);
  const g = build(spec.type, u * (spec.size || 1), spec.lume);
  if (!g) { ctx.restore(); return; }
  const parts = g.parts || [g];
  const applied = spec.finish === 'applied';

  // A marker shape without a lume area gets a small lume dot just outside it.
  const pip = spec.lume && g.noLume ? { y: -g.len / 2 - 0.75 * u, r: 0.42 * u * (spec.size || 1) } : null;

  if (rc.lumePass) {
    ctx.fillStyle = lume.glow;
    ctx.shadowColor = lume.glow;
    ctx.shadowBlur = 0.9 * rc.s;
    for (const p of parts) {
      if (p.lume) { fillPts(ctx, p.lume); ctx.fill(); }
      if (p.lumeCircle) { ctx.beginPath(); ctx.arc(0, 0, p.circle - p.ring, 0, TAU); ctx.fill(); }
      if (!applied && spec.lume && !p.lume && !p.lumeCircle) {
        if (p.circle) { ctx.beginPath(); ctx.arc(0, 0, p.circle, 0, TAU); } else fillPts(ctx, p.outline);
        ctx.fill();
      }
    }
    if (pip) { ctx.beginPath(); ctx.arc(0, pip.y, pip.r, 0, TAU); ctx.fill(); }
    ctx.restore();
    return;
  }

  for (const p of parts) {
    if (p.circle) drawCircleMarker(ctx, rc, spec, p, rot, lume, applied);
    else if (applied) drawAppliedPoly(ctx, rc, spec, p, rot, lume);
    else drawPrintedPoly(ctx, spec, p, lume);
  }
  if (pip) drawLumeDot(ctx, rc, 0, pip.y, pip.r, lume, spec);
  ctx.restore();
}

function faceColour(metal, n, rot, contrast = 1) {
  const [wx, wy] = rotateVec(n, rot);
  const t = facing(wx, wy);
  return metalAt(metal, 0.5 + (Math.pow(t, 1.15) - 0.5) * 1.65 * contrast + 0.04);
}

function drawAppliedPoly(ctx, rc, spec, p, rot, lume) {
  const metal = spec.metal || 'steel';
  // 1. silhouette with a drop shadow (the marker stands off the dial)
  ctx.save();
  dropShadow(ctx, rc, 0.32, 0.6);
  ctx.fillStyle = metalAt(metal, 0.45);
  fillPts(ctx, p.outline); ctx.fill();
  ctx.restore();
  // 2. each tilted face
  for (const f of p.faces) {
    ctx.fillStyle = faceColour(metal, f.n, rot);
    fillPts(ctx, f.pts); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.02; ctx.stroke(); // hide hairline gaps
  }
  // 3. flat top: polished, or lume set into it
  const top = p.lume || p.top;
  if (top) {
    if (p.lume) {
      ctx.fillStyle = lume.day;
      fillPts(ctx, p.lume); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.14;
      fillPts(ctx, p.lume); ctx.stroke();
      ctx.restore();
    } else {
      const c = centroid(top), r = Math.max(...top.map(([x, y]) => Math.hypot(x - c[0], y - c[1])));
      const [lx, ly] = rotateVec([-1, -1], -rot);
      ctx.fillStyle = polishedLinear(ctx, metal, c[0] + lx * r, c[1] + ly * r, c[0] - lx * r, c[1] - ly * r, 2);
      fillPts(ctx, top); ctx.fill();
    }
  }
  // 4. crisp edges
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.045;
  fillPts(ctx, p.outline); ctx.stroke();
}

function drawPrintedPoly(ctx, spec, p, lume) {
  fillPts(ctx, p.outline);
  if (spec.lume && !p.lume) {
    ctx.fillStyle = lume.day; ctx.fill();
    ctx.strokeStyle = spec.color; ctx.lineWidth = 0.12; ctx.stroke();
  } else {
    ctx.fillStyle = spec.color; ctx.fill();
    if (p.lume) { ctx.fillStyle = lume.day; fillPts(ctx, p.lume); ctx.fill(); }
  }
}

function drawCircleMarker(ctx, rc, spec, p, rot, lume, applied) {
  const metal = spec.metal || 'steel', R = p.circle;
  if (!applied) {
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    if (spec.lume) {
      // printed lume plots sit slightly proud of the dial
      ctx.save(); dropShadow(ctx, rc, 0.08, 0.35); ctx.fillStyle = lume.day; ctx.fill(); ctx.restore();
      if (p.ring) { ctx.strokeStyle = spec.color; ctx.lineWidth = 0.1; ctx.stroke(); }
    } else { ctx.fillStyle = spec.color; ctx.fill(); }
    return;
  }
  ctx.save();
  dropShadow(ctx, rc, 0.3, 0.6);
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
  ctx.fillStyle = metalAt(metal, 0.5); ctx.fill();
  ctx.restore();
  // Polished ring: brightest on the side facing the light.
  const [lx, ly] = rotateVec([-0.55, -0.83], -rot);
  const ring = ctx.createLinearGradient(lx * R, ly * R, -lx * R, -ly * R);
  ring.addColorStop(0, metalAt(metal, 0.98)); ring.addColorStop(0.45, metalAt(metal, 0.55));
  ring.addColorStop(0.7, metalAt(metal, 0.18)); ring.addColorStop(1, metalAt(metal, 0.62));
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  const inner = R - (p.ring || R * 0.35);
  if (p.gem) { drawGem(ctx, inner, rot); }
  else if (p.lumeCircle) {
    ctx.fillStyle = lume.day;
    ctx.beginPath(); ctx.arc(0, 0, inner, 0, TAU); ctx.fill();
    const sh = ctx.createRadialGradient(-lx * inner * 0.3, -ly * inner * 0.3, inner * 0.6, 0, 0, inner);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = sh; ctx.fill();
  } else if (p.ring) {
    const top = ctx.createLinearGradient(-lx * inner, -ly * inner, lx * inner, ly * inner);
    top.addColorStop(0, metalAt(metal, 0.3)); top.addColorStop(0.5, metalAt(metal, 0.75)); top.addColorStop(1, metalAt(metal, 0.95));
    ctx.fillStyle = top; ctx.beginPath(); ctx.arc(0, 0, inner, 0, TAU); ctx.fill();
  } else if (p.dome) {
    const dome = ctx.createRadialGradient(lx * R * 0.4, ly * R * 0.4, R * 0.05, 0, 0, R);
    dome.addColorStop(0, metalAt(metal, 1)); dome.addColorStop(0.5, metalAt(metal, 0.55)); dome.addColorStop(1, metalAt(metal, 0.2));
    ctx.fillStyle = dome; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.045;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
}

function drawGem(ctx, r, rot) {
  // A round brilliant seen from above: a table in the middle and bright/dark facets.
  for (let k = 0; k < 16; k++) {
    const a0 = (k * 22.5) * DEG, a1 = ((k + 1) * 22.5) * DEG;
    const t = 0.5 + 0.5 * Math.sin(k * 2.1 + rot * DEG * 3);
    ctx.fillStyle = `rgb(${200 + 55 * t},${205 + 50 * t},${215 + 40 * t})`;
    if (k % 3 === 0) ctx.fillStyle = '#8f9bb0';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * 45 * DEG, rr = r * 0.48; k ? ctx.lineTo(rr * Math.cos(a), rr * Math.sin(a)) : ctx.moveTo(rr * Math.cos(a), rr * Math.sin(a)); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.4, r * 0.14, 0, TAU); ctx.fill();
}

function drawLumeDot(ctx, rc, x, y, r, lume, spec) {
  ctx.save();
  dropShadow(ctx, rc, 0.08, 0.35);
  ctx.fillStyle = lume.day;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.restore();
  if (spec.finish === 'applied') {
    ctx.strokeStyle = metalAt(spec.metal, 0.7); ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }
}

function drawNumeral(ctx, rc, spec, rot, u, lume, value) {
  const text = numeralText(spec.type, value);
  const { hgt, em } = numeralBox(ctx, spec, u, value);
  const radial = spec.orient === 'radial' || (spec.orient == null && spec.type === 'roman');
  const r = radial ? rot : 0;
  const family = numeralFont(spec), weight = spec.type === 'arabic' ? 600 : 500, italic = spec.type === 'breguet';
  inPixels(ctx, rc, 0, 0, r, (px) => {
    ctx.font = fontCss(family, em * px, weight, italic);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Glyphs sit a touch low in their box; nudge them to the optical centre.
    const yOff = hgt * px * 0.04;
    const H = hgt * px;
    if (rc.lumePass) {
      if (!spec.lume) return;
      ctx.fillStyle = lume.glow; ctx.shadowColor = lume.glow; ctx.shadowBlur = 0.9 * px;
      ctx.fillText(text, 0, yOff);
      return;
    }
    if (spec.finish === 'applied') {
      const metal = spec.metal || 'steel';
      ctx.save();
      dropShadow(ctx, rc, 0.3, 0.6);
      ctx.fillStyle = metalAt(metal, 0.4);
      ctx.fillText(text, 0, yOff);
      ctx.restore();
      if (spec.lume) {
        ctx.lineWidth = Math.max(1, 0.16 * px); ctx.strokeStyle = metalAt(metal, 0.75); ctx.lineJoin = 'round';
        ctx.strokeText(text, 0, yOff);
        ctx.fillStyle = lume.day; ctx.fillText(text, 0, yOff);
      } else {
        const [lx, ly] = rotateVec([-0.55, -0.83], -r);
        const gr = ctx.createLinearGradient(lx * H * 0.6, ly * H * 0.6, -lx * H * 0.6, -ly * H * 0.6);
        gr.addColorStop(0, metalAt(metal, 1)); gr.addColorStop(0.42, metalAt(metal, 0.62));
        gr.addColorStop(0.58, metalAt(metal, 0.3)); gr.addColorStop(1, metalAt(metal, 0.7));
        ctx.fillStyle = gr; ctx.fillText(text, 0, yOff);
        ctx.lineWidth = Math.max(0.6, 0.05 * px); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.strokeText(text, 0, yOff);
      }
    } else {
      if (spec.lume) {
        ctx.save(); dropShadow(ctx, rc, 0.06, 0.3);
        ctx.fillStyle = lume.day; ctx.fillText(text, 0, yOff); ctx.restore();
        ctx.lineWidth = Math.max(0.6, 0.08 * px); ctx.strokeStyle = spec.color; ctx.strokeText(text, 0, yOff);
      } else {
        ctx.fillStyle = spec.color; ctx.fillText(text, 0, yOff);
      }
    }
  });
}

// ---------- the twelve hour slots ----------
/** Where each slot's marker sits (centre + hit radius), for drawing and for dragging. */
export function slotLayout(ctx, rc, d, g) {
  return d.slots.map((spec, i) => {
    const ext = spec && spec.type !== 'none' ? markerExtent(ctx, rc, spec, g.u, i * 30) : { len: 2.5 * g.u, r: 1.4 * g.u };
    const p = slotPosition(g, i, ext.len);
    return { i, x: p.x, y: p.y, a: p.a, r: Math.max(ext.r, 1.1 * g.u), spec };
  });
}

export function drawSlots(ctx, rc, d, g, env) {
  for (const s of slotLayout(ctx, rc, d, g)) {
    if (!s.spec || s.spec.type === 'none') continue;
    if (env.hideSlot === s.i) continue;
    drawMarker(ctx, rc, s.spec, s.x, s.y, s.a, g.u, env, s.i);
  }
}

/** Small preview of one marker on a patch of dial (used by the parts tray). */
export function markerSwatchColour(d) {
  return lum(d.dial.color) > 0.6 ? darken(d.dial.color, 0.02) : d.dial.color;
}
