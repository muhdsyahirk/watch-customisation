// Things you place freely on the dial: text, logos (typed or uploaded images)
// and off-grid markers. Text can be printed, or applied metal like a real logo.

import { DEG, TAU, rotateVec, lum } from '../util.js';
import { metalAt, dropShadow, lumeOf } from '../materials.js';
import { fontCss, inPixels, arcLayout, measureMm } from './textutil.js';
import { drawMarker, markerExtent } from './markers.js';

// tinted copies of uploaded images (printed / applied finishes), cached
const tintCache = new Map();
function tinted(img, key, paint) {
  const k = `${key}|${paint}`;
  let c = tintCache.get(k);
  if (c) return c;
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-in';
  if (paint.startsWith('metal:')) {
    const metal = paint.slice(6);
    const gr = g.createLinearGradient(0, 0, c.width, c.height);
    gr.addColorStop(0, metalAt(metal, 1)); gr.addColorStop(0.45, metalAt(metal, 0.62));
    gr.addColorStop(0.55, metalAt(metal, 0.3)); gr.addColorStop(1, metalAt(metal, 0.75));
    g.fillStyle = gr;
  } else g.fillStyle = paint;
  g.fillRect(0, 0, c.width, c.height);
  if (tintCache.size > 60) tintCache.clear();
  tintCache.set(k, c);
  return c;
}

/** Width and height (mm) of an item, unrotated, for selection boxes and hit tests. */
export function itemBox(ctx, rc, it, env, g) {
  if (it.kind === 'text') {
    const w = measureMm(ctx, rc, it.text || ' ', it.font, it.size, it.weight, it.italic, it.spacing);
    const sag = it.arc ? Math.abs(it.arc) - Math.sqrt(Math.max(0, it.arc * it.arc - (w / 2) ** 2)) : 0;
    return { w: Math.max(w, it.size * 0.5), h: it.size * 0.95 + sag, cy: it.arc > 0 ? sag / 2 : it.arc < 0 ? -sag / 2 : 0 };
  }
  if (it.kind === 'image') {
    const img = env.assets?.get(it.asset);
    const ratio = img ? img.height / img.width : 1;
    return { w: it.width, h: it.width * ratio, cy: 0 };
  }
  if (it.kind === 'marker') {
    const e = markerExtent(ctx, rc, it, g.u, it.rot || 0);
    return { w: e.r * 2, h: e.r * 2, cy: 0 };
  }
  return { w: 2, h: 2, cy: 0 };
}

/** Is point (x, y) on this item? */
export function hitItem(ctx, rc, it, env, g, x, y, pad = 0.4) {
  const box = itemBox(ctx, rc, it, env, g);
  const [lx, ly] = rotateVec([x - it.x, y - it.y], -(it.rot || 0));
  return Math.abs(lx) <= box.w / 2 + pad && Math.abs(ly - box.cy) <= box.h / 2 + pad;
}

function drawText(ctx, rc, it, d) {
  const applied = it.finish === 'applied';
  const lume = lumeOf(d);
  if (rc.lumePass && !it.lume) return;
  inPixels(ctx, rc, it.x, it.y, it.rot || 0, (px) => {
    const size = it.size * px;
    ctx.font = fontCss(it.font, size, it.weight, it.italic);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const spacing = (it.spacing || 0) * size;
    const paint = (fn) => {
      if (rc.lumePass) {
        ctx.fillStyle = lume.glow; ctx.shadowColor = lume.glow; ctx.shadowBlur = 0.9 * px; fn('fill'); return;
      }
      if (applied) {
        ctx.save(); dropShadow(ctx, rc, 0.28, 0.6);
        ctx.fillStyle = metalAt(it.metal, 0.4); fn('fill');
        ctx.restore();
        const [lx, ly] = rotateVec([-0.55, -0.83], -(it.rot || 0));
        const gr = ctx.createLinearGradient(lx * size * 0.5, ly * size * 0.5, -lx * size * 0.5, -ly * size * 0.5);
        // polished letters mirror their surroundings: on a pale dial they read dark
        const pale = lum(d.dial.color) > 0.55;
        const stops = pale ? [[0, 0.7], [0.4, 0.28], [0.6, 0.06], [1, 0.38]] : [[0, 1], [0.45, 0.68], [0.55, 0.32], [1, 0.72]];
        for (const [o, t] of stops) gr.addColorStop(o, metalAt(it.metal, t));
        ctx.fillStyle = gr; fn('fill');
        ctx.lineWidth = Math.max(0.5, 0.035 * px); ctx.strokeStyle = pale ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.4)'; fn('stroke');
      } else {
        ctx.fillStyle = it.lume ? lume.day : it.color; fn('fill');
      }
    };
    if (!it.arc) {
      ctx.letterSpacing = `${spacing}px`;
      // letter-spacing adds space after the last letter too; shift back by half of it
      paint((m) => (m === 'fill' ? ctx.fillText(it.text, spacing / 2, 0) : ctx.strokeText(it.text, spacing / 2, 0)));
      ctx.letterSpacing = '0px';
    } else {
      const lay = arcLayout(ctx, it.text, size, spacing, it.arc * px);
      paint((m) => {
        for (const c of lay.chars) {
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
          m === 'fill' ? ctx.fillText(c.ch, 0, 0) : ctx.strokeText(c.ch, 0, 0);
          ctx.restore();
        }
      });
    }
  });
}

function drawImage(ctx, rc, it, env) {
  const img = env.assets?.get(it.asset);
  if (!img || rc.lumePass) return;
  const w = it.width, h = it.width * (img.height / img.width);
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate((it.rot || 0) * DEG);
  ctx.globalAlpha = it.opacity ?? 1;
  if (it.finish === 'printed') {
    ctx.drawImage(tinted(img, it.asset, it.color), -w / 2, -h / 2, w, h);
  } else if (it.finish === 'applied') {
    ctx.save(); dropShadow(ctx, rc, 0.28, 0.6);
    ctx.drawImage(tinted(img, it.asset, metalAt(it.metal, 0.4)), -w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.drawImage(tinted(img, it.asset, `metal:${it.metal}`), -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

export function drawItems(ctx, rc, d, g, env) {
  for (const it of d.items) {
    if (env.hideItem === it.id) continue;
    if (it.kind === 'text') drawText(ctx, rc, it, d);
    else if (it.kind === 'image') drawImage(ctx, rc, it, env);
    else if (it.kind === 'marker') drawMarker(ctx, rc, it, it.x, it.y, it.rot || 0, g.u, env, it.value ?? 0);
  }
}
