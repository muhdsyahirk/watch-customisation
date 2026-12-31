// The big canvas in the middle: draws the watch every frame it changes and
// handles everything you do on it — selecting, dragging markers and text,
// turning the bezel, pressing the pushers, zooming, and drops from the trays.

import { polar, angleOf, angleDiff, clamp, uid } from '../util.js';
import { Scene } from '../render/scene.js';
import { buildGeometry, dateWindow, dayWindow, spotAngle } from '../geometry.js';
import { WINDOW_SPOTS } from '../catalog.js';
import { slotLayout, drawMarker } from '../render/markers.js';
import { hitItem, itemBox } from '../render/items.js';
import { pusherHitAreas } from '../render/case.js';
import { bezelRotates } from '../render/bezel.js';
import { movementShows, backWindow } from '../render/movement.js';
import { watchTime, chronoStartStop, chronoReset } from '../clock.js';
import { assets, assetsVersion } from '../storage.js';
import { slot as makeSlot } from '../catalog.js';

// Selection and guides are drawn in a drafting red, like corrections on a print.
const ACCENT = '#d2381f';

export function createStage(app, canvas, hintEl) {
  const scene = new Scene();
  const ctx = canvas.getContext('2d');
  const view = { z: 10, panX: 0, panY: 0, fit: true };
  let dpr = 1, W = 0, H = 0, cssW = 0, cssH = 0;
  let dirty = true, pending = false, lastStep = '';
  let drag = null, hover = null, drop = null, guides = [];
  let cache = { key: '', g: null, slots: [] };
  const rc0 = { s: 10, lumePass: false };
  // the movement keeps its own clock (so slow motion can slow it) and the rotor its own spin
  const mv = app.ui.mv;
  let lastNow = performance.now(), flip = null;

  // ---------- sizing & view ----------
  function resize() {
    const r = canvas.getBoundingClientRect();
    cssW = r.width; cssH = r.height;
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(cssW * dpr)); H = Math.max(1, Math.round(cssH * dpr));
    canvas.width = W; canvas.height = H;
    if (view.fit) fit();
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);
  function fit() { view.z = Math.min(cssW / 60, cssH / 66); view.panX = 0; view.panY = 0; view.fit = true; dirty = true; }
  const vp = () => ({ s: view.z * dpr, cx: W / 2 + view.panX * dpr, cy: H / 2 + view.panY * dpr, w: W, h: H });
  function toMm(e) {
    const r = canvas.getBoundingClientRect(), v = vp();
    return [((e.clientX - r.left) * dpr - v.cx) / v.s, ((e.clientY - r.top) * dpr - v.cy) / v.s];
  }
  function zoomAt(e, factor) {
    const r = canvas.getBoundingClientRect();
    const [mx, my] = toMm(e);
    view.z = clamp(view.z * factor, Math.min(cssW, cssH) / 120, Math.min(cssW, cssH) / 6);
    view.panX = e.clientX - r.left - cssW / 2 - view.z * mx;
    view.panY = e.clientY - r.top - cssH / 2 - view.z * my;
    view.fit = false; dirty = true;
  }

  // ---------- cached geometry for hit tests ----------
  function geo() {
    const d = app.store.design;
    const key = JSON.stringify([d.case, d.bezel.type, d.track.style, d.slots, d.comp, app.fontsVersion]);
    if (key !== cache.key) {
      const g = buildGeometry(d);
      cache = { key, g, slots: slotLayout(ctx, rc0, d, g) };
    }
    return cache;
  }

  function env(time) {
    time.power = mv.wind;
    return {
      time, assets, design: app.store.design,
      side: app.ui.side, squash: flip ? Math.abs(Math.cos(Math.PI * flip.p)) : 1,
      mv: { t: mv.t, phi: mv.phi, ratchet: mv.ratchet, blur: mv.frame * (app.ui.slow ? 0.1 : 1) },
      fontsVersion: app.fontsVersion, assetsVersion: assetsVersion(),
      dayKey: `${time.date}|${time.day}|${time.moon.toFixed(2)}`,
      lume: app.ui.lume, pressed: app.ui.pressed,
      hideSlot: drag?.kind === 'slot' && drag.active ? drag.i : undefined,
    };
  }

  // ---------- drawing ----------
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    if (!W || document.hidden) return;
    const d = app.store.design;
    const moving = stepMovement(d, dt);
    const time = watchTime({ pose: app.ui.pose, chrono: app.ui.chrono, gmtOffset: d.comp.gmtOffset, beats: (d.movement?.bph || 28800) / 3600 });
    if (!dirty && !pending && !moving && time.stepKey === lastStep) return;
    lastStep = time.stepKey; dirty = false;
    const res = scene.render(ctx, d, vp(), env(time));
    pending = res.pending;
    if (!flip && app.ui.side === 'front') drawOverlay(time);
    updateScale();
  }

  /** Advance the movement, the rotor and any flip. True while something on screen is moving. */
  function stepMovement(d, dt) {
    mv.frame = dt;
    mv.t += dt * (app.ui.slow ? 0.1 : 1);
    if (flip) {
      flip.p = Math.min(1, flip.p + dt / 0.44);
      if (flip.p >= 0.5 && app.ui.side !== flip.to) { app.ui.side = flip.to; app.onSide?.(flip.to); }
      if (flip.p >= 1) flip = null;
      return true;
    }
    const back = app.ui.side === 'back';
    if (back && !mv.held && Math.abs(mv.omega) > 0) {
      // a rotor on a ball bearing coasts for a while; the watch is lying flat, so it stops anywhere
      const before = mv.phi;
      mv.phi += mv.omega * dt;
      mv.omega *= Math.exp(-0.8 * dt);
      if (Math.abs(mv.omega) < 4) mv.omega = 0;
      wind(Math.abs(mv.phi - before));
    }
    mv.wind = Math.max(0, mv.wind - dt / (42 * 3600)); // a 42-hour reserve runs down (very slowly)
    return movementShows(d, app.ui.side) || (back && mv.omega !== 0);
  }
  /** Turning the rotor (either way) or the crown winds the mainspring and turns the ratchet wheel. */
  function wind(deg) {
    mv.wind = Math.min(1, mv.wind + deg * 0.00012);
    mv.ratchet += deg * 0.09;
  }

  // A real-size scale bar, so you can tell how big the watch is at any zoom.
  const scaleEl = document.getElementById('scale');
  let scaleKey = '';
  function updateScale() {
    if (!scaleEl) return;
    const mm = [1, 2, 5, 10, 20, 50].find((n) => n * view.z >= 56) || 50;
    const key = `${mm}|${(mm * view.z).toFixed(1)}`;
    if (key === scaleKey) return;
    scaleKey = key;
    scaleEl.querySelector('i').style.width = `${mm * view.z}px`;
    scaleEl.querySelector('span').textContent = `${mm} mm`;
  }
  requestAnimationFrame(frame);

  function drawOverlay(time) {
    const d = app.store.design, { g, slots } = geo(), v = vp();
    ctx.save();
    ctx.setTransform(v.s, 0, 0, v.s, v.cx, v.cy);
    const px = 1 / v.s; // one screen pixel in mm
    ctx.lineWidth = 1.5 * px * dpr;
    const sel = app.ui.selection;

    // dragging a marker out of its slot: show it under the pointer
    if (drag?.kind === 'slot' && drag.active) {
      const spec = d.slots[drag.i];
      ctx.globalAlpha = drag.mode === 'remove' ? 0.35 : 0.9;
      const [x, y] = drag.pos;
      drawMarker(ctx, { s: v.s, lumePass: false }, spec, x, y, drag.mode === 'free' ? angleOf(x, y) : slots[drag.target]?.a ?? 0, g.u, env(time), drag.i);
      ctx.globalAlpha = 1;
      if (drag.mode === 'slot' && drag.target != null) ring(slots[drag.target], 0.8, true);
    }
    if (drop) {
      if (drop.mode === 'slot') ring(slots[drop.target], 0.8, true);
      if (drop.mode === 'free' || drop.mode === 'place') cross(drop.x, drop.y);
      if (drop.mode === 'apply') {
        ctx.strokeStyle = ACCENT; ctx.setLineDash([3 * px * dpr, 3 * px * dpr]);
        ctx.beginPath(); g.caseShape.inset(-1.5).trace(ctx); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (sel?.type === 'slot' && !(drag?.kind === 'slot' && drag.active)) ring(slots[sel.i], 0.45, false);
    if (sel?.type === 'item') {
      const it = d.items.find((i) => i.id === sel.id);
      if (it) box(it, g, time);
    }
    const winOf = (which) => (which === 'day' ? dayWindow(d, g) : dateWindow(d, g));
    if (sel?.type === 'window') winBox(winOf(sel.which), 1);
    if (hover?.type === 'window' && !drag && !(sel?.type === 'window' && sel.which === hover.which)) winBox(winOf(hover.which), 0.45);
    if (hover && !drag && !(sel && hover.type === sel.type && (hover.i === sel.i && hover.id === sel.id))) {
      if (hover.type === 'slot') ring(slots[hover.i], 0.45, false, 0.45);
      if (hover.type === 'item') { const it = d.items.find((i) => i.id === hover.id); if (it) box(it, g, time, 0.45); }
    }
    for (const gd of guides) {
      ctx.strokeStyle = 'rgba(210,56,31,0.75)'; ctx.lineWidth = 1 * px * dpr;
      ctx.setLineDash([4 * px * dpr, 4 * px * dpr]);
      ctx.beginPath();
      if (gd === 'v') { ctx.moveTo(0, -g.dialR); ctx.lineTo(0, g.dialR); } else { ctx.moveTo(-g.dialR, 0); ctx.lineTo(g.dialR, 0); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();

    function ring(s, pad, strong, alpha = 1) {
      if (!s) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = (strong ? 2 : 1.5) * px * dpr;
      if (!strong) ctx.setLineDash([3 * px * dpr, 2.5 * px * dpr]);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r + pad, 0, Math.PI * 2); ctx.stroke();
      if (strong) { ctx.fillStyle = 'rgba(210,56,31,0.12)'; ctx.fill(); }
      ctx.restore();
    }
    function winBox(w, alpha) {
      if (!w) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5 * px * dpr; ctx.setLineDash([3 * px * dpr, 2.5 * px * dpr]);
      ctx.strokeRect(w.x - w.w / 2 - 0.55, w.y - w.h / 2 - 0.55, w.w + 1.1, w.h + 1.1);
      ctx.restore();
    }
    function cross(x, y) {
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5 * px * dpr;
      const k = 1.2;
      ctx.beginPath(); ctx.moveTo(x - k, y); ctx.lineTo(x + k, y); ctx.moveTo(x, y - k); ctx.lineTo(x, y + k); ctx.stroke();
    }
    function box(it, g2, t, alpha = 1) {
      const b = itemBox(ctx, rc0, it, env(t), g2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(it.x, it.y); ctx.rotate(((it.rot || 0) * Math.PI) / 180);
      ctx.strokeStyle = ACCENT; ctx.setLineDash([3 * px * dpr, 2.5 * px * dpr]);
      ctx.strokeRect(-b.w / 2 - 0.35, b.cy - b.h / 2 - 0.3, b.w + 0.7, b.h + 0.6);
      ctx.restore();
    }
  }

  // ---------- hit testing ----------
  function hitBack(x, y) {
    const d = app.store.design, g = geo().g, ca = 360 - g.crownAngle;
    const [cx, cy] = polar(g.caseShape.dist(ca) + 1.6 * g.k, ca);
    if (Math.hypot(x - cx, y - cy) < 3 * g.k) return { type: 'crown' };
    const W = backWindow(d, g);
    if (W && d.movement.winding !== 'manual' && Math.hypot(x, y) < W) return { type: 'rotor' };
    return null;
  }
  function hitTest(x, y) {
    if (app.ui.side === 'back') return hitBack(x, y);
    const d = app.store.design, { g, slots } = geo();
    for (const p of pusherHitAreas(g)) if (Math.hypot(x - p.x, y - p.y) < p.r) return { type: 'pusher', role: p.role };
    const e = env(watchTime({ pose: true }));
    for (let i = d.items.length - 1; i >= 0; i--) if (hitItem(ctx, rc0, d.items[i], e, g, x, y)) return { type: 'item', id: d.items[i].id };
    for (const [which, win] of [['day', dayWindow(d, g)], ['date', dateWindow(d, g)]]) {
      if (win && Math.abs(x - win.x) < win.w / 2 + 0.3 && Math.abs(y - win.y) < win.h / 2 + 0.3) return { type: 'window', which, win };
    }
    let best = null, bestD = Infinity;
    for (const s of slots) {
      const dd = Math.hypot(x - s.x, y - s.y);
      if (dd < s.r + 0.35 && dd < bestD) { best = s; bestD = dd; }
    }
    if (best) return { type: 'slot', i: best.i, empty: !best.spec || best.spec.type === 'none' };
    const r = Math.hypot(x, y), a = angleOf(x, y);
    if (r <= g.bezelOuter.dist(a) && r >= g.bezelInner.dist(a)) return { type: 'bezel' };
    if (r < g.dial.dist(a)) return { type: 'dial' };
    if (r < g.caseShape.dist(a)) return { type: 'case' };
    return null;
  }

  /** The window spot (12, 1:30, 3…) closest in angle to a point. */
  function nearestSpot(x, y) {
    const a = angleOf(x, y);
    let best = WINDOW_SPOTS[0][0], bestD = Infinity;
    for (const [id] of WINDOW_SPOTS) { const dd = Math.abs(angleDiff(a, spotAngle(id))); if (dd < bestD) { bestD = dd; best = id; } }
    return best;
  }

  function nearestSlot(x, y) {
    const a = angleOf(x, y);
    return ((Math.round(a / 30) % 12) + 12) % 12;
  }
  const insideDial = (x, y) => { const g = geo().g; return Math.hypot(x, y) < g.dial.dist(angleOf(x, y)) + 0.5; };
  const onWatch = (x, y) => { const g = geo().g; return Math.hypot(x, y) < g.caseShape.dist(angleOf(x, y)) + 2 || (Math.abs(x) < g.braceletW / 2 + 1 && Math.abs(y) < 60); };

  function snapPos(x, y) {
    guides = [];
    if (Math.abs(x) < 0.45) { x = 0; guides.push('v'); }
    if (Math.abs(y) < 0.3) { y = 0; guides.push('h'); }
    return [x, y];
  }

  function hint(text) {
    hintEl.textContent = text || '';
    hintEl.classList.toggle('show', !!text);
  }

  // ---------- pointer ----------
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = toMm(e);
    const hit = e.button === 1 || flip ? null : hitTest(x, y);
    const start = { cx: e.clientX, cy: e.clientY };
    if (hit?.type === 'crown') {
      wind(60); app.sound('click'); dirty = true;
      hint(mv.wind >= 1 ? 'Fully wound' : 'Winding by hand');
      setTimeout(() => hint(''), 900);
      return;
    }
    if (hit?.type === 'rotor') {
      mv.held = true; mv.omega = 0;
      drag = { kind: 'rotor', last: angleOf(x, y), t: performance.now(), start, active: true };
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (hit?.type === 'pusher') {
      const now = Date.now();
      if (hit.role === 'start') chronoStartStop(app.ui.chrono, now); else chronoReset(app.ui.chrono);
      app.ui.pressed = hit.role; app.sound('push'); dirty = true;
      setTimeout(() => { app.ui.pressed = null; dirty = true; }, 140);
      return;
    }
    if (hit?.type === 'item') {
      app.select({ type: 'item', id: hit.id });
      const it = app.store.design.items.find((i) => i.id === hit.id);
      drag = { kind: 'item', id: hit.id, off: [x - it.x, y - it.y], start, active: false };
      return;
    }
    if (hit?.type === 'window') {
      app.select({ type: 'window', which: hit.which });
      drag = { kind: 'window', which: hit.which, off: [x - hit.win.x, y - hit.win.y], start, active: false };
      return;
    }
    if (hit?.type === 'slot') {
      app.select({ type: 'slot', i: hit.i });
      drag = hit.empty ? null : { kind: 'slot', i: hit.i, start, active: false, pos: [x, y] };
      return;
    }
    if (hit?.type === 'bezel' && bezelRotates(app.store.design, geo().g)) {
      drag = { kind: 'bezel', last: angleOf(x, y), acc: app.store.design.bezel.rotation || 0, start, active: true };
      app.store.begin();
      hint(app.store.design.bezel.type === 'dive' || app.store.design.bezel.type === 'countdown' ? 'Dive bezels only turn anticlockwise' : 'Turning the bezel');
      return;
    }
    drag = { kind: 'pan', start, panX: view.panX, panY: view.panY, active: false, hit };
  });

  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = toMm(e);
    if (!drag) {
      const h = flip ? null : hitTest(x, y);
      if (app.ui.side === 'back') { canvas.style.cursor = h?.type === 'rotor' ? 'grab' : h?.type === 'crown' ? 'pointer' : 'grab'; return; }
      const keyOf = (o) => (o ? `${o.type}|${o.i ?? ''}|${o.id ?? ''}|${o.which ?? ''}` : '');
      if (keyOf(h) !== keyOf(hover)) { hover = h; dirty = true; }
      canvas.style.cursor = !h ? 'grab' : h.type === 'pusher' ? 'pointer' : h.type === 'bezel' && bezelRotates(app.store.design, geo().g) ? 'alias'
        : (h.type === 'item' || h.type === 'window' || (h.type === 'slot' && !h.empty)) ? 'grab' : 'default';
      return;
    }
    const moved = Math.hypot(e.clientX - drag.start.cx, e.clientY - drag.start.cy) > 3;
    if (drag.kind === 'rotor') {
      const a = angleOf(x, y), delta = angleDiff(a, drag.last), now = performance.now();
      const dts = Math.max(0.004, (now - drag.t) / 1000);
      mv.phi += delta;
      mv.omega = mv.omega * 0.5 + (delta / dts) * 0.5;
      drag.last = a; drag.t = now;
      wind(Math.abs(delta));
      return;
    }
    if (drag.kind === 'pan') {
      if (moved) drag.active = true;
      if (drag.active) {
        view.panX = drag.panX + (e.clientX - drag.start.cx);
        view.panY = drag.panY + (e.clientY - drag.start.cy);
        view.fit = false; dirty = true; canvas.style.cursor = 'grabbing';
      }
    } else if (drag.kind === 'item') {
      if (!drag.active && moved) { drag.active = true; app.store.begin(); }
      if (drag.active) {
        const [nx, ny] = snapPos(x - drag.off[0], y - drag.off[1]);
        app.store.change((d) => { const it = d.items.find((i) => i.id === drag.id); if (it) { it.x = +nx.toFixed(2); it.y = +ny.toFixed(2); } });
        canvas.style.cursor = 'grabbing';
      }
    } else if (drag.kind === 'window') {
      if (!drag.active && moved) { drag.active = true; app.store.begin(); }
      if (drag.active) {
        const px = x - drag.off[0], py = y - drag.off[1];
        const day = drag.which === 'day';
        app.store.change((d) => {
          if (e.shiftKey) {
            d.comp[day ? 'dayPos' : 'datePos'] = 'free';
            d.comp[day ? 'dayX' : 'dateX'] = +px.toFixed(2);
            d.comp[day ? 'dayY' : 'dateY'] = +py.toFixed(2);
          } else {
            let spot = nearestSpot(px, py);
            // the day dropped on the date's own spot goes beside it
            if (day && spot === d.comp.datePos) spot = 'beside';
            d.comp[day ? 'dayPos' : 'datePos'] = spot;
          }
        });
        const pos = app.store.design.comp[day ? 'dayPos' : 'datePos'];
        hint(pos === 'free' ? 'Free placement (Shift held)' : pos === 'beside' ? 'Beside the date · hold Shift to place freely' : `Snaps to ${WINDOW_SPOTS.find((w) => w[0] === pos)?.[1]} o'clock · hold Shift to place freely`);
        dirty = true; canvas.style.cursor = 'grabbing';
      }
    } else if (drag.kind === 'slot') {
      if (!drag.active && moved) drag.active = true;
      if (drag.active) {
        drag.pos = [x, y];
        if (!insideDial(x, y)) { drag.mode = 'remove'; drag.target = null; hint('Let go here to remove this marker'); }
        else if (e.shiftKey) { drag.mode = 'free'; drag.target = null; hint('Free placement (Shift held)'); }
        else { drag.mode = 'slot'; drag.target = nearestSlot(x, y); hint(`Move to ${drag.target || 12} o'clock · hold Shift to place freely`); }
        dirty = true; canvas.style.cursor = 'grabbing';
      }
    } else if (drag.kind === 'bezel') {
      const a = angleOf(x, y), delta = angleDiff(a, drag.last);
      drag.last = a;
      const d = app.store.design, oneWay = d.bezel.type === 'dive' || d.bezel.type === 'countdown';
      if (oneWay && delta > 0) return;
      const step = 360 / (d.bezel.clicks || 120);
      const before = Math.round(drag.acc / step);
      drag.acc += delta;
      const after = Math.round(drag.acc / step);
      if (after !== before) {
        app.store.change((dd) => { dd.bezel.rotation = +(((after * step) % 360 + 360) % 360).toFixed(3); });
        app.sound('click');
      }
    }
  });

  const finish = (e) => {
    if (!drag) return;
    const d0 = drag; drag = null; guides = []; hint('');
    if (d0.kind === 'rotor') {
      mv.held = false;
      if (performance.now() - d0.t > 80) mv.omega = 0; // let go after stopping: it stays put
      mv.omega = clamp(mv.omega, -1080, 1080);
      canvas.style.cursor = '';
      return;
    }
    if ((d0.kind === 'item' || d0.kind === 'window') && d0.active) app.store.end();
    else if (d0.kind === 'bezel') app.store.end();
    else if (d0.kind === 'pan' && !d0.active) { if (!d0.hit || d0.hit.type !== 'bezel') app.select(null); }
    else if (d0.kind === 'slot' && d0.active) {
      const [x, y] = d0.pos;
      app.store.change((d) => {
        if (d0.mode === 'remove') d.slots[d0.i] = makeSlot('none');
        else if (d0.mode === 'free') {
          const spec = d.slots[d0.i];
          const item = { ...structuredClone(spec), id: uid(), kind: 'marker', x: +x.toFixed(2), y: +y.toFixed(2), rot: +angleOf(x, y).toFixed(1), value: d0.i };
          d.items.push(item);
          d.slots[d0.i] = makeSlot('none');
          app.select({ type: 'item', id: item.id }, true);
        } else if (d0.target != null && d0.target !== d0.i) {
          const a = d.slots[d0.i]; d.slots[d0.i] = d.slots[d0.target]; d.slots[d0.target] = a;
          app.select({ type: 'slot', i: d0.target }, true);
        }
      });
    }
    canvas.style.cursor = '';
    dirty = true;
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('pointerleave', () => { if (!drag && hover) { hover = null; dirty = true; } });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e, Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { const [x, y] = toMm(e); if (!hitTest(x, y)) fit(); });

  /** Turn the watch over: it squashes to a sliver, swaps sides, and opens again. */
  function turnTo(side) {
    if (side === app.ui.side && !flip) return;
    drag = null; hover = null; hint('');
    flip = { p: flip ? 1 - flip.p : 0, to: side };
    // picking the watch up nudges the rotor
    if (side === 'back') mv.omega += (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 50);
    dirty = true;
  }

  // ---------- drops from the trays ----------
  function dragOver(payload, e) {
    const r = canvas.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) { if (drop) { drop = null; dirty = true; } hint(''); return false; }
    const [x, y] = toMm(e);
    if (app.ui.side === 'back' && (payload.kind === 'marker' || payload.kind === 'place')) {
      drop = null; hint('Turn the watch over to put this on the dial'); dirty = true; return false;
    }
    if (payload.kind === 'marker') {
      if (!insideDial(x, y)) drop = null;
      else if (e.shiftKey) drop = { mode: 'free', x, y };
      else drop = { mode: 'slot', target: nearestSlot(x, y) };
      hint(!drop ? 'Drop on the dial' : drop.mode === 'free' ? 'Free placement (Shift held)' : `Place at ${drop.target || 12} o'clock · hold Shift to place freely`);
    } else if (payload.kind === 'place') {
      if (!insideDial(x, y)) { drop = null; hint('Drop on the dial'); }
      else { const [sx, sy] = snapPos(x, y); drop = { mode: 'place', x: sx, y: sy }; hint('Drop to place'); }
    } else {
      drop = onWatch(x, y) ? { mode: 'apply' } : null;
      hint(drop ? `Drop to use ${payload.label || 'this'}` : 'Drop on the watch');
    }
    dirty = true;
    return !!drop;
  }
  function dropAt(payload, e) {
    const target = drop; drop = null; guides = []; hint(''); dirty = true;
    if (!target) return false;
    if (payload.kind === 'marker') {
      if (target.mode === 'slot') {
        app.store.change((d) => { d.slots[target.target] = payload.make(d.slots[target.target]); });
        app.select({ type: 'slot', i: target.target }, true);
      } else {
        const id = uid();
        app.store.change((d) => {
          const spec = payload.make(null);
          d.items.push({ ...spec, id, kind: 'marker', x: +target.x.toFixed(2), y: +target.y.toFixed(2), rot: +angleOf(target.x, target.y).toFixed(1), value: nearestSlot(target.x, target.y) });
        });
        app.select({ type: 'item', id }, true);
      }
    } else if (payload.kind === 'place') {
      const id = payload.place(target.x, target.y);
      if (id) app.select({ type: 'item', id }, true);
    } else payload.apply();
    return true;
  }
  function dragCancel() { drop = null; guides = []; hint(''); dirty = true; }

  return {
    invalidate() { dirty = true; },
    turnTo,
    fit,
    zoom(f) { const r = canvas.getBoundingClientRect(); zoomAt({ clientX: r.left + cssW / 2, clientY: r.top + cssH / 2 }, f); },
    dragOver, dropAt, dragCancel,
    get dialCentre() { const r = canvas.getBoundingClientRect(); return [r.left + cssW / 2 + view.panX, r.top + cssH / 2 + view.panY]; },
  };
}
