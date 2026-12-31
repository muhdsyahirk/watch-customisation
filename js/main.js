// Starts the app: loads your last design, builds the trays and inspector,
// wires the top bar, keyboard shortcuts, drag-and-drop, saving and sharing.

import { h, uid, debounce, inkFor } from './util.js';
import { cleanDesign } from './design.js';
import * as C from './catalog.js';
import { createStore } from './state.js';
import { createStage } from './ui/stage.js';
import { buildTray, buildInspector, TABS } from './ui/panels.js';
import { createChrono, watchTime } from './clock.js';
import { buildGeometry } from './geometry.js';
import { renderWatch } from './render/scene.js';
import { checkDesign } from './warnings.js';
import {
  assets, assetEvents, loadAssetsFor, saveCurrent, loadCurrent, saveDesign, listDesigns, deleteDesign,
  encodeShare, decodeShare, download, designFile, readDesignFile,
} from './storage.js';

const $ = (id) => document.getElementById(id);

// ---------- design loading ----------
/** Fill in anything missing (older saves, share links), drop anything broken or tampered with. */
const normalise = (design, fresh = false) => cleanDesign(design, { fresh });

const store = createStore(normalise(C.DEFAULT_DESIGN, true));
const app = {
  store,
  ui: {
    tab: 'presets', selection: null, lume: false, pose: false, sound: true, chrono: createChrono(), pressed: null,
    side: 'front', slow: false,
    // the movement's own state: its clock, the rotor (angle, spin) and how wound the mainspring is
    mv: { t: 0, phi: 180, omega: 0, held: false, ratchet: 0, wind: 0.72, frame: 0 },
  },
  fontsVersion: 0,
};

// ---------- stage ----------
const stage = createStage(app, $('stage-canvas'), $('stage-hint'));
app.stage = stage;

// ---------- tray & inspector ----------
let tray = null, inspector = null, inspectorKey = '';
function showTab(tab) {
  app.ui.tab = tab;
  for (const b of $('rail').children) b.classList.toggle('on', b.dataset.tab === tab);
  const n = TABS.findIndex((t) => t[0] === tab);
  $('tray-title').textContent = TABS[n][1];
  $('tray-no').textContent = `${no(n)} / ${no(TABS.length - 1)}`;
  tray = buildTray(app, tab, no(n));
  $('tray').replaceChildren(tray);
  $('tray').scrollTop = 0;
}
// Parts are numbered like the chapters of a manual: 00 Presets, 01 Case…
const no = (n) => String(n).padStart(2, '0');
$('rail').append(...TABS.map(([id, label], n) => {
  const b = h('button', { onclick: () => showTab(id) }, h('span', { class: 'no' }, no(n)), h('span', { class: 'label' }, label));
  b.dataset.tab = id;
  return b;
}));

/** Rebuild the inspector only when its layout would change (not on every slider move). */
function inspectorShape() {
  const d = store.design, sel = app.ui.selection;
  if (!sel) return 'none';
  if (sel.type === 'slot') { const s = d.slots[sel.i]; return `slot|${sel.i}|${s?.type}|${s?.finish}`; }
  if (sel.type === 'window') return `window|${sel.which}|${d.comp.date}`;
  const it = d.items.find((x) => x.id === sel.id);
  return it ? `item|${it.id}|${it.kind}|${it.type || ''}|${it.finish}|${d.items.indexOf(it)}` : 'gone';
}
function refreshInspector(force = false) {
  const key = inspectorShape() + (app.ui.selection ? '' : JSON.stringify([store.design.case, store.design.comp, store.design.slots.map((s) => s.type), store.design.bracelet.type, store.design.dial.texture, store.design.hands.style, store.design.bezel.type, store.design.crystal]));
  if (!force && key === inspectorKey) { inspector?.controls.sync(); return; }
  inspectorKey = key;
  inspector = buildInspector(app);
  $('inspector').replaceChildren(inspector);
}

app.select = (sel) => {
  if (sel?.type === 'item' && !store.design.items.some((i) => i.id === sel.id)) sel = null;
  if (sel?.type === 'window' && !windowExists(store.design, sel.which)) sel = null;
  app.ui.selection = sel;
  refreshInspector(true);
  if (app.ui.tab === 'markers') tray?.refresh();
  stage.invalidate();
};

function windowExists(d, which) { return which === 'day' ? d.comp.date === 'day-date' : d.comp.date !== 'none'; }

// ---------- warnings ----------
const scratch = document.createElement('canvas').getContext('2d');
const updateWarnings = debounce(() => {
  const d = store.design, g = buildGeometry(d);
  const list = checkDesign(d, g, scratch);
  const box = $('warnings');
  box.replaceChildren();
  if (!list.length) return;
  box.append(h('h3', {}, 'Notes'));
  for (const w of list) {
    box.append(h('div', { class: 'warn' }, h('span', {}, w.text),
      w.fix ? h('button', { onclick: () => store.change((x) => w.fix.apply(x)) }, w.fix.label) : null));
  }
}, 120);

// ---------- reacting to changes ----------
const refreshThumbs = debounce(() => tray?.refresh(), 280);
const autosave = debounce(() => saveCurrent(store.design), 700);
store.subscribe((d, why) => {
  stage.invalidate();
  if (app.ui.selection?.type === 'item' && !d.items.some((i) => i.id === app.ui.selection.id)) app.ui.selection = null;
  if (app.ui.selection?.type === 'window' && !windowExists(d, app.ui.selection.which)) app.ui.selection = null;
  tray?.controls.sync();
  refreshInspector(why === 'undo' || why === 'redo' || why === 'replace');
  refreshThumbs();
  updateWarnings();
  autosave();
  $('btn-undo').disabled = !store.canUndo;
  $('btn-redo').disabled = !store.canRedo;
  if (document.activeElement !== $('design-name')) $('design-name').value = d.name || '';
  if (why === 'replace' || why === 'undo' || why === 'redo') loadAssetsFor(d);
});
assetEvents.addEventListener('change', () => { stage.invalidate(); refreshThumbs(); });

app.loadDesign = (design, { fresh = false } = {}) => {
  const d = normalise(design, fresh);
  app.ui.selection = null;
  store.replace(d);
  loadAssetsFor(d).then((missing) => { if (missing.length) app.toast('Some pictures in this design aren\'t in this browser, so they\'re left out.'); });
};

// ---------- turning the watch over ----------
app.turnTo = (side) => {
  if (side === 'back') app.select(null);
  stage.turnTo(side);
};
app.onSide = (side) => {
  for (const b of document.querySelectorAll('#side-seg [data-side]')) b.classList.toggle('on', b.dataset.side === side);
  document.querySelector('.stage').classList.toggle('back', side === 'back');
  tray?.controls.sync();
};
for (const b of document.querySelectorAll('#side-seg [data-side]')) b.onclick = () => app.turnTo(b.dataset.side);

// ---------- random ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
app.randomise = () => {
  const base = structuredClone(C.PRESETS[pick(Object.keys(C.PRESETS))]);
  const metal = Math.random() < 0.7 ? 'steel' : pick(C.MATERIALS)[0];
  base.name = 'Random ' + Math.floor(Math.random() * 900 + 100);
  base.case.material = metal;
  base.dial.color = pick(C.DIAL_COLORS);
  base.dial.texture = pick(C.TEXTURES)[0];
  const inkColor = inkFor(base.dial.color);
  base.track.color = inkColor;
  for (const it of base.items) if (it.finish !== 'applied') it.color = inkColor;
  const layout = pick(['same', 'diver', 'quarters', 'explorer']);
  const type = pick(C.MARKERS.filter((m) => !['none', 'gem', 'star'].includes(m.id))).id;
  const common = { metal, color: inkColor };
  base.slots = layout === 'same' ? C.slots({ rest: type }, common)
    : layout === 'diver' ? C.slots({ 0: 'triangle', 3: 'lume-bar', 6: 'lume-bar', 9: 'lume-bar', rest: 'circle-lume' }, common)
      : layout === 'explorer' ? C.slots({ 0: 'triangle', 3: 'arabic', 6: 'arabic', 9: 'arabic', rest: 'baton' }, common)
        : C.slots({ 0: 'arabic', 3: 'arabic', 6: 'arabic', 9: 'arabic', rest: type }, common);
  if (base.comp.chrono !== 'none') for (const i of [3, 6, 9]) base.slots[i] = C.slot('none');
  base.hands.style = pick(C.HANDS)[0];
  base.hands.metal = metal === 'black-pvd' ? 'steel' : metal;
  if (Math.random() < 0.5 && C.BEZELS.length) base.bezel.insert = pick(C.INSERT_COLORS);
  if (!buildGeometry(base).integrated) base.bracelet.type = pick(C.BRACELETS.filter(([id]) => !id.startsWith('integrated')))[0];
  base.bracelet.color = pick(C.STRAP_COLORS);
  base.comp.secondsStyle = pick(C.SECONDS_STYLES)[0];
  base.comp.moonStyle = pick(C.MOON_STYLES)[0];
  base.comp.powerStyle = pick(C.POWER_STYLES)[0];
  const r = Math.random();
  base.movement.open = r < 0.1 ? 'skeleton' : r < 0.28 ? 'heart' : 'none';
  base.movement.balanceAt = pick(C.BALANCE_POS)[0];
  base.movement.plates = pick(C.PLATES)[0];
  base.movement.deco = pick(C.DECORATIONS)[0];
  base.movement.rotor = pick(C.ROTORS)[0];
  // let the warning fixes tidy up any clashes (a marker under the date, etc.)
  for (let pass = 0; pass < 4; pass++) {
    const fixes = checkDesign(base, buildGeometry(base), scratch).filter((w) => w.fix);
    if (!fixes.length) break;
    fixes.forEach((w) => w.fix.apply(base));
  }
  app.loadDesign(base, { fresh: true });
};

// ---------- selection helpers ----------
app.deleteSelection = () => {
  const sel = app.ui.selection;
  if (!sel) return;
  if (sel.type === 'item') store.change((d) => { d.items = d.items.filter((i) => i.id !== sel.id); });
  else if (sel.type === 'window') store.change((d) => { d.comp.date = sel.which === 'day' ? 'date' : 'none'; });
  else store.change((d) => { d.slots[sel.i] = C.slot('none'); });
  if (sel.type !== 'slot') app.select(null);
};
app.duplicateSelection = () => {
  const sel = app.ui.selection;
  if (sel?.type !== 'item') return;
  const id = uid();
  store.change((d) => { const it = d.items.find((i) => i.id === sel.id); if (it) d.items.push({ ...structuredClone(it), id, x: it.x + 1, y: it.y + 1 }); });
  app.select({ type: 'item', id });
};

// ---------- toast & sound ----------
let toastTimer;
app.toast = (msg) => {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
};
let audio = null;
app.sound = (kind) => {
  if (!app.ui.sound) return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime, len = kind === 'click' ? 0.014 : 0.03;
    const buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    const src = audio.createBufferSource(); src.buffer = buf;
    const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'click' ? 3600 : 1700; f.Q.value = 1.4;
    const gain = audio.createGain(); gain.gain.setValueAtTime(kind === 'click' ? 0.5 : 0.7, t);
    src.connect(f).connect(gain).connect(audio.destination);
    src.start(t);
  } catch { /* audio not available */ }
};

// ---------- drag and drop from the trays ----------
app.dnd = {
  start(e, payload, canvas, el) {
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let ghost = null;
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 5) {
        ghost = h('div', { class: 'ghost' + (canvas ? '' : ' text') });
        if (canvas) { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); ghost.append(c); }
        else ghost.textContent = payload.label;
        document.body.append(ghost);
        document.body.classList.add('dragging');
      }
      if (ghost) {
        ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
        ghost.classList.toggle('ok', stage.dragOver(payload, ev));
      }
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key);
      document.body.classList.remove('dragging');
      if (ghost) { ghost.remove(); stage.dropAt(payload, ev); }
      else payload.click?.();
    };
    const key = (ev) => { if (ev.key === 'Escape' && ghost) { ghost.remove(); ghost = null; stage.dragCancel(); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key);
  },
};

// ---------- modals ----------
function modal(title, ...body) {
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } });
  const close = () => { back.remove(); window.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  window.addEventListener('keydown', esc);
  back.append(h('div', { class: 'modal', role: 'dialog', 'aria-label': title },
    h('div', { class: 'row' }, h('h2', {}, title), h('button', { class: 'btn close', onclick: () => close() }, 'Close')), ...body));
  $('modal-root').append(back);
  return close;
}

function snapshot(d, size = 360, { span = 56, background = true, lume = false, live = false, side = 'front' } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const s = size / span;
  const time = watchTime({ pose: !live, chrono: app.ui.chrono, gmtOffset: d.comp.gmtOffset });
  const mv = { t: app.ui.mv.t, phi: app.ui.mv.phi, ratchet: app.ui.mv.ratchet, blur: 0 };
  time.power = app.ui.mv.wind;
  renderWatch(ctx, d, { s, cx: size / 2, cy: size / 2, w: size, h: size, env: { time, assets, design: d, mv }, background, lume: lume && side === 'front', side });
  return c;
}

async function openDesigns() {
  const list = h('div', { class: 'design-list' });
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = fileIn.files[0]; fileIn.value = '';
    if (!f) return;
    try {
      const { design, skipped } = await readDesignFile(f);
      app.loadDesign(design); close();
      app.toast(skipped ? `Design opened. ${skipped} picture${skipped > 1 ? 's' : ''} in it couldn't be used and ${skipped > 1 ? 'were' : 'was'} left out.` : 'Design opened.');
    } catch (e) { app.toast(e.message); }
  } });
  const render = async () => {
    const all = await listDesigns().catch(() => []);
    list.replaceChildren(...(all.length ? all.map((r) => h('div', { class: 'design-card' },
      h('img', { src: r.thumb, alt: r.name, onclick: () => { app.loadDesign(r.design); close(); } }),
      h('div', { class: 'meta' }, h('b', {}, r.name), h('small', {}, new Date(r.updated).toLocaleString())),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => { app.loadDesign(r.design); close(); } }, 'Open'),
        h('button', { class: 'btn small danger', onclick: async () => { if (confirm(`Delete "${r.name}" from this browser?`)) { await deleteDesign(r.id); render(); } } }, 'Delete'))))
      : [h('p', { class: 'empty' }, 'No saved designs yet.')]));
  };
  const close = modal('Your designs',
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: async () => { await saveNow(); render(); } }, 'Save current design'),
      h('button', { class: 'btn', onclick: async () => download(await designFile(store.design), `${fileName()}.watch.json`) }, 'Download design file'),
      h('button', { class: 'btn', onclick: () => fileIn.click() }, 'Open design file…'), fileIn),
    h('p', { class: 'note' }, 'Saved designs stay in this browser. A design file includes your uploaded pictures, so you can move it to another computer.'),
    list);
  render();
}
async function saveNow() {
  const thumb = snapshot(store.design, 320).toDataURL('image/jpeg', 0.86);
  const rec = await saveDesign(store.design, thumb);
  if (store.design.id !== rec.id) store.change((d) => { d.id = rec.id; }, 'meta');
  app.toast(`Saved "${rec.name}".`);
}
const fileName = () => (store.design.name || 'watch').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'watch';

async function openShare() {
  const code = await encodeShare(store.design);
  const url = `${location.origin}${location.pathname}#d=${code}`;
  const input = h('input', { class: 'text', value: url, readonly: true, onfocus: () => input.select() });
  const hasImages = !!store.design.dial.image || store.design.items.some((i) => i.kind === 'image');
  modal('Share this design', input,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => {
      try { await navigator.clipboard.writeText(url); app.toast('Link copied.'); } catch { input.select(); app.toast('Press Ctrl+C to copy.'); }
    } }, 'Copy link')),
    h('p', { class: 'note' }, 'Anyone opening this link sees this exact watch. ' + (hasImages ? 'Uploaded pictures are too big for a link, so they are left out. Use a design file (under Designs) to share them.' : '')));
}

function openExport() {
  const size = h('select', { class: 'select' }, [[1600, '1600 px'], [2400, '2400 px'], [3600, '3600 px']].map(([v, l]) => h('option', { value: v }, l)));
  size.value = '2400';
  const framing = h('select', { class: 'select' }, h('option', { value: '58' }, 'Watch head'), h('option', { value: '78' }, 'With more bracelet'), h('option', { value: '40' }, 'Close-up of the dial'));
  const bg = h('select', { class: 'select' }, h('option', { value: 'light' }, 'Light studio'), h('option', { value: 'dark' }, 'Dark studio'), h('option', { value: 'none' }, 'Transparent'));
  const mode = h('select', { class: 'select' }, h('option', { value: 'pose' }, 'Hands at 10:10'), h('option', { value: 'live' }, 'Current time'), h('option', { value: 'lume' }, 'Lights off (lume)'));
  const side = h('select', { class: 'select' }, h('option', { value: 'front' }, 'Dial'), h('option', { value: 'back' }, 'Caseback'));
  side.value = app.ui.side;
  const close = modal('Export a picture',
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Size'), size),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Framing'), framing),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Background'), bg),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Side'), side),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Hands'), mode),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => {
      const c = snapshot(store.design, +size.value, { span: +framing.value, background: bg.value === 'none' ? false : bg.value, lume: mode.value === 'lume', live: mode.value === 'live', side: side.value });
      c.toBlob((blob) => { download(blob, `${fileName()}.png`); app.toast('Picture saved.'); close(); }, 'image/png');
    } }, 'Download PNG')));
}

// ---------- top bar ----------
$('btn-undo').onclick = () => store.undo();
$('btn-redo').onclick = () => store.redo();
$('btn-random').onclick = () => app.randomise();
$('btn-designs').onclick = openDesigns;
$('btn-share').onclick = openShare;
$('btn-export').onclick = openExport;
const setPose = (v) => { app.ui.pose = v; $('btn-pose').classList.toggle('on', v); stage.invalidate(); };
const setLume = (v) => { app.ui.lume = v; $('btn-lume').classList.toggle('on', v); document.querySelector('.stage').classList.toggle('dark', v); stage.invalidate(); };
$('btn-pose').onclick = () => setPose(!app.ui.pose);
$('btn-lume').onclick = () => setLume(!app.ui.lume);
$('btn-sound').onclick = () => { app.ui.sound = !app.ui.sound; $('btn-sound').classList.toggle('on', app.ui.sound); };
$('zoom-in').onclick = () => stage.zoom(1.25);
$('zoom-out').onclick = () => stage.zoom(0.8);
$('zoom-fit').onclick = () => stage.fit();
document.querySelector('[data-view="3d"]').onclick = () => app.toast('The 3D view arrives in milestone 2.');
$('design-name').addEventListener('input', (e) => { store.begin(); store.change((d) => { d.name = e.target.value; }); });
$('design-name').addEventListener('change', () => store.end());

// ---------- keyboard ----------
window.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); store.redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); return; }
  if (typing) return;
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); app.duplicateSelection(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); app.deleteSelection(); return; }
  if (e.key === 'Escape') { app.select(null); return; }
  if (e.key === 'l' || e.key === 'L') { setLume(!app.ui.lume); return; }
  if (e.key === 'p' || e.key === 'P') { setPose(!app.ui.pose); return; }
  if (e.key === 'f' || e.key === 'F') { app.turnTo(app.ui.side === 'front' ? 'back' : 'front'); return; }
  const sel = app.ui.selection;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (sel?.type === 'item' && arrows[e.key]) {
    e.preventDefault();
    const step = e.shiftKey ? 1 : 0.1, [dx, dy] = arrows[e.key];
    store.change((d) => { const it = d.items.find((i) => i.id === sel.id); if (it) { it.x = +(it.x + dx * step).toFixed(2); it.y = +(it.y + dy * step).toFixed(2); } });
  }
});

// ---------- fonts: re-render once each typeface arrives ----------
const fontsArrived = debounce(() => { app.fontsVersion++; stage.invalidate(); tray?.refresh(); }, 150);
for (const [family] of C.FONTS) for (const w of [400, 600, 700]) document.fonts.load(`${w} 20px "${family}"`).then(fontsArrived, () => {});
document.fonts.load('italic 500 20px "Cormorant Garamond"').then(fontsArrived, () => {});

// ---------- start ----------
async function start() {
  let initial = null;
  if (location.hash.startsWith('#d=')) {
    try { initial = await decodeShare(location.hash.slice(3)); app.toast('Opened a shared design.'); } catch (e) { app.toast(/too big/.test(e.message) ? e.message : 'That share link looks broken.'); }
    history.replaceState(null, '', location.pathname);
  }
  initial ??= await loadCurrent();
  if (initial) { const d = normalise(initial); store.load(d); await loadAssetsFor(d); }
  showTab(app.ui.tab);
  refreshInspector(true);
  updateWarnings();
  $('design-name').value = store.design.name || '';
  $('btn-undo').disabled = !store.canUndo;
  $('btn-redo').disabled = !store.canRedo;
}
start();
// pasting a share link into an open tab changes only the hash, so listen for it
window.addEventListener('hashchange', async () => {
  if (!location.hash.startsWith('#d=')) return;
  try { app.loadDesign(await decodeShare(location.hash.slice(3))); app.toast('Opened a shared design.'); } catch (e) { app.toast(/too big/.test(e.message) ? e.message : 'That share link looks broken.'); }
  history.replaceState(null, '', location.pathname);
});
window.__app = app; // handy for poking around in the browser console
