// Bezels: thin, polished, fluted, or a rotating ring with a printed insert
// (dive, countdown, GMT, 12-hour, tachymeter). The insert follows any bezel
// outline, so it also works on octagonal or square cases.

import { DEG, TAU, LIGHT_DEG, polar, rotateVec, facing, lighten, darken, lum, rng } from '../util.js';
import { metalAt, polishedConic, brushedConic, conicFrom, drawCentredTex, ringsTex, grainTex, texPattern, dropShadow, lumeOf } from '../materials.js';
import { hasInsert } from '../geometry.js';
import { fontCss, inPixels } from './textutil.js';

function ring(ctx, outer, inner) { ctx.beginPath(); outer.trace(ctx); inner.trace(ctx); }

/** Raised metal ring with a rounded profile (a highlight band runs round it). */
function metalRing(ctx, rc, outer, inner, metal, polished = true) {
  ring(ctx, outer, inner);
  ctx.fillStyle = polished ? polishedConic(ctx, metal) : brushedConic(ctx, metal);
  ctx.fill('evenodd');
  ctx.save();
  ring(ctx, outer, inner); ctx.clip('evenodd');
  const ro = outer.max, ri = inner.min;
  const gr = ctx.createRadialGradient(0, 0, ri, 0, 0, ro);
  gr.addColorStop(0, 'rgba(0,0,0,0.35)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.12)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.0)');
  gr.addColorStop(0.9, 'rgba(0,0,0,0.18)');
  gr.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = gr; ctx.fillRect(-ro, -ro, ro * 2, ro * 2);
  if (!polished) drawCentredTex(ctx, rc, ringsTex(), ro, 1);
  ctx.restore();
}

function fluted(ctx, rc, outer, inner, metal) {
  metalRing(ctx, rc, outer, inner, metal, true);
  const n = 64;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 360, a1 = ((i + 0.5) / n) * 360, a2 = ((i + 1) / n) * 360;
    for (const [aa, ab, side] of [[a0, a1, -1], [a1, a2, 1]]) {
      const mid = (aa + ab) / 2;
      const t = facing(...rotateVec([side, -0.25], mid));
      ctx.fillStyle = metalAt(metal, 0.06 + t * 0.94);
      ctx.beginPath();
      const p = (r, a) => polar(r, a);
      const ro0 = outer.dist(aa), ro1 = outer.dist(ab), ri0 = inner.dist(aa) + 0.15, ri1 = inner.dist(ab) + 0.15;
      ctx.moveTo(...p(ri0, aa)); ctx.lineTo(...p(ro0 - 0.1, aa)); ctx.lineTo(...p(ro1 - 0.1, ab)); ctx.lineTo(...p(ri1, ab));
      ctx.closePath(); ctx.fill();
    }
  }
}

/** Grip on the outer rim of a rotating bezel. */
function rimGrip(ctx, rc, outer, inner, metal, style) {
  if (style === 'coin') {
    const n = 150;
    ctx.lineWidth = 0.12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360, ro = outer.dist(a), ri = ro - (ro - inner.dist(a)) * 0.55;
      const [x0, y0] = polar(ri, a), [x1, y1] = polar(ro, a);
      ctx.strokeStyle = i % 2 ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  } else if (style === 'notched') {
    const n = 60;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 360, ro = outer.dist(a);
      const [x, y] = polar(ro + 0.05, a);
      const t = facing(...polar(1, a + 180));
      ctx.fillStyle = metalAt(metal, 0.05 + t * 0.4);
      ctx.beginPath(); ctx.arc(x, y, (TAU * ro) / n * 0.28, 0, TAU); ctx.fill();
    }
  }
}

/** Text standing on the bezel, its top facing outwards (so it turns with the ring). */
function bezelText(ctx, rc, txt, r, a, size, color, font, weight = 600) {
  const [x, y] = polar(r, a);
  inPixels(ctx, rc, x, y, a, (px) => {
    ctx.font = fontCss(font, size * px, weight);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(txt, 0, size * 0.06 * px);
  });
}

function insertMarks(ctx, rc, d, g, outerI, innerI, lumePass) {
  const B = d.bezel, ink = B.numerals, font = B.font || 'Barlow Condensed';
  const lume = lumeOf(d);
  const mid = (a) => (outerI.dist(a) + innerI.dist(a)) / 2;
  const width = (a) => outerI.dist(a) - innerI.dist(a);
  const W = width(0);
  const tick = (a, frac, w) => {
    const m = mid(a), half = (width(a) * frac) / 2;
    const [x0, y0] = polar(m - half, a), [x1, y1] = polar(m + half, a);
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  const pip = (a) => {
    const m = mid(a), [x, y] = polar(m, a);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a * DEG);
    const s = W * 0.5;
    if (lumePass) {
      ctx.fillStyle = lume.glow; ctx.shadowColor = lume.glow; ctx.shadowBlur = 0.9 * rc.s;
    }
    if (B.pip === 'none') {
      if (!lumePass) { ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(-s, -s * 0.8); ctx.lineTo(s, -s * 0.8); ctx.lineTo(0, s * 0.9); ctx.closePath(); ctx.fill(); }
    } else if (B.pip === 'triangle') {
      if (!lumePass) { ctx.fillStyle = metalAt(d.case.material, 0.75); ctx.beginPath(); ctx.moveTo(-s * 1.1, -s); ctx.lineTo(s * 1.1, -s); ctx.lineTo(0, s * 1.05); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = lumePass ? lume.glow : lume.day;
      ctx.beginPath(); ctx.moveTo(-s * 0.75, -s * 0.72); ctx.lineTo(s * 0.75, -s * 0.72); ctx.lineTo(0, s * 0.6); ctx.closePath(); ctx.fill();
    } else if (B.pip === 'bar') {
      if (!lumePass) { ctx.fillStyle = metalAt(d.case.material, 0.75); ctx.fillRect(-s * 0.45, -s * 1.05, s * 0.9, s * 2.1); }
      ctx.fillStyle = lumePass ? lume.glow : lume.day; ctx.fillRect(-s * 0.28, -s * 0.85, s * 0.56, s * 1.7);
    } else {
      if (!lumePass) {
        ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(-s * 1.15, -s * 0.85); ctx.lineTo(s * 1.15, -s * 0.85); ctx.lineTo(0, s * 1.05); ctx.closePath(); ctx.fill();
        ctx.fillStyle = metalAt(d.case.material, 0.85); ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = lumePass ? lume.glow : lume.day; ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.38, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };
  if (lumePass) { pip(0); return; }

  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  const num = (n, a, size = W * 0.9) => bezelText(ctx, rc, String(n), mid(a), a, size, ink, font);
  switch (B.type) {
    case 'dive':
    case 'countdown': {
      for (let m = 1; m < 60; m++) {
        const a = m * 6;
        if (m % 10 === 0) num(B.type === 'countdown' ? 60 - m : m, a);
        else if (m % 5 === 0) tick(a, 0.58, W * 0.17);
        else if (B.type === 'dive' ? m < 15 : m > 45) tick(a, 0.32, W * 0.065);
      }
      break;
    }
    case 'gmt': {
      for (let h = 1; h < 24; h++) {
        const a = h * 15;
        if (h % 2 === 0) num(h, a, W * 0.78);
        else { const [x, y] = polar(mid(a), a); ctx.beginPath(); ctx.arc(x, y, W * 0.1, 0, TAU); ctx.fill(); }
      }
      break;
    }
    case 'twelve': {
      for (let h = 1; h < 12; h++) num(h, h * 30, W * 0.82);
      for (let m = 0; m < 60; m++) if (m % 5) tick(m * 6, 0.22, W * 0.045);
      break;
    }
    case 'minimal': {
      for (let m = 1; m < 60; m++) tick(m * 6, m % 5 ? 0.3 : 0.6, m % 5 ? W * 0.06 : W * 0.17);
      break;
    }
    case 'tachymeter': {
      const vals = [500, 400, 300, 250, 200, 180, 160, 140, 120, 110, 100, 90, 80, 75, 70, 65, 60];
      for (const v of vals) {
        const a = 21600 / v;
        if (v !== 60) num(v, a, W * 0.5);
        const m = mid(a) + width(a) * 0.36, [x, y] = polar(m, a);
        ctx.beginPath(); ctx.arc(x, y, W * 0.05, 0, TAU); ctx.fill();
      }
      for (let v = 500; v > 60; v -= v > 200 ? 25 : v > 100 ? 10 : 5) {
        const a = 21600 / v, m = mid(a) + width(a) * 0.38;
        const [x0, y0] = polar(m - W * 0.07, a), [x1, y1] = polar(m + W * 0.05, a);
        ctx.lineWidth = W * 0.035; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      // label on an arc between 12 and the first number
      const label = 'TACHYMETER';
      let a = 9;
      for (const ch of label) { bezelText(ctx, rc, ch, mid(a), a, W * 0.3, ink, font, 600); a += 3.1; }
      break;
    }
  }
  if (B.type !== 'tachymeter') pip(0);
}

/** Draw the bezel. Rotation is applied by the caller (scene) for round bezels. */
export function drawBezel(ctx, rc, d, g, env) {
  const B = d.bezel, metal = d.case.material;
  const outer = g.bezelOuter, inner = g.bezelInner;
  if (rc.lumePass) {
    if (hasInsert(B.type) && B.pip !== 'none') {
      const rim = 0.6 * g.k, lip = 0.2 * g.k;
      insertMarks(ctx, rc, d, g, outer.inset(rim), inner.inset(-lip), true);
    }
    return;
  }
  // the bezel sits proud of the case: soft shadow on the case
  ctx.save();
  ctx.beginPath(); outer.trace(ctx);
  dropShadow(ctx, rc, 0.35, 0.5);
  ctx.fillStyle = metalAt(metal, 0.4); ctx.fill();
  ctx.restore();

  if (B.type === 'none' || B.type === 'polished') metalRing(ctx, rc, outer, inner, metal, d.case.finish !== 'brushed' || B.type === 'polished');
  else if (B.type === 'fluted') fluted(ctx, rc, outer, inner, metal);
  else {
    const rim = 0.6 * g.k, lip = 0.2 * g.k;
    const outerI = outer.inset(rim), innerI = inner.inset(-lip);
    metalRing(ctx, rc, outer, inner, metal, d.case.finish === 'polished');
    // a fixed bezel (tachymeter) has nothing to grip
    if (bezelRotates(d, g)) rimGrip(ctx, rc, outer, outerI, metal, B.rim);
    // the insert
    ctx.save();
    ring(ctx, outerI, innerI); ctx.clip('evenodd');
    const R = outerI.max;
    ctx.fillStyle = B.insert; ctx.fillRect(-R, -R, R * 2, R * 2);
    if (B.type === 'gmt' && B.insert2) {
      // top half (18 → 6 via 24) one colour, bottom half the other
      ctx.fillStyle = B.insert2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 1.5, 0, Math.PI); ctx.closePath(); ctx.fill();
    }
    if (B.accent) {
      ctx.fillStyle = B.accent;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 1.5, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
    }
    if (B.material === 'ceramic') {
      // glossy: sharp highlights from the studio lights
      const gl = conicFrom(ctx, LIGHT_DEG);
      [[0, 'rgba(255,255,255,0.32)'], [0.06, 'rgba(255,255,255,0.06)'], [0.2, 'rgba(0,0,0,0.25)'], [0.45, 'rgba(255,255,255,0.1)'],
        [0.5, 'rgba(255,255,255,0.22)'], [0.55, 'rgba(255,255,255,0.06)'], [0.8, 'rgba(0,0,0,0.25)'], [0.94, 'rgba(255,255,255,0.06)'], [1, 'rgba(255,255,255,0.32)']]
        .forEach(([o, c]) => gl.addColorStop(o, c));
      ctx.fillStyle = gl; ctx.fillRect(-R, -R, R * 2, R * 2);
    } else {
      ctx.fillStyle = texPattern(ctx, rc, grainTex()); ctx.fillRect(-R, -R, R * 2, R * 2);
      const gl = conicFrom(ctx, LIGHT_DEG);
      [[0, 'rgba(255,255,255,0.14)'], [0.25, 'rgba(0,0,0,0.12)'], [0.5, 'rgba(255,255,255,0.06)'], [0.75, 'rgba(0,0,0,0.12)'], [1, 'rgba(255,255,255,0.14)']]
        .forEach(([o, c]) => gl.addColorStop(o, c));
      ctx.fillStyle = gl; ctx.fillRect(-R, -R, R * 2, R * 2);
    }
    insertMarks(ctx, rc, d, g, outerI, innerI, false);
    // the insert sits a little lower than the rim
    const sh = ctx.createRadialGradient(0, 0, innerI.min, 0, 0, outerI.max);
    sh.addColorStop(0, 'rgba(0,0,0,0.25)'); sh.addColorStop(0.2, 'rgba(0,0,0,0)'); sh.addColorStop(0.85, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = sh; ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
  }
  // screws (octagon style or any bezel that asks for them)
  if (B.screws > 0) {
    const corners = outer.corners || Array.from({ length: B.screws }, (_, i) => (i * 360) / B.screws + 180 / B.screws);
    const r = rng(4);
    for (const a of corners.slice(0, B.screws)) {
      const m = (outer.dist(a) + inner.dist(a)) / 2, [x, y] = polar(m * 0.99, a), s = 0.68 * g.k;
      ctx.save(); ctx.translate(x, y);
      ctx.save(); dropShadow(ctx, rc, 0.06, 0.5);
      const gr = ctx.createRadialGradient(-s * 0.4, -s * 0.5, s * 0.1, 0, 0, s);
      gr.addColorStop(0, metalAt('steel', 1)); gr.addColorStop(0.6, metalAt('steel', 0.55)); gr.addColorStop(1, metalAt('steel', 0.2));
      ctx.fillStyle = gr;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const aa = (k * 60 + 30 + r() * 0) * DEG; k ? ctx.lineTo(Math.cos(aa) * s, Math.sin(aa) * s) : ctx.moveTo(Math.cos(aa) * s, Math.sin(aa) * s); }
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.rotate((a + 90) * DEG);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(-s * 0.7, -s * 0.11, s * 1.4, s * 0.22);
      ctx.restore();
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.06;
  ctx.beginPath(); outer.trace(ctx); ctx.stroke();
}

/** Can this bezel turn? Round ones with an insert, except the tachymeter, which is a fixed scale. */
export function bezelRotates(d, g) { return g.round && hasInsert(d.bezel.type) && d.bezel.type !== 'tachymeter'; }
