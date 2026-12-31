// The case: lugs, the body, crown, crown guards and chronograph pushers.
// Lugs are drawn in world coordinates (no mirroring) so each one is lit
// correctly from the upper left.

import { DEG, TAU, LIGHT_DEG, polar, rotateVec, facing } from '../util.js';
import {
  metalAt, polishedConic, brushedConic, polishedLinear, brushedLinear, brushOverlay,
  drawCentredTex, ringsTex, dropShadow, noShadow, conicFrom,
} from '../materials.js';

const fillPts = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

/** Outline points of the four lugs (top-right first), in world coordinates. */
export function lugOutlines(g) {
  const { R, k, lw } = g;
  const out = [];
  if (g.lugs === 'standard' || g.lugs === 'short') {
    const T = (g.lugs === 'short' ? 0.1 : 0.115) * g.D;
    const tipY = g.l2l / 2, rootY = R * 0.5;
    const xi = lw / 2 + 0.15 * k, xoRoot = lw / 2 + T + 0.8 * k, xoTip = lw / 2 + T * 0.84;
    const rr = T * 0.38;
    for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
      const pts = [];
      pts.push([xi, rootY]);
      pts.push([xi, tipY - 0.35 * k]);
      pts.push([xi + 0.35 * k, tipY]);
      for (let i = 0; i <= 6; i++) { // rounded outer corner of the lug tip
        const a = (i / 6) * 90 * DEG;
        pts.push([xoTip - rr + Math.sin(a) * rr, tipY - rr + Math.cos(a) * rr]);
      }
      pts.push([xoRoot, rootY * 0.6]);
      out.push({ pts: pts.map(([x, y]) => [x * sx, y * sy]), sx, sy, T });
    }
  } else if (g.lugs === 'brancard') {
    const half = g.caseShape.w, T = 0.17 * g.D, ext = g.caseShape.dist(0) + 3.2 * k;
    for (const sx of [1, -1]) {
      const x0 = half - T, x1 = half;
      const pts = [[x0, -ext + 0.6 * k], [x0 + 0.4 * k, -ext], [x1 - 0.5 * k, -ext], [x1, -ext + 0.8 * k], [x1, ext - 0.8 * k], [x1 - 0.5 * k, ext], [x0 + 0.4 * k, ext], [x0, ext - 0.6 * k]];
      out.push({ pts: pts.map(([x, y]) => [x * sx, y]), sx, sy: 0, T, brancard: true });
    }
  }
  return out;
}

function drawLug(ctx, rc, lug, metal, finish) {
  const { pts, sx, sy } = lug;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  // top surface: brushed along its length, getting darker as the lug bends down to the wrist
  const nearY = sy < 0 ? y1 : y0, farY = sy < 0 ? y0 : y1;
  const lit = facing(-sx * 0.3, sy * 0.6);
  ctx.fillStyle = finish === 'polished'
    ? polishedLinear(ctx, metal, x0, nearY, x1, farY, 2)
    : brushedLinear(ctx, metal, sx > 0 ? x0 : x1, nearY, sx > 0 ? x1 : x0, farY, 0.5 + lit * 0.35, 0.2 + lit * 0.25);
  fillPts(ctx, pts); ctx.fill();
  if (finish !== 'polished') { fillPts(ctx, pts); brushOverlay(ctx, rc, 90, 0.9); }
  // polished chamfer along the outer edge
  const outerX = sx > 0 ? x1 : x0, bev = Math.max(0.55, lug.T * 0.2);
  const edgeLit = facing(sx, 0);
  ctx.save();
  fillPts(ctx, pts); ctx.clip();
  const gr = ctx.createLinearGradient(outerX, 0, outerX - sx * bev * 2, 0);
  gr.addColorStop(0, metalAt(metal, 0.15 + edgeLit * 0.6));
  gr.addColorStop(0.4, metalAt(metal, 0.45 + edgeLit * 0.55));
  gr.addColorStop(0.5, 'rgba(0,0,0,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(Math.min(outerX, outerX - sx * bev * 2), y0, bev * 2, y1 - y0);
  // the very tip curves away: darken it
  if (!lug.brancard) {
    const tip = ctx.createLinearGradient(0, farY, 0, farY - sy * 2.2);
    tip.addColorStop(0, 'rgba(0,0,0,0.45)'); tip.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tip; ctx.fillRect(x0, Math.min(farY, farY - sy * 2.2), x1 - x0, 2.2);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.07;
  fillPts(ctx, pts); ctx.stroke();
}

/** Integrated "shoulders" that carry the case into the bracelet. */
function shoulders(g) {
  if (!g.integrated) return [];
  const k = g.k, w0 = g.braceletW / 2 + 1.0 * k, w1 = g.braceletW / 2 + 0.15 * k;
  // where the case edge reaches the shoulder's width: the shoulder grows out of the case there
  let yJ = g.caseShape.dist(0);
  for (let a = 0; a <= 90; a += 0.5) {
    const r = g.caseShape.dist(a), x = r * Math.sin(a * Math.PI / 180);
    if (x >= w0) { yJ = r * Math.cos(a * Math.PI / 180); break; }
  }
  const y1 = g.attachY + 0.6 * k, yIn = yJ - 2.5 * k;
  // sides curve in from the case towards the bracelet (sampled quadratic curve)
  const side = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, cx = w1, cy = yJ + (y1 - yJ) * 0.25;
    const x = (1 - t) ** 2 * w0 + 2 * (1 - t) * t * cx + t * t * w1;
    const y = (1 - t) ** 2 * yJ + 2 * (1 - t) * t * cy + t * t * y1;
    side.push([x, y]);
  }
  const outline = [[-w0, yIn], [w0, yIn], ...side, ...side.slice().reverse().map(([x, y]) => [-x, y])];
  return [-1, 1].map((sy) => outline.map(([x, y]) => [x, y * sy]));
}
function ears(g) {
  if (!g.ears) return [];
  const R = g.R;
  return [1, -1].map((sx) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const a = (-50 + (i / 16) * 100) * DEG; pts.push([sx * (R * 0.9 + Math.cos(a) * R * 0.17), Math.sin(a) * R * 0.26]); }
    return pts;
  });
}

function drawCrown(ctx, rc, d, g, metal) {
  const a = g.crownAngle, k = g.k;
  const e = g.caseShape.dist(a);
  const [cx, cy] = polar(e - 0.2 * k, a);
  const style = d.case.crown;
  const W = (style === 'onion' ? 5.6 : 6.2) * k, Hc = (style === 'onion' ? 3.4 : 2.7) * k;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a * DEG);
  // tube
  ctx.fillStyle = brushedLinear(ctx, metal, -1.3 * k, 0, 1.3 * k, 0, 0.75, 0.3);
  ctx.fillRect(-1.3 * k, -1.2 * k, 2.6 * k, 1.6 * k);
  const y0 = -1.1 * k;
  // body shading: a cylinder lying along the radius, so light falls across its width
  const tL = facing(...rotateVec([-1, 0], a)), tR = facing(...rotateVec([1, 0], a));
  const gr = ctx.createLinearGradient(-W / 2, 0, W / 2, 0);
  gr.addColorStop(0, metalAt(metal, 0.1 + tL * 0.5));
  gr.addColorStop(0.3, metalAt(metal, 0.55 + tL * 0.45));
  gr.addColorStop(0.55, metalAt(metal, 0.5));
  gr.addColorStop(0.8, metalAt(metal, 0.25 + tR * 0.5));
  gr.addColorStop(1, metalAt(metal, 0.08 + tR * 0.3));
  ctx.save();
  dropShadow(ctx, rc, 0.5, 0.55);
  ctx.fillStyle = gr;
  ctx.beginPath();
  if (style === 'onion') {
    ctx.moveTo(-W * 0.32, y0);
    ctx.bezierCurveTo(-W * 0.62, y0 - Hc * 0.15, -W * 0.58, y0 - Hc * 0.95, -W * 0.2, y0 - Hc);
    ctx.lineTo(W * 0.2, y0 - Hc);
    ctx.bezierCurveTo(W * 0.58, y0 - Hc * 0.95, W * 0.62, y0 - Hc * 0.15, W * 0.32, y0);
    ctx.closePath();
  } else ctx.roundRect(-W / 2, y0 - Hc, W, Hc, 0.45 * k);
  ctx.fill();
  ctx.restore();
  // grip: knurled ridges or onion rings
  ctx.save();
  ctx.clip();
  if (style === 'onion') {
    for (let i = 1; i < 5; i++) {
      const yy = y0 - (Hc * i) / 5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-W, yy - 0.1 * k, W * 2, 0.14 * k);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-W, yy + 0.05 * k, W * 2, 0.08 * k);
    }
  } else {
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const x = -W / 2 + (W * i) / n;
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x, y0 - Hc + 0.2 * k, 0.1 * k, Hc - 0.5 * k);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 0.12 * k, y0 - Hc + 0.2 * k, 0.07 * k, Hc - 0.5 * k);
    }
    // polished end face
    ctx.fillStyle = metalAt(metal, 0.3 + tL * 0.2);
    ctx.fillRect(-W / 2, y0 - Hc, W, 0.35 * k);
  }
  ctx.restore();
  if (style === 'cabochon') {
    const gr2 = ctx.createRadialGradient(-0.4 * k, y0 - Hc - 0.5 * k, 0.1 * k, 0, y0 - Hc - 0.2 * k, 1.9 * k);
    gr2.addColorStop(0, '#9fb8ff'); gr2.addColorStop(0.35, '#2346b8'); gr2.addColorStop(1, '#0a1640');
    ctx.fillStyle = gr2;
    ctx.beginPath(); ctx.ellipse(0, y0 - Hc - 0.15 * k, 1.9 * k, 1.1 * k, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.06;
  ctx.beginPath(); if (style !== 'onion') ctx.roundRect(-W / 2, y0 - Hc, W, Hc, 0.45 * k); ctx.stroke();
  ctx.restore();
}

function drawGuards(ctx, rc, d, g, metal) {
  const a = g.crownAngle, k = g.k, e = g.caseShape.dist(a);
  ctx.save();
  const [cx, cy] = polar(e - 1.4 * k, a);
  ctx.translate(cx, cy); ctx.rotate(a * DEG);
  for (const side of [-1, 1]) {
    const x0 = side * 3.3 * k, x1 = side * 5.4 * k;
    const pts = [[x0, 0.6 * k], [x0, -2.6 * k], [x0 + side * 0.5 * k, -3.1 * k], [x1, -1.2 * k], [x1 + side * 0.5 * k, 1.2 * k]];
    const t = facing(...rotateVec([side, -0.6], a));
    ctx.fillStyle = metalAt(metal, 0.25 + t * 0.6);
    fillPts(ctx, pts); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.06; ctx.stroke();
  }
  ctx.restore();
}

function drawPusher(ctx, rc, g, metal, angle, pressed) {
  const k = g.k, e = g.caseShape.dist(angle);
  const [cx, cy] = polar(e - 0.3 * k, angle);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle * DEG);
  const push = pressed ? 0.45 * k : 0;
  ctx.fillStyle = brushedLinear(ctx, metal, -0.9 * k, 0, 0.9 * k, 0, 0.8, 0.3);
  ctx.fillRect(-0.9 * k, -2.0 * k + push, 1.8 * k, 2.4 * k);
  const tL = facing(...rotateVec([-1, 0], angle)), tR = facing(...rotateVec([1, 0], angle));
  const gr = ctx.createLinearGradient(-1.8 * k, 0, 1.8 * k, 0);
  gr.addColorStop(0, metalAt(metal, 0.2 + tL * 0.6)); gr.addColorStop(0.35, metalAt(metal, 0.6 + tL * 0.4));
  gr.addColorStop(0.7, metalAt(metal, 0.35)); gr.addColorStop(1, metalAt(metal, 0.1 + tR * 0.4));
  ctx.save(); dropShadow(ctx, rc, 0.45, 0.5);
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.roundRect(-1.8 * k, -3.6 * k + push, 3.6 * k, 1.8 * k, 0.5 * k); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.06; ctx.stroke();
  ctx.restore();
}

/** Positions of the chronograph pushers, for clicking. */
export function pusherHitAreas(g) {
  return g.pushers.map((p) => {
    const [x, y] = polar(g.caseShape.dist(p.angle) + 2.4 * g.k, p.angle);
    return { ...p, x, y, r: 2.4 * g.k };
  });
}

/** Silhouette of the whole case (for the drop shadow on the strap and background). */
export function traceCaseSilhouette(ctx, g) {
  g.caseShape.trace(ctx);
  for (const l of lugOutlines(g)) { l.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
  for (const s of shoulders(g)) { s.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
}

export function drawCase(ctx, rc, d, g, env) {
  const metal = d.case.material, finish = d.case.finish;

  // shadow the case throws onto the strap / bracelet
  ctx.save();
  ctx.beginPath(); traceCaseSilhouette(ctx, g);
  dropShadow(ctx, rc, 1.6, 0.55, 1.4);
  ctx.fillStyle = metalAt(metal, 0.4);
  ctx.fill('nonzero');
  ctx.restore();

  for (const p of g.pushers) drawPusher(ctx, rc, g, metal, p.angle, env.pressed === p.role);
  drawCrown(ctx, rc, d, g, metal);
  if (d.case.crownGuards && g.lugs !== 'brancard') drawGuards(ctx, rc, d, g, metal);

  for (const s of shoulders(g)) {
    const ys = s.map((p) => p[1]);
    ctx.fillStyle = brushedLinear(ctx, metal, 0, Math.min(...ys), 0, Math.max(...ys), 0.7, 0.35);
    fillPts(ctx, s); ctx.fill();
    fillPts(ctx, s); brushOverlay(ctx, rc, 90, 0.8);
    ctx.save(); fillPts(ctx, s); ctx.clip();
    ctx.strokeStyle = metalAt(metal, 0.95); ctx.lineWidth = 0.5; fillPts(ctx, s); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.07; fillPts(ctx, s); ctx.stroke();
  }
  for (const lug of lugOutlines(g)) if (!lug.brancard) drawLug(ctx, rc, lug, metal, finish);
  for (const ear of ears(g)) {
    ctx.fillStyle = polishedLinear(ctx, metal, ear[0][0], -g.R * 0.3, ear[8][0], g.R * 0.3, 2);
    fillPts(ctx, ear); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.07; ctx.stroke();
  }

  // case body
  const body = g.caseShape;
  ctx.save();
  ctx.beginPath(); body.trace(ctx);
  ctx.fillStyle = finish === 'polished' ? polishedConic(ctx, metal) : brushedConic(ctx, metal);
  ctx.fill();
  ctx.clip();
  if (finish !== 'polished') {
    if (body.kind === 'circle') drawCentredTex(ctx, rc, ringsTex(), body.max, 0.9);
    else { ctx.beginPath(); body.trace(ctx); brushOverlay(ctx, rc, 0, 0.8); }
  }
  // polished chamfer round the edge (lit from the upper left)
  const chamfer = (finish === 'brushed' ? 0.45 : 0.85) * g.k;
  ctx.beginPath(); body.trace(ctx);
  ctx.lineWidth = chamfer * 2;
  ctx.strokeStyle = polishedConic(ctx, metal, 0, 0, 8);
  ctx.stroke();
  ctx.lineWidth = 0.12;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); body.inset(chamfer).trace(ctx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.08;
  ctx.beginPath(); body.trace(ctx); ctx.stroke();

  for (const lug of lugOutlines(g)) if (lug.brancard) drawLug(ctx, rc, lug, metal, 'polished');
}
