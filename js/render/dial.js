// The dial surface: base colour, finish texture, optional picture, the rehaut
// (sloped ring round the dial), minute track, subdials and the date / moon windows.
// Markers, text and logos are drawn separately on top (items.js, markers.js).

import { DEG, TAU, LIGHT_DEG, polar, rotateVec, facing, mix, alpha, lighten, darken, lum, inkFor, rng } from '../util.js';
import {
  conicFrom, raysTex, grainTex, ringsTex, texPattern, drawCentredTex, innerShadow, dropShadow,
  metalAt, polishedLinear,
} from '../materials.js';
import { subdials, dateWindow, dayWindow, moonWindow } from '../geometry.js';
import { fontCss, inPixels } from './textutil.js';
import { slotLayout } from './markers.js';
import { heartAperture } from './movement.js';

// ---------- textures ----------
/** Brushed lines radiating from the centre catch the light in two opposite wedges. */
function sunburst(ctx, rc, color, R, strength = 1, x = 0, y = 0) {
  const L = lum(color);
  const hi = (0.16 + 0.22 * (1 - L)) * strength, lo = (0.2 + 0.25 * L) * strength;
  const W = (a) => `rgba(255,255,255,${a})`, B = (a) => `rgba(0,0,0,${a})`;
  const gr = conicFrom(ctx, LIGHT_DEG, x, y);
  [[0, W(hi)], [0.07, W(hi * 0.55)], [0.16, B(lo * 0.4)], [0.25, B(lo)], [0.34, B(lo * 0.4)], [0.43, W(hi * 0.45)],
    [0.5, W(hi * 0.85)], [0.57, W(hi * 0.45)], [0.66, B(lo * 0.4)], [0.75, B(lo)], [0.84, B(lo * 0.4)], [0.93, W(hi * 0.55)], [1, W(hi)]]
    .forEach(([o, c]) => gr.addColorStop(o, c));
  ctx.fillStyle = gr;
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  drawCentredTex(ctx, rc, raysTex(), R, 0.6 * strength, x, y);
}
function grain(ctx, rc, R, opacity = 1) {
  ctx.save(); ctx.globalAlpha *= opacity;
  ctx.fillStyle = texPattern(ctx, rc, grainTex());
  ctx.fillRect(-R, -R, R * 2, R * 2);
  ctx.restore();
}
function softLight(ctx, R, strength = 1) {
  const gr = ctx.createRadialGradient(-R * 0.45, -R * 0.55, 0, 0, 0, R * 1.25);
  gr.addColorStop(0, `rgba(255,255,255,${0.1 * strength})`);
  gr.addColorStop(0.55, 'rgba(255,255,255,0)');
  gr.addColorStop(1, `rgba(0,0,0,${0.18 * strength})`);
  ctx.fillStyle = gr; ctx.fillRect(-R, -R, R * 2, R * 2);
}
function gloss(ctx, R, strength = 1) {
  softLight(ctx, R, 1.2 * strength);
  const gr = ctx.createRadialGradient(-R * 0.38, -R * 0.5, R * 0.02, -R * 0.3, -R * 0.42, R * 0.75);
  gr.addColorStop(0, `rgba(255,255,255,${0.16 * strength})`);
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(-R, -R, R * 2, R * 2);
}
function fume(ctx, rc, D, R) {
  const edge = D.color2 && D.color2 !== D.color ? D.color2 : darken(D.color, 0.75);
  const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.02);
  gr.addColorStop(0, lighten(D.color, 0.14));
  gr.addColorStop(0.45, D.color);
  gr.addColorStop(1, edge);
  ctx.fillStyle = gr; ctx.fillRect(-R, -R, R * 2, R * 2);
}

/** Raised square studs in a grid (tapisserie / waffle / clous de Paris). Faces are batched per direction. */
function studs(ctx, D, R, { cell, gap, top, rot = 0, pyramid = false }) {
  const base = D.color, Lb = lum(base);
  const dark = darken(base, 0.42), light = lighten(base, Lb > 0.6 ? 0.45 : 0.3);
  ctx.save();
  ctx.rotate(rot * DEG);
  ctx.fillStyle = darken(base, 0.55);
  ctx.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const paths = dirs.map(() => new Path2D()), tops = new Path2D();
  const n = Math.ceil((R * 1.45) / cell);
  const h = (cell - gap) / 2, t = pyramid ? 0 : (top * (cell - gap)) / 2;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const cx = i * cell, cy = j * cell;
    if (cx * cx + cy * cy > R * R * 2.2) continue;
    const o = [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]];
    const q = [[cx - t, cy - t], [cx + t, cy - t], [cx + t, cy + t], [cx - t, cy + t]];
    for (let k = 0; k < 4; k++) {
      const a = o[k], b = o[(k + 1) % 4], c = q[(k + 1) % 4], e = q[k];
      const p = paths[k];
      p.moveTo(a[0], a[1]); p.lineTo(b[0], b[1]); p.lineTo(c[0], c[1]); p.lineTo(e[0], e[1]); p.closePath();
    }
    if (!pyramid) tops.rect(cx - t, cy - t, 2 * t, 2 * t);
  }
  dirs.forEach((n0, k) => {
    const t2 = facing(...rotateVec(n0, rot));
    ctx.fillStyle = mix(dark, light, Math.pow(t2, 1.2));
    ctx.fill(paths[k]);
  });
  if (!pyramid) { ctx.fillStyle = mix(base, light, 0.2); ctx.fill(tops); }
  ctx.restore();
}

function guilloche(ctx, rc, D, R) {
  sunburst(ctx, rc, D.color, R, 0.45);
  const W = (a) => `rgba(255,255,255,${a})`, B = (a) => `rgba(0,0,0,${a})`;
  const strokeA = conicFrom(ctx, LIGHT_DEG), strokeB = conicFrom(ctx, LIGHT_DEG + 90);
  [[0, W(0.35)], [0.25, B(0.3)], [0.5, W(0.3)], [0.75, B(0.3)], [1, W(0.35)]].forEach(([o, c]) => strokeA.addColorStop(o, c));
  [[0, B(0.28)], [0.25, W(0.25)], [0.5, B(0.28)], [0.75, W(0.25)], [1, B(0.28)]].forEach(([o, c]) => strokeB.addColorStop(o, c));
  ctx.lineWidth = 0.075;
  let k = 0;
  for (let r = 0.45; r < R * 1.05; r += 0.19, k++) {
    ctx.beginPath();
    for (let a = 0; a <= 360; a += 2) {
      const rr = r + 0.12 * Math.sin(a * DEG * 18 + r * 1.7);
      const [x, y] = polar(rr, a);
      a ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = k % 2 ? strokeA : strokeB;
    ctx.stroke();
  }
}

function stripes(ctx, rc, D, R) {
  fume(ctx, rc, D, R);
  const pitch = 0.95;
  for (let y = -R; y < R; y += pitch) {
    const gr = ctx.createLinearGradient(0, y, 0, y + pitch);
    gr.addColorStop(0, 'rgba(0,0,0,0.42)');
    gr.addColorStop(0.18, 'rgba(255,255,255,0.13)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    gr.addColorStop(0.86, 'rgba(0,0,0,0.08)');
    gr.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = gr;
    ctx.fillRect(-R, y, R * 2, pitch);
  }
  softLight(ctx, R, 0.9);
}

function linen(ctx, rc, D, R) {
  const r = rng(21);
  const sets = [['rgba(255,255,255,0.10)', 0], ['rgba(0,0,0,0.16)', 0], ['rgba(255,255,255,0.08)', 1], ['rgba(0,0,0,0.13)', 1]];
  ctx.lineWidth = 0.05;
  for (const [col, vertical] of sets) {
    const p = new Path2D();
    for (let v = -R; v < R; v += 0.11) {
      if (r() < 0.5) continue;
      if (vertical) { p.moveTo(v, -R); p.lineTo(v, R); } else { p.moveTo(-R, v); p.lineTo(R, v); }
    }
    ctx.strokeStyle = col; ctx.stroke(p);
  }
  softLight(ctx, R, 0.8);
}

function sector(ctx, rc, D, R, g) {
  const ink = alpha(inkFor(D.color), 0.75);
  const inner = R * 0.56, outer = R * 0.8;
  ctx.fillStyle = lighten(D.color, 0.07);
  ctx.beginPath(); ctx.arc(0, 0, inner, 0, TAU); ctx.fill();
  sunburst(ctx, rc, D.color, inner, 0.5);
  ctx.strokeStyle = ink; ctx.lineWidth = 0.09;
  for (const r of [inner, outer]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
  grain(ctx, rc, R, 0.5);
  softLight(ctx, R, 0.6);
}

function tropical(ctx, rc, D, R) {
  const r = rng(77);
  for (let i = 0; i < 46; i++) {
    const [x, y] = polar(r() * R, r() * 360), rad = 1.5 + r() * R * 0.55;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const c = r() < 0.55 ? lighten(D.color, 0.25 + r() * 0.2) : darken(D.color, 0.25 + r() * 0.2);
    gr.addColorStop(0, alpha(c, 0.22 + r() * 0.2)); gr.addColorStop(1, alpha(c, 0));
    ctx.fillStyle = gr; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const edge = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R);
  edge.addColorStop(0, 'rgba(60,35,10,0)'); edge.addColorStop(1, 'rgba(60,35,10,0.35)');
  ctx.fillStyle = edge; ctx.fillRect(-R, -R, R * 2, R * 2);
  grain(ctx, rc, R, 1);
  softLight(ctx, R, 0.7);
}

function meteorite(ctx, rc, D, R) {
  const r = rng(13);
  for (const ang of [12, 72, 132]) {
    ctx.save(); ctx.rotate(ang * DEG);
    for (let i = 0; i < 70; i++) {
      const off = (r() * 2 - 1) * R * 1.2, w = 0.12 + r() * r() * 1.4;
      ctx.fillStyle = r() < 0.55 ? `rgba(255,255,255,${0.05 + r() * 0.14})` : `rgba(0,0,0,${0.06 + r() * 0.16})`;
      ctx.fillRect(-R * 1.5, off, R * 3, w);
    }
    ctx.restore();
  }
  grain(ctx, rc, R, 0.9);
  softLight(ctx, R, 1);
}

const TEXTURE = {
  sunburst: (ctx, rc, D, R) => sunburst(ctx, rc, D.color, R),
  matte: (ctx, rc, D, R) => { grain(ctx, rc, R, 0.9); softLight(ctx, R, 0.7); },
  gloss: (ctx, rc, D, R) => gloss(ctx, R),
  fume: (ctx, rc, D, R) => { fume(ctx, rc, D, R); sunburst(ctx, rc, D.color, R, 0.45); },
  tapisserie: (ctx, rc, D, R) => { studs(ctx, D, R, { cell: 0.95, gap: 0.16, top: 0.46 }); softLight(ctx, R, 0.8); },
  waffle: (ctx, rc, D, R) => { studs(ctx, D, R, { cell: 1.45, gap: 0.26, top: 0.6 }); sunburst(ctx, rc, D.color, R, 0.35); },
  clous: (ctx, rc, D, R) => { studs(ctx, D, R, { cell: 0.62, gap: 0.04, top: 0, rot: 45, pyramid: true }); softLight(ctx, R, 0.8); },
  guilloche: (ctx, rc, D, R) => guilloche(ctx, rc, D, R),
  stripes: (ctx, rc, D, R) => stripes(ctx, rc, D, R),
  linen: (ctx, rc, D, R) => linen(ctx, rc, D, R),
  sector: (ctx, rc, D, R, g) => sector(ctx, rc, D, R, g),
  enamel: (ctx, rc, D, R) => { grain(ctx, rc, R, 0.25); gloss(ctx, R, 0.9); },
  tropical: (ctx, rc, D, R) => tropical(ctx, rc, D, R),
  meteorite: (ctx, rc, D, R) => meteorite(ctx, rc, D, R),
};

// ---------- the rehaut (sloped inner ring) ----------
function ringPath(ctx, outer, inner) {
  ctx.beginPath(); outer.trace(ctx); inner.trace(ctx);
}
function drawRehaut(ctx, rc, d, g) {
  const outer = g.bezelInner, inner = g.dial;
  const col = d.rehaut.color || darken(d.dial.color, lum(d.dial.color) > 0.6 ? 0.08 : 0.12);
  ctx.save();
  ringPath(ctx, outer, inner);
  ctx.fillStyle = col; ctx.fill('evenodd');
  ctx.clip('evenodd');
  // The ring slopes down towards the dial, so the far side (lower right) faces the light.
  const gr = conicFrom(ctx, LIGHT_DEG);
  [[0, 'rgba(0,0,0,0.45)'], [0.25, 'rgba(0,0,0,0.12)'], [0.5, 'rgba(255,255,255,0.16)'], [0.75, 'rgba(0,0,0,0.12)'], [1, 'rgba(0,0,0,0.45)']]
    .forEach(([o, c]) => gr.addColorStop(o, c));
  ctx.fillStyle = gr;
  ctx.fillRect(-g.R * 1.2, -g.R * 1.5, g.R * 2.4, g.R * 3);
  const ink = d.rehaut.textColor || inkFor(col);
  if (d.rehaut.style === 'ticks') {
    const minor = new Path2D(), major = new Path2D();
    for (let m = 0; m < 60; m++) {
      const a = m * 6, ro = outer.dist(a), ri = inner.dist(a), mid = (ro + ri) / 2, half = (ro - ri) * (m % 5 ? 0.22 : 0.38);
      const [x0, y0] = polar(mid - half, a), [x1, y1] = polar(mid + half, a);
      const p = m % 5 ? minor : major; p.moveTo(x0, y0); p.lineTo(x1, y1);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.08; ctx.stroke(minor);
    ctx.lineWidth = 0.2; ctx.stroke(major);
  } else if (d.rehaut.style === 'engraved' && d.rehaut.text) {
    engraveRing(ctx, rc, outer, inner, d.rehaut.text, col);
  }
  ctx.restore();
  // edge where the ring meets the bezel: a thin shadow line
  ctx.save();
  innerShadow(ctx, rc, (c) => outer.trace(c), { blur: 0.5, dx: 0.12, dy: 0.18, strength: 0.6 });
  ctx.restore();
}

function engraveRing(ctx, rc, outer, inner, text, col) {
  const mid0 = (outer.dist(0) + inner.dist(0)) / 2, width = outer.dist(0) - inner.dist(0);
  const size = width * 0.62;
  const unit = `${text.toUpperCase()}  ·  `;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = fontCss('Montserrat', 100, 500);
  const charW = [...unit].map((c) => (ctx.measureText(c).width / 100) * size);
  ctx.restore();
  const unitW = charW.reduce((a, b) => a + b, 0) * 1.08;
  const circ = TAU * mid0;
  const reps = Math.max(1, Math.floor(circ / unitW));
  const scale = circ / (reps * unitW);
  let pos = 0;
  for (let k = 0; k < reps; k++) {
    [...unit].forEach((ch, i) => {
      const adv = charW[i] * 1.08 * scale;
      const a = ((pos + adv / 2) / circ) * 360;
      pos += adv;
      if (ch === ' ') return;
      const r = (outer.dist(a) + inner.dist(a)) / 2;
      const [x, y] = polar(r, a);
      inPixels(ctx, rc, x, y, a, (px) => {
        ctx.font = fontCss('Montserrat', size * px, 500);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = lighten(col, 0.25); ctx.fillText(ch, 0.06 * px, 0.08 * px);
        ctx.fillStyle = darken(col, 0.45); ctx.fillText(ch, 0, 0);
      });
    });
  }
}

// ---------- minute track ----------
function drawTrack(ctx, rc, d, g) {
  const st = d.track.style;
  if (!st || st === 'none') return;
  const u = g.u, col = d.track.color, dial = g.dial;
  const edge = (a) => dial.dist(a) - 0.3 * u;
  const line = (p, a, r0, r1) => { const [x0, y0] = polar(r0, a), [x1, y1] = polar(r1, a); p.moveTo(x0, y0); p.lineTo(x1, y1); };
  const shapeLine = (offset) => { ctx.beginPath(); for (let a = 0; a <= 360; a += 1) { const [x, y] = polar(edge(a) - offset, a); a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.stroke(); };
  ctx.save();
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'butt';
  const minor = new Path2D(), major = new Path2D();
  if (st === 'ticks' || st === 'h24') {
    for (let m = 0; m < 60; m++) { const a = m * 6, e = edge(a); line(m % 5 ? minor : major, a, e, e - (m % 5 ? 0.85 : 1.25) * u); }
    ctx.lineWidth = 0.11 * u; ctx.stroke(minor);
    ctx.lineWidth = 0.26 * u; ctx.stroke(major);
  } else if (st === 'railroad') {
    ctx.lineWidth = 0.08 * u; shapeLine(0.1 * u); shapeLine(1.35 * u);
    for (let m = 0; m < 60; m++) { const a = m * 6, e = edge(a); line(m % 5 ? minor : major, a, e - 0.1 * u, e - 1.35 * u); }
    ctx.lineWidth = 0.09 * u; ctx.stroke(minor);
    ctx.lineWidth = 0.22 * u; ctx.stroke(major);
  } else if (st === 'dots') {
    for (let m = 0; m < 60; m++) {
      const a = m * 6, [x, y] = polar(edge(a) - 0.55 * u, a);
      ctx.beginPath(); ctx.arc(x, y, (m % 5 ? 0.13 : 0.3) * u, 0, TAU); ctx.fill();
    }
  } else if (st === 'numbers') {
    for (let m = 0; m < 60; m++) { const a = m * 6, e = edge(a) - 1.4 * u; line(m % 5 ? minor : major, a, e, e - (m % 5 ? 0.7 : 1.0) * u); }
    ctx.lineWidth = 0.1 * u; ctx.stroke(minor);
    ctx.lineWidth = 0.22 * u; ctx.stroke(major);
    for (let m = 5; m <= 60; m += 5) {
      const a = m * 6, [x, y] = polar(edge(a) - 0.62 * u, a);
      inPixels(ctx, rc, x, y, a, (px) => {
        ctx.font = fontCss('Barlow Condensed', 1.05 * u * px, 600);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(m).padStart(2, '0'), 0, 0);
      });
    }
  } else if (st === 'fifths') {
    const fine = new Path2D();
    for (let k = 0; k < 300; k++) {
      const a = k * 1.2, e = edge(a);
      if (k % 25 === 0) line(major, a, e, e - 1.7 * u);
      else if (k % 5 === 0) line(minor, a, e, e - 1.0 * u);
      else line(fine, a, e, e - 0.55 * u);
    }
    ctx.lineWidth = 0.05 * u; ctx.stroke(fine);
    ctx.lineWidth = 0.1 * u; ctx.stroke(minor);
    ctx.lineWidth = 0.24 * u; ctx.stroke(major);
    ctx.lineWidth = 0.06 * u; shapeLine(0.55 * u);
  }
  if (st === 'h24') {
    for (let h = 1; h <= 12; h++) {
      const a = h * 30, [x, y] = polar(g.dialR * 0.5, a);
      inPixels(ctx, rc, x, y, 0, (px) => {
        ctx.font = fontCss('Barlow Condensed', 1.05 * u * px, 500);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(h + 12), 0, 0);
      });
    }
  }
  ctx.restore();
}

// ---------- subdials ----------
export function subColour(d) {
  if (d.comp.subColor) return d.comp.subColor;
  return lum(d.dial.color) > 0.5 ? darken(d.dial.color, 0.05) : lighten(d.dial.color, 0.04);
}
function drawSubdial(ctx, rc, d, g, s) {
  if (s.kind === 'power' && s.style === 'fan') return powerFan(ctx, rc, d, g, s);
  if (s.kind === 'power' && s.style === 'linear') return powerLinear(ctx, rc, d, g, s);
  if (s.small && s.style === 'disc') return secondsAperture(ctx, rc, d, g, s);
  const printed = s.small && s.style === 'printed';
  const col = printed ? d.dial.color : subColour(d), u = g.u;
  const trace = (c) => { c.moveTo(s.x + s.r, s.y); c.arc(s.x, s.y, s.r, 0, TAU); };
  if (!printed) {
    ctx.save();
    ctx.beginPath(); trace(ctx); ctx.clip();
    ctx.fillStyle = col; ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    // "azurage": fine concentric grooves that shimmer
    drawCentredTex(ctx, rc, ringsTex(), s.r, 1.6, s.x, s.y);
    sunburst(ctx, rc, col, s.r, 0.25, s.x, s.y);
    ctx.restore();
    innerShadow(ctx, rc, trace, { blur: 0.45, dx: 0.12, dy: 0.18, strength: 0.55 });
  }
  const ink = printed ? d.track.color || inkFor(col) : inkFor(col);
  ctx.strokeStyle = ink; ctx.fillStyle = ink;
  ctx.lineWidth = 0.07 * u;
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r - 0.08 * u, 0, TAU); ctx.stroke();
  const tick = (a, len, w) => {
    const [x0, y0] = polar(s.r - 0.15 * u, a), [x1, y1] = polar(s.r - 0.15 * u - len, a);
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(s.x + x0, s.y + y0); ctx.lineTo(s.x + x1, s.y + y1); ctx.stroke();
  };
  const label = (a, txt, inset) => {
    const [x, y] = polar(s.r - inset, a);
    inPixels(ctx, rc, s.x + x, s.y + y, 0, (px) => {
      ctx.font = fontCss('Barlow Condensed', 0.95 * u * px, 600);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0);
    });
  };
  if (s.kind === 'seconds' && printed) {
    // a printed railroad ring straight on the dial, no recess
    ctx.lineWidth = 0.06 * u;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r - 0.75 * u, 0, TAU); ctx.stroke();
    for (let k = 0; k < 60; k++) tick(k * 6, k % 5 ? 0.6 * u : 1.0 * u, k % 5 ? 0.05 * u : 0.13 * u);
    [[15, 90], [30, 180], [45, 270], [60, 0]].forEach(([n, a]) => label(a, String(n), 2.0 * u));
  } else if (s.kind === 'seconds') {
    for (let k = 0; k < 60; k++) tick(k * 6, k % 5 ? 0.35 * u : 0.65 * u, k % 5 ? 0.05 * u : 0.12 * u);
    [[20, 120], [40, 240], [60, 0]].forEach(([n, a]) => label(a, String(n), 1.55 * u));
  } else if (s.kind === 'minutes30') {
    for (let k = 0; k < 30; k++) tick(k * 12, k % 5 ? 0.38 * u : 0.7 * u, k % 5 ? 0.06 * u : 0.13 * u);
    [[10, 120], [20, 240], [30, 0]].forEach(([n, a]) => label(a, String(n), 1.6 * u));
  } else if (s.kind === 'hours12') {
    for (let k = 0; k < 12; k++) tick(k * 30, k % 3 ? 0.45 * u : 0.75 * u, k % 3 ? 0.07 * u : 0.13 * u);
    [[3, 90], [6, 180], [9, 270], [12, 0]].forEach(([n, a]) => label(a, String(n), 1.6 * u));
  } else if (s.kind === 'power') {
    for (let k = 0; k <= 8; k++) tick(-60 + k * 15, k % 2 ? 0.4 * u : 0.75 * u, k % 2 ? 0.07 * u : 0.13 * u);
    ctx.strokeStyle = '#c8382f'; tick(-60, 0.75 * u, 0.2 * u);
    label(-60, '0', 1.55 * u); label(60, '48', 1.55 * u);
    const [x, y] = polar(s.r * 0.45, 180);
    inPixels(ctx, rc, s.x + x, s.y + y, 0, (px) => {
      ctx.fillStyle = ink; ctx.font = fontCss('Montserrat', 0.62 * u * px, 500);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('RESERVE', 0, 0);
    });
  }
}

/** Small seconds on a turning disc: here only the opening it turns in (the disc is in hands.js). */
function secondsAperture(ctx, rc, d, g, s) {
  const u = g.u, metal = d.slots.find((x) => x && x.finish === 'applied')?.metal || 'steel';
  const trace = (c) => { c.moveTo(s.x + s.r, s.y); c.arc(s.x, s.y, s.r, 0, TAU); };
  ctx.save(); ctx.beginPath(); trace(ctx); ctx.fillStyle = '#0c0c0d'; ctx.fill(); ctx.restore();
  // a thin polished frame round the opening
  ctx.save();
  dropShadow(ctx, rc, 0.15, 0.4);
  ctx.lineWidth = 0.42 * u;
  ctx.strokeStyle = polishedLinear(ctx, metal, s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r, 2);
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 0.1 * u, 0, TAU); ctx.stroke();
  ctx.restore();
}

/** Power reserve printed as a fan on the dial; the hand pivots at (s.x, s.y). */
function powerFan(ctx, rc, d, g, s) {
  const u = g.u, ink = d.track.color || inkFor(d.dial.color);
  const at = (a, r) => { const [x, y] = polar(r, a); return [s.x + x, s.y + y]; };
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  // the scale: a thin arc with ticks, the last fifth in red
  ctx.lineWidth = 0.08 * u;
  ctx.beginPath(); ctx.arc(s.x, s.y, s.r, (-150) * DEG, (-30) * DEG); ctx.stroke();
  for (let k = 0; k <= 12; k++) {
    const a = -60 + k * 10, len = k % 3 ? 0.45 * u : 0.85 * u;
    ctx.lineWidth = k % 3 ? 0.07 * u : 0.14 * u;
    ctx.strokeStyle = k <= 2 ? '#c8382f' : ink;
    const [x0, y0] = at(a, s.r), [x1, y1] = at(a, s.r + len);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  const label = (txt, x, y, size, weight = 600, col = ink) => inPixels(ctx, rc, x, y, 0, (px) => {
    ctx.font = fontCss('Barlow Condensed', size * px, weight); ctx.fillStyle = col;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0);
  });
  label('0', ...at(-60, s.r + 1.7 * u), 0.9 * u, 600, '#c8382f');
  label('48', ...at(60, s.r + 1.8 * u), 0.9 * u);
  label('RESERVE', s.x, s.y + 2.1 * u, 0.62 * u, 500);
  ctx.restore();
}

/** Power reserve as a straight gauge: a slot with a scale; the bar is drawn in hands.js. */
function powerLinear(ctx, rc, d, g, s) {
  const u = g.u, ink = d.track.color || inkFor(d.dial.color);
  const x0 = s.x - s.len / 2, y0 = s.y - s.hgt / 2;
  const slot = (c) => c.roundRect(x0, y0, s.len, s.hgt, s.hgt / 2);
  ctx.save();
  ctx.beginPath(); slot(ctx); ctx.fillStyle = darken(d.dial.color, 0.55); ctx.fill();
  ctx.restore();
  innerShadow(ctx, rc, slot, { blur: 0.25, dx: 0.06, dy: 0.1, strength: 0.7 });
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  for (let k = 0; k <= 8; k++) {
    const x = x0 + s.hgt / 2 + ((s.len - s.hgt) * k) / 8, len = k % 2 ? 0.4 * u : 0.75 * u;
    ctx.lineWidth = k % 2 ? 0.07 * u : 0.13 * u;
    ctx.beginPath(); ctx.moveTo(x, y0 - 0.35 * u); ctx.lineTo(x, y0 - 0.35 * u - len); ctx.stroke();
  }
  const label = (txt, x, y, size, weight = 600) => inPixels(ctx, rc, x, y, 0, (px) => {
    ctx.font = fontCss('Barlow Condensed', size * px, weight);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0);
  });
  label('0', x0 - 0.9 * u, s.y, 0.85 * u);
  label('48', x0 + s.len + 1.2 * u, s.y, 0.85 * u);
  label('POWER RESERVE', s.x, s.y + s.hgt / 2 + 1.0 * u, 0.6 * u, 500);
  ctx.restore();
}

// ---------- windows: date, day, moon ----------
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** The date (or day) shown through a window. Also used, magnified, by the cyclops lens. */
export function drawWindowContent(ctx, rc, d, win, text, scale = 1) {
  const W = win.w * scale, H = win.h * scale;
  const white = d.comp.dateWheel !== 'black';
  const wheel = white ? '#f4f2ec' : '#17181a';
  ctx.save();
  roundRect(ctx, win.x - W / 2, win.y - H / 2, W, H, 0.22 * scale);
  ctx.fillStyle = wheel; ctx.fill();
  ctx.clip();
  inPixels(ctx, rc, win.x, win.y, 0, (px) => {
    ctx.font = fontCss(d.comp.dateFont || 'Archivo', H * 0.82 * px, 600);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = white ? '#141416' : '#f1f0ea';
    ctx.fillText(text, 0, H * 0.04 * px);
  });
  // the wheel sits below the dial: shadow along the top-left edges
  innerShadow(ctx, rc, (c) => c.roundRect(win.x - W / 2, win.y - H / 2, W, H, 0.22 * scale), { blur: 0.35 * scale, dx: 0.1 * scale, dy: 0.16 * scale, strength: 0.65 });
  ctx.restore();
}

function windowFrame(ctx, rc, d, win) {
  if (!d.comp.dateFrame) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.06;
    roundRect(ctx, win.x - win.w / 2, win.y - win.h / 2, win.w, win.h, 0.22); ctx.stroke();
    return;
  }
  const metal = d.slots.find((s) => s && s.finish === 'applied')?.metal || 'steel';
  const t = 0.32 * (win.h / 2.2);
  ctx.save();
  dropShadow(ctx, rc, 0.25, 0.55);
  ctx.beginPath();
  ctx.roundRect(win.x - win.w / 2 - t, win.y - win.h / 2 - t, win.w + 2 * t, win.h + 2 * t, 0.35);
  ctx.roundRect(win.x - win.w / 2, win.y - win.h / 2, win.w, win.h, 0.22);
  ctx.fillStyle = polishedLinear(ctx, metal, win.x - win.w / 2, win.y - win.h / 2, win.x + win.w / 2, win.y + win.h / 2, 2);
  ctx.fill('evenodd');
  ctx.restore();
}

/** A grey, cratered moon of radius r at (x, y), lit as it is tonight. */
function realMoon(ctx, x, y, r, phase, earthshine = 0.16) {
  const surface = (light) => {
    const gr = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, mix('#0d0f14', '#f1efe6', light)); gr.addColorStop(0.7, mix('#0d0f14', '#cfccc2', light)); gr.addColorStop(1, mix('#0d0f14', '#8f8c84', light));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    // the dark "seas" and a few craters, always in the same places
    const rand = rng(77);
    for (let i = 0; i < 7; i++) {
      const a = rand() * TAU, dd = rand() * r * 0.6, rr = r * (0.12 + rand() * 0.2);
      ctx.fillStyle = `rgba(60,60,70,${0.22 * light})`;
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * dd, y + Math.sin(a) * dd, rr, rr * (0.6 + rand() * 0.4), rand() * 3, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const a = rand() * TAU, dd = Math.sqrt(rand()) * r * 0.85, rr = r * (0.03 + rand() * 0.05);
      const cx = x + Math.cos(a) * dd, cy = y + Math.sin(a) * dd;
      ctx.fillStyle = `rgba(40,40,48,${0.25 * light})`; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.25 * light})`; ctx.beginPath(); ctx.arc(cx + rr * 0.25, cy + rr * 0.3, rr * 0.55, 0, TAU); ctx.fill();
    }
  };
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  surface(earthshine);
  // the lit part: bounded by the limb on one side and the terminator ellipse on the other
  const k = Math.cos(phase * TAU), waxing = phase < 0.5;
  ctx.translate(x, y);
  if (!waxing) ctx.scale(-1, 1);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  if (k >= 0) ctx.ellipse(0, 0, Math.max(0.001, k * r), r, 0, Math.PI / 2, -Math.PI / 2, true);
  else ctx.ellipse(0, 0, Math.max(0.001, -k * r), r, 0, Math.PI / 2, (3 * Math.PI) / 2, false);
  ctx.closePath();
  if (!waxing) ctx.scale(-1, 1);
  ctx.translate(-x, -y);
  ctx.clip();
  surface(1);
  ctx.restore();
}

function moonRealistic(ctx, rc, d, mw, phase) {
  const { x, y, r } = mw, u = r / 3.2;
  const metal = d.slots.find((s) => s && s.finish === 'applied')?.metal || 'steel';
  const trace = (c) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
  ctx.save();
  ctx.beginPath(); trace(ctx); ctx.clip();
  const sky = ctx.createRadialGradient(x, y - r * 0.3, 0, x, y, r * 1.1);
  sky.addColorStop(0, '#1c2233'); sky.addColorStop(1, '#07080d');
  ctx.fillStyle = sky; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const rand = rng(12);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 16; i++) { ctx.globalAlpha = 0.3 + rand() * 0.6; ctx.beginPath(); ctx.arc(x + (rand() * 2 - 1) * r, y + (rand() * 2 - 1) * r, 0.03 + rand() * 0.05, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  realMoon(ctx, x, y, r * 0.72, phase);
  ctx.restore();
  innerShadow(ctx, rc, trace, { blur: 0.4, dx: 0.1, dy: 0.16, strength: 0.75 });
  ctx.save();
  dropShadow(ctx, rc, 0.15, 0.45);
  ctx.lineWidth = 0.38 * u;
  ctx.strokeStyle = polishedLinear(ctx, metal, x - r, y - r, x + r, y + r, 2);
  ctx.beginPath(); ctx.arc(x, y, r + 0.12 * u, 0, TAU); ctx.stroke();
  ctx.restore();
}

/** Moon age on a subdial: 0 to 29½ days, with a pointer tipped by a little moon. */
function moonAge(ctx, rc, d, g, mw, phase) {
  const s = { x: mw.x, y: mw.y, r: mw.r * 0.92, kind: 'moon-age' };
  const col = subColour(d), u = g.u, ink = inkFor(col);
  const trace = (c) => { c.moveTo(s.x + s.r, s.y); c.arc(s.x, s.y, s.r, 0, TAU); };
  ctx.save();
  ctx.beginPath(); trace(ctx); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  drawCentredTex(ctx, rc, ringsTex(), s.r, 1.6, s.x, s.y);
  ctx.restore();
  innerShadow(ctx, rc, trace, { blur: 0.45, dx: 0.12, dy: 0.18, strength: 0.55 });
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  const days = 29.5;
  for (let k = 0; k < 30; k++) {
    const a = (k / days) * 360, major = k % 5 === 0;
    const [x0, y0] = polar(s.r - 0.15 * u, a), [x1, y1] = polar(s.r - 0.15 * u - (major ? 0.7 : 0.38) * u, a);
    ctx.lineWidth = (major ? 0.12 : 0.06) * u;
    ctx.beginPath(); ctx.moveTo(s.x + x0, s.y + y0); ctx.lineTo(s.x + x1, s.y + y1); ctx.stroke();
  }
  for (const n of [5, 10, 15, 20, 25]) {
    const [x, y] = polar(s.r - 1.6 * u, (n / days) * 360);
    inPixels(ctx, rc, s.x + x, s.y + y, 0, (px) => {
      ctx.font = fontCss('Barlow Condensed', 0.85 * u * px, 600);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), 0, 0);
    });
  }
  // the pointer: it moves once a day, so it lives on the dial layer
  const a = phase * 360, L = s.r * 0.66;
  const metal = d.hands.metal || 'steel';
  ctx.save();
  ctx.translate(s.x, s.y); ctx.rotate(a * DEG);
  dropShadow(ctx, rc, 0.25, 0.5);
  ctx.fillStyle = metalAt(metal, 0.6);
  ctx.beginPath(); ctx.moveTo(-0.11 * u, 0.6 * u); ctx.lineTo(-0.06 * u, -L); ctx.lineTo(0.06 * u, -L); ctx.lineTo(0.11 * u, 0.6 * u); ctx.closePath(); ctx.fill();
  ctx.restore();
  const [tx, ty] = polar(L, a);
  realMoon(ctx, s.x + tx, s.y + ty, 0.55 * u, 0.5, 1);
  ctx.fillStyle = metalAt(metal, 0.8);
  ctx.beginPath(); ctx.arc(s.x, s.y, 0.3 * u, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawMoon(ctx, rc, d, mw, phase) {
  const { x, y, r } = mw, base = y + r * 0.35;
  const aperture = (c) => {
    c.moveTo(x - r, base);
    c.arc(x, base, r, Math.PI, 0);
    c.closePath();
    // two "humps" (upper half-discs, wound the other way) hide the moon at new moon
    c.moveTo(x, base); c.arc(x - r / 2, base, r / 2, 0, Math.PI, true); c.closePath();
    c.moveTo(x + r, base); c.arc(x + r / 2, base, r / 2, 0, Math.PI, true); c.closePath();
  };
  ctx.save();
  ctx.beginPath(); aperture(ctx); ctx.clip();
  const sky = ctx.createRadialGradient(x, base - r * 0.5, 0, x, base, r * 1.2);
  sky.addColorStop(0, '#2b3f86'); sky.addColorStop(1, '#0c1537');
  ctx.fillStyle = sky; ctx.fillRect(x - r, base - r, r * 2, r);
  const rand = rng(31);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.4 + rand() * 0.6; ctx.beginPath(); ctx.arc(x + (rand() * 2 - 1) * r, base - rand() * r, 0.04 + rand() * 0.07, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const off of [0, 180]) {
    const a = -90 + phase * 180 + off;
    const [mx, my] = polar(r / 2, a);
    const g = ctx.createRadialGradient(x + mx - r * 0.12, base + my - r * 0.15, 0, x + mx, base + my, r * 0.45);
    g.addColorStop(0, '#fff3c4'); g.addColorStop(0.6, '#e2bf6a'); g.addColorStop(1, '#a9832f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x + mx, base + my, r * 0.42, 0, TAU); ctx.fill();
  }
  ctx.restore();
  innerShadow(ctx, rc, aperture, { blur: 0.4, dx: 0.1, dy: 0.16, strength: 0.7 });
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.05;
  ctx.beginPath(); aperture(ctx); ctx.stroke();
}

/**
 * A skeleton dial keeps only a chapter ring: how far in from the edge it has to
 * reach to carry every hour marker.
 */
export function chapterInset(ctx, rc, d, g) {
  let inset = g.trackW + 2.2 * g.u;
  for (const s of slotLayout(ctx, rc, d, g)) {
    if (!s.spec || s.spec.type === 'none') continue;
    const edge = g.dial.dist(s.a), outer = edge - g.trackW - 0.35 * g.u;
    const inner = 2 * Math.hypot(s.x, s.y) - outer;
    inset = Math.max(inset, edge - inner + 0.5 * g.u);
  }
  return Math.min(inset, g.dialR * 0.5);
}

/** The full dial surface layer. */
export function drawDialSurface(ctx, rc, d, g, env) {
  const D = d.dial, dial = g.dial, R = dial.max;
  drawRehaut(ctx, rc, d, g);
  ctx.save();
  ctx.beginPath(); dial.trace(ctx); ctx.clip();
  ctx.fillStyle = D.color; ctx.fillRect(-R, -R, R * 2, R * 2);
  (TEXTURE[D.texture] || TEXTURE.matte)(ctx, rc, D, R, g);
  const img = D.image && env.assets?.get(D.image);
  if (img) {
    const cover = Math.max((R * 2) / img.width, (R * 2) / img.height) * (D.imageScale || 1);
    ctx.save();
    ctx.globalAlpha = D.imageOpacity ?? 1;
    ctx.globalCompositeOperation = D.imageBlend || 'source-over';
    const w = img.width * cover, h = img.height * cover;
    ctx.drawImage(img, (D.imageX || 0) - w / 2, (D.imageY || 0) - h / 2, w, h);
    ctx.restore();
    if (D.imageLit) softLight(ctx, R, 0.9);
  }
  // skeleton: cut everything inside the chapter ring away (subdials and windows still float on top)
  const hole = d.movement?.open === 'skeleton' ? dial.inset(chapterInset(ctx, rc, d, g)) : null;
  if (hole) {
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    ctx.beginPath(); hole.trace(ctx); ctx.fill();
    ctx.restore();
  }
  for (const s of subdials(d, g)) drawSubdial(ctx, rc, d, g, s);
  const mw = moonWindow(d, g);
  if (mw?.style === 'realistic') moonRealistic(ctx, rc, d, mw, env.time.moon);
  else if (mw?.style === 'age') moonAge(ctx, rc, d, g, mw, env.time.moon);
  else if (mw) drawMoon(ctx, rc, d, mw, env.time.moon);
  drawTrack(ctx, rc, d, g);
  const ap = heartAperture(d, g);
  if (ap) {
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(ap.x, ap.y, ap.r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  innerShadow(ctx, rc, (c) => dial.trace(c), { blur: 1.1, dx: 0.3, dy: 0.45, strength: 0.5 });
  if (hole) {
    // the chapter ring's cut edge, and the shadow it throws on the movement
    innerShadow(ctx, rc, (c) => hole.trace(c), { blur: 0.9, dx: 0.35, dy: 0.5, strength: 0.7 });
    ctx.save();
    ctx.lineWidth = 0.09; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); hole.trace(ctx); ctx.stroke();
    ctx.translate(-0.05, -0.06); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.06;
    ctx.beginPath(); hole.trace(ctx); ctx.stroke();
    ctx.restore();
  }
  if (ap) {
    // a polished frame round the open heart
    const metal = d.hands.metal && d.hands.metal !== 'blued' ? d.hands.metal : d.case.material;
    const w = 0.42 * g.u;
    innerShadow(ctx, rc, (c) => c.arc(ap.x, ap.y, ap.r, 0, TAU), { blur: 0.8, dx: 0.3, dy: 0.45, strength: 0.7 });
    ctx.save();
    dropShadow(ctx, rc, 0.25, 0.4);
    const fg = conicFrom(ctx, LIGHT_DEG, ap.x, ap.y);
    for (const [o, t] of [[0, 0.98], [0.12, 0.7], [0.3, 0.25], [0.5, 0.55], [0.62, 0.9], [0.8, 0.35], [1, 0.98]]) fg.addColorStop(o, metalAt(metal, t));
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(ap.x, ap.y, ap.r + w, 0, TAU); ctx.arc(ap.x, ap.y, ap.r, 0, TAU, true); ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.arc(ap.x, ap.y, ap.r, 0, TAU); ctx.stroke();
  }

  const dw = dateWindow(d, g), dy = dayWindow(d, g);
  if (dw) { drawWindowContent(ctx, rc, d, dw, String(env.time.date)); windowFrame(ctx, rc, d, dw); }
  if (dy) { drawWindowContent(ctx, rc, d, dy, DAYS[env.time.day]); windowFrame(ctx, rc, d, dy); }
}
export const dayName = (i) => DAYS[i];
