// The crystal on top: reflections of the studio, a tinted anti-reflective
// sheen, the domed edge, and the cyclops lens that magnifies the date.

import { TAU, polar } from '../util.js';
import { dateWindow, dayWindow } from '../geometry.js';
import { drawWindowContent } from './dial.js';

export function drawCrystal(ctx, rc, d, g, env) {
  const C = d.crystal, open = g.bezelInner, R = open.max;
  ctx.save();
  ctx.beginPath(); open.trace(ctx); ctx.clip();

  // AR coating: a faint coloured reflection round the edge
  const tint = C.ar === 'blue' ? '90,140,255' : C.ar === 'purple' ? '170,110,255' : null;
  if (tint) {
    const gr = ctx.createRadialGradient(R * 0.15, R * 0.2, R * 0.4, 0, 0, R);
    gr.addColorStop(0, `rgba(${tint},0)`); gr.addColorStop(1, `rgba(${tint},0.09)`);
    ctx.fillStyle = gr; ctx.fillRect(-R, -R, R * 2, R * 2);
  }

  // reflection of a softbox: a broad diagonal band across the upper left
  const strength = C.type === 'flat' ? 0.06 : 0.09;
  ctx.save();
  ctx.rotate(-0.62);
  const band = ctx.createLinearGradient(0, -R, 0, R);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.16, `rgba(255,255,255,${strength})`);
  band.addColorStop(0.3, `rgba(255,255,255,${strength * 0.7})`); band.addColorStop(0.38, 'rgba(255,255,255,0)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band; ctx.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
  ctx.restore();

  if (C.type !== 'flat') {
    // domed crystals bend light at the edge: dark rim and a curved highlight
    const rimW = C.type === 'box' ? 0.32 : 0.2;
    const edge = ctx.createRadialGradient(0, 0, R * (1 - rimW), 0, 0, R);
    edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(0.7, 'rgba(0,0,0,0.12)'); edge.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = edge; ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.lineCap = 'round';
    // soft highlight: a few widening, fading strokes stand in for a blur
    const glint = (r, a0, a1, alpha) => {
      for (const [w, k] of [[0.09, 0.25], [0.055, 0.45], [0.025, 1]]) {
        ctx.strokeStyle = `rgba(255,255,255,${alpha * k})`; ctx.lineWidth = R * w;
        ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * a0, Math.PI * a1); ctx.stroke();
      }
    };
    glint(R * 0.9, 1.1, 1.4, 0.2);
    if (C.type === 'double-domed' || C.type === 'box') glint(R * 0.88, 0.12, 0.36, 0.07);
    const spot = ctx.createRadialGradient(-R * 0.42, -R * 0.5, 0, -R * 0.42, -R * 0.5, R * 0.12);
    spot.addColorStop(0, 'rgba(255,255,255,0.35)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spot; ctx.fillRect(-R, -R, R, R);
    if (C.type === 'box') {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 0.35;
      ctx.beginPath(); open.inset(0.35).trace(ctx); ctx.stroke();
    }
  }
  ctx.restore();

  // cyclops: a small lens over the date window that magnifies it ~2.5x
  const win = C.cyclops ? dateWindow(d, g) : null;
  if (win && !rc.lumePass) {
    const lw = win.w * 1.75, lh = win.h * 1.85;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(win.x - lw / 2, win.y - lh / 2, lw, lh, Math.min(lw, lh) * 0.32);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 0.6 * rc.s; ctx.shadowOffsetX = 0.3 * rc.s; ctx.shadowOffsetY = 0.45 * rc.s;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill();
    ctx.restore();
    ctx.clip();
    ctx.fillStyle = d.dial.color; ctx.fillRect(win.x - lw, win.y - lh, lw * 2, lh * 2);
    const big = { ...win, w: win.w, h: win.h };
    drawWindowContent(ctx, rc, d, big, String(env.time.date), 1.55);
    const lens = ctx.createLinearGradient(win.x - lw / 2, win.y - lh / 2, win.x + lw / 2, win.y + lh / 2);
    lens.addColorStop(0, 'rgba(255,255,255,0.28)'); lens.addColorStop(0.35, 'rgba(255,255,255,0.04)');
    lens.addColorStop(0.7, 'rgba(0,0,0,0.05)'); lens.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = lens; ctx.fillRect(win.x - lw / 2, win.y - lh / 2, lw, lh);
    ctx.restore();
    ctx.lineWidth = 0.12; ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.roundRect(win.x - lw / 2, win.y - lh / 2, lw, lh, Math.min(lw, lh) * 0.32); ctx.stroke();
  }
}
