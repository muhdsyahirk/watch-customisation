// Puts the watch together, bottom to top:
//   background → strap/bracelet + case → bezel → dial surface → markers & text → hands → crystal
// Slow layers are cached in off-screen canvases and only redrawn when the part
// they show changes, so the hands can sweep smoothly at 60 fps.

import { DEG } from '../util.js';
import { buildGeometry, subdials } from '../geometry.js';
import { drawBracelet, traceBraceletSilhouette } from './bracelet.js';
import { drawCase, traceCaseSilhouette } from './case.js';
import { drawBezel, bezelRotates } from './bezel.js';
import { drawDialSurface } from './dial.js';
import { drawSlots } from './markers.js';
import { drawItems } from './items.js';
import { drawMainHands, drawSubHands } from './hands.js';
import { drawCrystal } from './crystal.js';

// ---------- background ----------
// A seamless photo sweep: pale grey by default, near-black for 'dark'.
const SWEEPS = {
  light: ['#f1f0ec', '#e1dfd9', '#c7c4bc'],
  dark: ['#2c2c30', '#1a1a1d', '#09090a'],
};
export function drawBackground(ctx, w, h, cx, cy, tone = 'light') {
  const [c0, c1, c2] = SWEEPS[tone] || SWEEPS.light;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const R = Math.max(w, h) * 0.8;
  const gr = ctx.createRadialGradient(cx - w * 0.05, cy - h * 0.12, 0, cx, cy, R);
  gr.addColorStop(0, c0);
  gr.addColorStop(0.45, c1);
  gr.addColorStop(1, c2);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Soft shadow of the whole watch on the background (only the shadow is drawn). */
function watchShadow(ctx, rc, d, g) {
  const far = 2000;
  ctx.save();
  ctx.translate(-far, 0);
  ctx.beginPath();
  traceCaseSilhouette(ctx, g);
  traceBraceletSilhouette(ctx, d, g);
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 4.5 * rc.s;
  ctx.shadowOffsetX = far * rc.s + 1.4 * rc.s;
  ctx.shadowOffsetY = 2.6 * rc.s;
  ctx.fillStyle = '#000';
  ctx.fill('nonzero');
  ctx.restore();
}

// ---------- layers ----------
function drawLayer(name, ctx, rc, d, g, env) {
  switch (name) {
    case 'base':
      watchShadow(ctx, rc, d, g);
      drawBracelet(ctx, rc, d, g, env);
      drawCase(ctx, rc, d, g, env);
      break;
    case 'bezel': drawBezel(ctx, rc, d, g, env); break;
    case 'surface': drawDialSurface(ctx, rc, d, g, env); break;
    case 'print': drawSlots(ctx, rc, d, g, env); drawItems(ctx, rc, d, g, env); break;
    case 'crystal': drawCrystal(ctx, rc, d, g, env); break;
  }
}

export function drawMoving(ctx, rc, d, g, env) {
  const subs = subdials(d, g);
  drawSubHands(ctx, rc, d, g, env, env.time, subs);
  drawMainHands(ctx, rc, d, g, env, env.time, subs);
}

function withBezelTurn(ctx, d, g, fn) {
  if (bezelRotates(d, g) && d.bezel.rotation) {
    ctx.save(); ctx.rotate(d.bezel.rotation * DEG); fn(); ctx.restore();
  } else fn();
}

/**
 * Draw a whole watch in one pass, with no caching. Used for tray thumbnails and
 * PNG export. s = pixels per mm, (cx, cy) = where the watch centre lands.
 */
export function renderWatch(ctx, d, { s, cx, cy, w, h, env, background = true, lume = false }) {
  const g = buildGeometry(d);
  const rc = { s, lumePass: false };
  if (background) drawBackground(ctx, w, h, cx, cy, background === 'dark' ? 'dark' : 'light');
  ctx.save();
  ctx.setTransform(s, 0, 0, s, cx, cy);
  drawLayer('base', ctx, rc, d, g, env);
  withBezelTurn(ctx, d, g, () => drawLayer('bezel', ctx, rc, d, g, env));
  drawLayer('surface', ctx, rc, d, g, env);
  drawLayer('print', ctx, rc, d, g, env);
  drawMoving(ctx, rc, d, g, env);
  drawLayer('crystal', ctx, rc, d, g, env);
  if (lume) lumeOverlay(ctx, rc, d, g, env, w, h);
  ctx.restore();
  return g;
}

function lumeOverlay(ctx, rc, d, g, env, w, h, cached) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(2,4,9,0.9)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  const lrc = { ...rc, lumePass: true };
  if (cached) cached();
  else {
    withBezelTurn(ctx, d, g, () => drawBezel(ctx, lrc, d, g, env));
    drawSlots(ctx, lrc, d, g, env);
    drawItems(ctx, lrc, d, g, env);
  }
  drawMoving(ctx, lrc, d, g, env);
}

// ---------- cached scene for the editor ----------
const pick = (o, keys) => keys.map((k) => o[k]);

export class Scene {
  constructor() {
    this.layers = new Map();
    this.viewChangedAt = 0;
    this.lastView = '';
  }

  layer(name, w, h) {
    let L = this.layers.get(name);
    if (!L) { const c = document.createElement('canvas'); L = { canvas: c, ctx: c.getContext('2d'), key: '', view: null }; this.layers.set(name, L); }
    if (L.canvas.width !== w || L.canvas.height !== h) { L.canvas.width = w; L.canvas.height = h; L.key = ''; }
    return L;
  }

  /** Keys: a layer is redrawn only when its key changes. */
  keys(d, env) {
    const shared = `${env.fontsVersion}|${env.assetsVersion}`;
    const geo = JSON.stringify([d.case, d.bezel.type, d.track.style, d.comp.chrono]);
    const bezel = { ...d.bezel, rotation: 0 };
    return {
      base: JSON.stringify([d.case, d.bracelet, d.comp.chrono, d.bezel.type, env.pressed || '']),
      bezel: JSON.stringify([bezel, d.case, d.lume]) + shared,
      surface: JSON.stringify([d.dial, d.track, d.rehaut, d.comp, pick(d.slots.find((s) => s.finish === 'applied') || {}, ['metal'])]) + geo + env.dayKey + shared,
      print: JSON.stringify([d.slots, d.items, d.lume, d.comp, d.hands.style]) + geo + shared + (env.hideItem || '') + (env.hideSlot ?? ''),
      crystal: JSON.stringify([d.crystal, d.comp, d.dial.color]) + geo + env.dayKey + shared,
    };
  }

  /**
   * Draw into ctx. view = { s, cx, cy, w, h } in device pixels.
   * While the view is changing (zoom/pan), old layers are stretched for a moment
   * instead of being redrawn every frame. Returns true if a redraw is still pending.
   */
  render(ctx, d, view, env) {
    const g = buildGeometry(d);
    const now = performance.now();
    const vkey = `${view.s.toFixed(5)}|${view.cx.toFixed(2)}|${view.cy.toFixed(2)}|${view.w}|${view.h}`;
    if (vkey !== this.lastView) { this.lastView = vkey; this.viewChangedAt = now; }
    const settling = now - this.viewChangedAt < 140;
    let pending = false;
    const keys = this.keys(d, env);
    const rc = { s: view.s, lumePass: false };

    drawBackground(ctx, view.w, view.h, view.cx, view.cy);

    const use = (name, draw) => {
      const L = this.layer(name, view.w, view.h);
      const fresh = L.key === keys[name] && L.vkey === vkey;
      if (!fresh) {
        if (settling && L.key === keys[name] && L.view) { pending = true; return this.stretch(ctx, L, view); }
        L.ctx.setTransform(1, 0, 0, 1, 0, 0);
        L.ctx.clearRect(0, 0, view.w, view.h);
        L.ctx.setTransform(view.s, 0, 0, view.s, view.cx, view.cy);
        draw(L.ctx);
        L.key = keys[name]; L.vkey = vkey; L.view = { ...view };
      }
      ctx.drawImage(L.canvas, 0, 0);
    };

    use('base', (c) => drawLayer('base', c, rc, d, g, env));
    // the bezel layer is drawn unturned and rotated here, so turning it is free
    const turn = bezelRotates(d, g) ? d.bezel.rotation || 0 : 0;
    if (turn) {
      ctx.save();
      ctx.translate(view.cx, view.cy); ctx.rotate(turn * DEG); ctx.translate(-view.cx, -view.cy);
    }
    use('bezel', (c) => drawLayer('bezel', c, rc, d, g, env));
    if (turn) ctx.restore();
    use('surface', (c) => drawLayer('surface', c, rc, d, g, env));
    use('print', (c) => drawLayer('print', c, rc, d, g, env));

    ctx.save();
    ctx.setTransform(view.s, 0, 0, view.s, view.cx, view.cy);
    if (env.drawExtra) env.drawExtra(ctx, rc, g, 'under-hands');
    drawMoving(ctx, rc, d, g, env);
    ctx.restore();

    use('crystal', (c) => drawLayer('crystal', c, rc, d, g, env));

    if (env.lume) {
      ctx.save();
      ctx.setTransform(view.s, 0, 0, view.s, view.cx, view.cy);
      lumeOverlay(ctx, rc, d, g, env, view.w, view.h, () => {
        const lk = keys.print + JSON.stringify(d.bezel);
        const L = this.layer('lume', view.w, view.h);
        if (L.key !== lk || L.vkey !== vkey) {
          L.ctx.setTransform(1, 0, 0, 1, 0, 0);
          L.ctx.clearRect(0, 0, view.w, view.h);
          L.ctx.setTransform(view.s, 0, 0, view.s, view.cx, view.cy);
          const lrc = { ...rc, lumePass: true };
          withBezelTurn(L.ctx, d, g, () => drawBezel(L.ctx, lrc, d, g, env));
          drawSlots(L.ctx, lrc, d, g, env);
          drawItems(L.ctx, lrc, d, g, env);
          L.key = lk; L.vkey = vkey;
        }
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L.canvas, 0, 0); ctx.restore();
      });
      ctx.restore();
    }
    return { g, pending };
  }

  stretch(ctx, L, view) {
    const k = view.s / L.view.s;
    ctx.drawImage(L.canvas, view.cx - k * L.view.cx, view.cy - k * L.view.cy, L.canvas.width * k, L.canvas.height * k);
  }
}
