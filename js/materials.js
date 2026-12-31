// Metals, lume and the reusable surface textures (brushing, grain, sun rays).
// Realism trick: polished metal is a mirror, so it shows sharp bright and dark
// bands (reflections of the studio). Brushed metal shows soft, smeared light.

import { DEG, LIGHT_DEG, clamp, mix, rng, alpha } from './util.js';

export const METALS = {
  steel:        { name: 'Steel',       dark: '#4b5056', mid: '#adb2b7', light: '#f5f7f9' },
  titanium:     { name: 'Titanium',    dark: '#3f4144', mid: '#8b8c8b', light: '#d2d1cc' },
  'yellow-gold':{ name: 'Yellow gold', dark: '#6b4c1a', mid: '#c9a259', light: '#fde9b4' },
  'rose-gold':  { name: 'Rose gold',   dark: '#673b30', mid: '#c98e79', light: '#fadccf' },
  bronze:       { name: 'Bronze',      dark: '#432d18', mid: '#93683e', light: '#e4c08e' },
  'black-pvd':  { name: 'Black PVD',   dark: '#0a0a0c', mid: '#2a2b2f', light: '#8d9096' },
  blued:        { name: 'Blued steel', dark: '#061038', mid: '#1d3c96', light: '#86a8ff' },
  // movement finishes
  rhodium:      { name: 'Rhodium',     dark: '#565c63', mid: '#b3b9bf', light: '#f3f6f8' },
  gilt:         { name: 'Gilt',        dark: '#6a4e20', mid: '#c4a062', light: '#f7e4b0' },
  ruthenium:    { name: 'Ruthenium',   dark: '#121316', mid: '#43474d', light: '#a4a9b0' },
  'german-silver': { name: 'German silver', dark: '#625c4c', mid: '#bfb69e', light: '#f4efe1' },
  brass:        { name: 'Gilded brass', dark: '#6b4a1a', mid: '#c99b4c', light: '#fbe5ae' },
  glucydur:     { name: 'Glucydur',    dark: '#5b3a17', mid: '#b98649', light: '#f5d8a2' },
};

export const LUME = {
  c3:      { name: 'C3 green',    day: '#e2ecc2', glow: '#8cff6b' },
  bgw9:    { name: 'BGW9 blue',   day: '#eef2f2', glow: '#5fd2ff' },
  vintage: { name: 'Vintage',     day: '#d9c193', glow: '#b6e86a' },
  white:   { name: 'Old radium',  day: '#e8dcc0', glow: '#d6ff8a' },
  orange:  { name: 'Orange',      day: '#f3b47a', glow: '#ff9a3c' },
};
export const lumeOf = (d) => LUME[d.lume?.color] || LUME.c3;

/** Colour of a metal at brightness t (0 = in shadow, 1 = catching the light). */
export function metalAt(metal, t) {
  const m = METALS[metal] || METALS.steel;
  t = clamp(t, 0, 1);
  return t < 0.5 ? mix(m.dark, m.mid, t * 2) : mix(m.mid, m.light, (t - 0.5) * 2);
}

/** Canvas conic gradient that starts at a watch angle. */
export function conicFrom(ctx, startDeg, x = 0, y = 0) {
  return ctx.createConicGradient((startDeg - 90) * DEG, x, y);
}

// Polished: mirror-like bands. Stops go round the circle starting at the light.
export function polishedConic(ctx, metal, x = 0, y = 0, twist = 0) {
  const g = conicFrom(ctx, LIGHT_DEG + twist, x, y);
  const s = [[0, .97], [.05, .86], [.12, .5], [.19, .22], [.27, .5], [.35, .8], [.42, .55], [.5, .14],
    [.58, .38], [.66, .72], [.74, .42], [.82, .2], [.89, .58], [.95, .9], [1, .97]];
  for (const [o, t] of s) g.addColorStop(o, metalAt(metal, t));
  return g;
}
// Brushed: soft light that slowly fades round the circle.
export function brushedConic(ctx, metal, x = 0, y = 0) {
  const g = conicFrom(ctx, LIGHT_DEG, x, y);
  const s = [[0, .78], [.12, .7], [.25, .55], [.4, .44], [.5, .4], [.6, .45], [.75, .56], [.88, .7], [1, .78]];
  for (const [o, t] of s) g.addColorStop(o, metalAt(metal, t));
  return g;
}
export function polishedLinear(ctx, metal, x0, y0, x1, y1, bands = 1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  const s = bands > 1
    ? [[0, .95], [.14, .62], [.3, .2], [.44, .52], [.56, .86], [.7, .5], [.84, .2], [1, .55]]
    : [[0, .92], [.35, .62], [.62, .3], [.8, .45], [1, .2]];
  for (const [o, t] of s) g.addColorStop(o, metalAt(metal, t));
  return g;
}
export function brushedLinear(ctx, metal, x0, y0, x1, y1, from = .72, to = .38) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, metalAt(metal, from));
  g.addColorStop(.5, metalAt(metal, (from + to) / 2 + .03));
  g.addColorStop(1, metalAt(metal, to));
  return g;
}

// ---------- textures (made once, reused everywhere) ----------
const tex = {};
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Fine straight streaks, like satin brushing. Tiles horizontally. */
export function brushTex() {
  if (tex.brush) return tex.brush;
  const c = canvas(512, 512), g = c.getContext('2d'), r = rng(11);
  for (let i = 0; i < 3400; i++) {
    const y = r() * 512, x = r() * 512, len = 30 + r() * 420, a = 0.015 + r() * 0.06;
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.2})`;
    const hgt = 0.5 + r() * 0.9;
    g.fillRect(x, y, len, hgt);
    if (x + len > 512) g.fillRect(x - 512, y, len, hgt);
  }
  return (tex.brush = c);
}

/** Even, fine grain for matte surfaces. */
export function grainTex() {
  if (tex.grain) return tex.grain;
  const c = canvas(256, 256), g = c.getContext('2d');
  const img = g.createImageData(256, 256), r = rng(5);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = r() * 26;
  }
  g.putImageData(img, 0, 0);
  return (tex.grain = c);
}

/** Concentric circles, for radially brushed round parts (and subdial "azurage"). */
export function ringsTex() {
  if (tex.rings) return tex.rings;
  const N = 1024, c = canvas(N, N), g = c.getContext('2d'), r = rng(3);
  for (let rad = 1; rad < N / 2; rad += 0.9) {
    g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.07})` : `rgba(0,0,0,${0.03 + r() * 0.08})`;
    g.lineWidth = 0.6;
    g.beginPath(); g.arc(N / 2, N / 2, rad, 0, Math.PI * 2); g.stroke();
  }
  return (tex.rings = c);
}

/** Thin lines radiating from the centre: the "sunburst" brushing. */
export function raysTex() {
  if (tex.rays) return tex.rays;
  const N = 1400, c = canvas(N, N), g = c.getContext('2d'), r = rng(9);
  g.translate(N / 2, N / 2);
  for (let i = 0; i < 2600; i++) {
    const a = r() * Math.PI * 2;
    g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.03 + r() * 0.09})` : `rgba(0,0,0,${0.04 + r() * 0.1})`;
    g.lineWidth = 0.5 + r() * 0.8;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * N, Math.sin(a) * N); g.stroke();
  }
  return (tex.rays = c);
}

/**
 * A repeating texture fill. The texture keeps one texel per screen pixel at any
 * zoom, so brushing always looks fine instead of getting blocky when zoomed in.
 */
export function texPattern(ctx, rc, texture, rotateDeg = 0, density = 1) {
  const p = ctx.createPattern(texture, 'repeat');
  const k = density / rc.s;
  p.setTransform(new DOMMatrix().rotateSelf(rotateDeg).scaleSelf(k, k));
  return p;
}

/** Draw a centred circular texture (rings or rays) big enough to cover radius r. */
export function drawCentredTex(ctx, rc, texture, r, opacity = 1, x = 0, y = 0) {
  const size = Math.max(texture.width / rc.s, r * 2.05);
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.drawImage(texture, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

/** Fill the current path with a satin streak overlay. */
export function brushOverlay(ctx, rc, rotateDeg = 0, opacity = 1) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = texPattern(ctx, rc, brushTex(), rotateDeg);
  ctx.fill('evenodd');
  ctx.restore();
}

/**
 * Inner shadow: darkens the inside of a shape near the edges that face the light,
 * as if a wall above it blocks the light. trace() draws the shape's outline.
 */
export function innerShadow(ctx, rc, trace, { blur = 1.2, dx = 0.35, dy = 0.55, strength = 0.65, color = '#000' } = {}) {
  ctx.save();
  ctx.beginPath(); trace(ctx); ctx.clip();
  ctx.beginPath();
  ctx.rect(-500, -500, 1000, 1000);
  trace(ctx);
  ctx.shadowColor = alpha(color, strength);
  ctx.shadowBlur = blur * rc.s;
  ctx.shadowOffsetX = dx * rc.s;
  ctx.shadowOffsetY = dy * rc.s;
  ctx.fillStyle = '#000';
  ctx.fill('evenodd');
  ctx.restore();
}

/** Set a soft drop shadow, measured in millimetres (canvas wants device pixels). */
export function dropShadow(ctx, rc, height = 0.4, darkness = 0.5, blurMul = 1) {
  ctx.shadowColor = `rgba(0,0,0,${darkness})`;
  ctx.shadowBlur = Math.max(0.5, height * 1.1 * blurMul * rc.s);
  ctx.shadowOffsetX = height * 0.6 * rc.s;
  ctx.shadowOffsetY = height * 0.85 * rc.s;
}
export function noShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
}
