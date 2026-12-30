// Tray thumbnails: real renders of your current watch with one option swapped,
// made a few at a time so the page never freezes.

import { renderWatch } from '../render/scene.js';
import { drawMarker } from '../render/markers.js';
import { buildGeometry } from '../geometry.js';
import { watchTime } from '../clock.js';
import { assets } from '../storage.js';

const queue = [];
let busy = false;

function pump() {
  if (busy) return;
  busy = true;
  const step = () => {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 24) {
      const job = queue.shift();
      if (job.canvas.isConnected || job.force) {
        try { job.run(); } catch (e) { console.warn('thumbnail failed', e); }
      }
    }
    if (queue.length) setTimeout(step, 0);
    else busy = false;
  };
  setTimeout(step, 0);
}

/** Views: which part of the watch the thumbnail frames, in mm. */
export const FRAMES = {
  watch: { span: 66, y: 0 },
  head: { span: 50, y: 0 },
  dial: { span: 30, y: 0 },
  dialEdge: { span: 22, x: 6, y: -6 },
  bezel: { span: 24, x: 9, y: -9 },
  bracelet: { span: 34, y: 34 },
  crown: { span: 24, x: 14, y: 0 },
};

const baseEnv = () => ({ time: watchTime({ pose: true }), assets, design: null, fontsVersion: 0, assetsVersion: 0 });

export function thumbCanvas(size = 112) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size * dpr);
  c.style.width = c.style.height = size + 'px';
  return c;
}

/** Queue a render of design d into canvas c, framed by `frame`. */
export function renderThumb(c, d, frame = FRAMES.head, opts = {}) {
  queue.push({
    canvas: c,
    force: opts.force,
    run() {
      const ctx = c.getContext('2d');
      const s = c.width / frame.span;
      const env = { ...baseEnv(), design: d };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      renderWatch(ctx, d, { s, cx: c.width / 2 - (frame.x || 0) * s, cy: c.height / 2 - (frame.y || 0) * s, w: c.width, h: c.height, env });
    },
  });
  pump();
}

/** A single marker on a patch of the current dial colour. */
export function renderMarkerThumb(c, d, spec, value = 3) {
  queue.push({
    canvas: c,
    run() {
      const ctx = c.getContext('2d');
      const g = buildGeometry(d);
      const s = c.width / 9.5;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const gr = ctx.createRadialGradient(c.width * 0.35, c.height * 0.3, 0, c.width / 2, c.height / 2, c.width * 0.75);
      gr.addColorStop(0, d.dial.color); gr.addColorStop(1, shadeOf(d.dial.color));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, c.width, c.height);
      ctx.setTransform(s, 0, 0, s, c.width / 2, c.height / 2);
      const env = { ...baseEnv(), design: d };
      drawMarker(ctx, { s, lumePass: false }, spec, 0, 0, spec.type === 'roman' || spec.type === 'arabic' || spec.type === 'breguet' ? 0 : 0, 1.05, env, value);
    },
  });
  pump();
}
function shadeOf(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${r * 0.6 | 0},${g * 0.6 | 0},${b * 0.6 | 0})`;
}

export function clearThumbQueue() { queue.length = 0; }
