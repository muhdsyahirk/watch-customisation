// The left-hand parts trays (one per category) and the right-hand inspector.
// Tray tiles are real renders of your watch with that option swapped in;
// drag them onto the watch, or click to apply.

import { h, uid, setPath, getPath, angleOf, inkFor } from '../util.js';
import * as C from '../catalog.js';
import { createControls } from './controls.js';
import { thumbCanvas, renderThumb, renderMarkerThumb, FRAMES } from './thumbs.js';
import { addImageFile, assets } from '../storage.js';
import { METALS, LUME } from '../materials.js';
import { fitBezel, insertAllowed, hasInsert } from '../geometry.js';

export const TABS = [
  ['presets', 'Presets'],
  ['case', 'Case'],
  ['bezel', 'Bezel'],
  ['dial', 'Dial'],
  ['markers', 'Markers'],
  ['hands', 'Hands'],
  ['text', 'Text & logo'],
  ['comp', 'Complications'],
  ['movement', 'Movement'],
  ['crystal', 'Crystal'],
  ['bracelet', 'Bracelet'],
];

const variant = (d, fn) => { const x = structuredClone(d); fn(x); return x; };
const section = (title, ...kids) => h('section', { class: 'tray-section' }, title ? h('h3', {}, title) : null, ...kids);
const note = (text) => h('p', { class: 'note' }, text);

/** A grid of rendered option tiles. */
function tiles(app, options, { frame = FRAMES.head, cols = 3, make, isOn, isHidden, apply, label = (o) => o[1], payloadKind = 'apply', marker }) {
  const grid = h('div', { class: `tiles cols-${cols}` });
  const size = cols === 2 ? 136 : 90;
  const entries = options.map((opt) => {
    const c = thumbCanvas(size);
    const tile = h('button', { type: 'button', class: 'tile', title: label(opt) }, c, h('span', {}, label(opt)));
    const payload = payloadKind === 'marker'
      ? { kind: 'marker', label: label(opt), make: (prev) => marker(opt, prev), click: () => apply(opt) }
      : { kind: 'apply', label: label(opt), apply: () => apply(opt), click: () => apply(opt) };
    tile.addEventListener('pointerdown', (e) => app.dnd.start(e, payload, c));
    grid.append(tile);
    return { opt, c, tile };
  });
  const refresh = () => {
    const d = app.store.design;
    for (const e of entries) {
      e.tile.classList.toggle('on', !!isOn?.(d, e.opt));
      e.tile.hidden = !!isHidden?.(d, e.opt);
      if (make && !e.tile.hidden) renderThumb(e.c, make(d, e.opt), frame);
    }
  };
  grid.refresh = refresh;
  refresh();
  return grid;
}

// ---------- marker helpers ----------
function markerDefaults(d, sel) {
  const ref = (sel?.type === 'slot' && d.slots[sel.i]?.type !== 'none' && d.slots[sel.i]) || d.slots.find((s) => s.type !== 'none') || C.slot('baton');
  return { metal: ref.metal, color: ref.color, lume: ref.lume, size: ref.size, finish: ref.finish };
}
function newMarker(d, type, prev, sel) {
  const def = markerDefaults(d, sel);
  const info = C.markerInfo(type);
  const keepFinish = prev && prev.type !== 'none' ? prev : def;
  return C.slot(type, {
    metal: keepFinish.metal, color: keepFinish.color, size: keepFinish.size || 1,
    finish: type === 'stick' || type === 'dot' || type === 'roman' ? (keepFinish.finish === 'applied' && type !== 'roman' ? 'printed' : info.finish) : info.finish,
    lume: info.lume ? true : type === 'dot' || type === 'arabic' ? !!keepFinish.lume && keepFinish.finish === 'printed' : false,
  });
}

/** Day window position; only shown when the watch has a day window. */
function dayPosField(K) {
  const f = K.field('Day position', K.segmented('comp.dayPos', C.DAY_POS));
  K.reg((d) => { f.hidden = d.comp.date !== 'day-date'; });
  return f;
}

const LAYOUTS = [
  ['same', 'All the same', (d, m) => d.slots.map(() => structuredClone(m))],
  ['diver', 'Diver', (d, m) => C.slots({ 0: 'triangle', 3: 'lume-bar', 6: 'lume-bar', 9: 'lume-bar', rest: 'circle-lume' }, { metal: m.metal })],
  ['explorer', 'Explorer', (d, m) => C.slots({ 0: 'triangle', 3: { type: 'arabic', lume: true }, 6: { type: 'arabic', lume: true }, 9: { type: 'arabic', lume: true }, rest: 'baton' }, { metal: m.metal })],
  ['california', 'California', (d, m) => C.slots({ 0: 'triangle', 10: 'roman', 11: 'roman', 1: 'roman', 2: 'roman', 3: 'baton', 9: 'baton', rest: { type: 'arabic', finish: 'printed' } }, { metal: m.metal, color: m.color, lume: true, finish: 'printed' })],
  ['quarters', 'Numerals at quarters', (d, m) => C.slots({ 0: 'arabic', 3: 'arabic', 6: 'arabic', 9: 'arabic', rest: m.type === 'none' ? 'baton' : m.type }, { metal: m.metal, color: m.color, finish: m.finish })],
  ['roman', 'Roman ring', (d, m) => C.slots({ rest: 'roman' }, { color: m.color, finish: 'printed', orient: 'radial' })],
  ['clear', 'Clear all', () => C.slots({ rest: 'none' })],
];

// ---------- the trays ----------
const BUILD = {
  presets(app, K) {
    const grid = tiles(app, C.PRESET_LIST, {
      cols: 2, frame: FRAMES.watch,
      make: (d, [id]) => C.PRESETS[id],
      apply: ([id]) => app.loadDesign(C.PRESETS[id], { fresh: true }),
    });
    return [
      note('Start from a preset, then make it yours. Drag a tile onto the watch or click it.'),
      grid,
      section('', h('button', { class: 'btn wide', onclick: () => app.randomise() }, 'Surprise me (random watch)')),
    ];
  },

  case(app, K) {
    const grid = tiles(app, C.CASES, {
      make: (d, [id]) => variant(d, (x) => { x.case.shape = id; fitBezel(x); }),
      isOn: (d, [id]) => d.case.shape === id,
      apply: ([id]) => app.store.change((d) => { d.case.shape = id; fitBezel(d); }),
    });
    return [
      section('Shape', grid),
      section('Size',
        K.field('Case size', K.slider('case.size', { min: 28, max: 48, step: 0.5, unit: ' mm' })),
        K.field('Lug width', K.slider('case.lugWidth', { min: 14, max: 26, step: 1, unit: ' mm' }))),
      section('Material', K.metals('case.material', C.MATERIALS), K.field('Finish', K.segmented('case.finish', C.CASE_FINISHES))),
      section('Crown',
        K.field('Style', K.segmented('case.crown', C.CROWNS)),
        K.field('Position', K.segmented('case.crownAt', [[3, "3 o'clock"], [4, "4 o'clock"]], { onPick: (v) => app.store.change((d) => { d.case.crownAt = +v; }) })),
        K.toggle('case.crownGuards', 'Crown guards')),
    ];
  },

  bezel(app, K) {
    const grid = tiles(app, C.BEZELS, {
      make: (d, [id]) => variant(d, (x) => { x.bezel.type = id; x.bezel.rotation = 0; }),
      isOn: (d, [id]) => d.bezel.type === id,
      // bezels with an insert need a round bezel opening
      isHidden: (d, [id]) => hasInsert(id) && !insertAllowed(d.case.shape),
      apply: ([id]) => app.store.change((d) => { if (hasInsert(id) && !insertAllowed(d.case.shape)) return; d.bezel.type = id; if (id === 'tachymeter') d.bezel.rotation = 0; }),
    });
    const shapeNote = note('');
    K.reg((d) => {
      shapeNote.textContent = insertAllowed(d.case.shape)
        ? 'Drag the bezel on the watch to turn it. Dive bezels only turn anticlockwise. The tachymeter is a fixed scale.'
        : 'This case shape has a shaped bezel, so it takes a thin, polished or fluted one. Pick a round case for dive, GMT and other turning bezels.';
    });
    const insertOnly = (el) => { K.reg((d) => { el.hidden = !hasInsert(d.bezel.type); }); return el; };
    const turnOnly = (el) => { K.reg((d) => { el.hidden = !hasInsert(d.bezel.type) || d.bezel.type === 'tachymeter'; }); return el; };
    return [
      section('Type', grid, shapeNote),
      insertOnly(section('Insert',
        K.field('Material', K.segmented('bezel.material', C.INSERT_MATERIALS)),
        K.field('Colour', K.swatches('bezel.insert', C.INSERT_COLORS)),
        K.field('Second half', K.swatches('bezel.insert2', C.INSERT_COLORS), { hint: 'GMT bezels' }),
        K.field('First 15 minutes', K.swatches('bezel.accent', C.INSERT_COLORS, { none: true })),
        K.field('Numerals', K.swatches('bezel.numerals', C.INK_COLORS)),
        K.field('Font', K.select('bezel.font', C.FONTS.map(([f]) => [f, f]), { fontPreview: true })),
        K.field('Lume pip', K.segmented('bezel.pip', C.PIPS)))),
      section('Ring',
        turnOnly(K.field('Grip', K.segmented('bezel.rim', C.RIMS))),
        turnOnly(K.field('Clicks per turn', K.segmented('bezel.clicks', [[60, '60'], [120, '120']], { onPick: (v) => app.store.change((d) => { d.bezel.clicks = +v; }) }))),
        K.field('Screws', K.segmented('bezel.screws', [[0, 'None'], [4, '4'], [6, '6'], [8, '8']], { onPick: (v) => app.store.change((d) => { d.bezel.screws = +v; }) })),
        turnOnly(h('button', { class: 'btn', onclick: () => app.store.change((d) => { d.bezel.rotation = 0; }) }, 'Reset bezel position'))),
    ];
  },

  dial(app, K) {
    const tex = tiles(app, C.TEXTURES, {
      frame: FRAMES.dialEdge,
      make: (d, [id]) => variant(d, (x) => { x.dial.texture = id; x.items = []; x.slots = C.slots({ rest: 'none' }); x.comp.date = 'none'; x.comp.chrono = 'none'; x.comp.smallSeconds = 'none'; x.comp.moon = 'none'; x.comp.power = 'none'; }),
      isOn: (d, [id]) => d.dial.texture === id,
      apply: ([id]) => app.store.change((d) => { d.dial.texture = id; }),
    });
    const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      try { const { id } = await addImageFile(f); app.store.change((d) => { d.dial.image = id; d.dial.imageScale = 1; d.dial.imageX = 0; d.dial.imageY = 0; }); }
      catch (e) { app.toast(e.message); }
    } });
    const imageControls = h('div', { class: 'stack' });
    const syncImage = K.reg((d) => {
      imageControls.hidden = !d.dial.image;
    });
    imageControls.append(
      K.field('Zoom', K.slider('dial.imageScale', { min: 0.3, max: 4, step: 0.01, format: (v) => `${Math.round(v * 100)}%` })),
      K.field('Move left/right', K.slider('dial.imageX', { min: -20, max: 20, step: 0.1, unit: ' mm' })),
      K.field('Move up/down', K.slider('dial.imageY', { min: -20, max: 20, step: 0.1, unit: ' mm' })),
      K.field('Opacity', K.slider('dial.imageOpacity', { min: 0.05, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%` })),
      K.field('Blend', K.segmented('dial.imageBlend', [['source-over', 'Normal'], ['multiply', 'Multiply'], ['overlay', 'Overlay'], ['screen', 'Screen']])),
      K.toggle('dial.imageLit', 'Light it like the dial'),
      h('button', { class: 'btn', onclick: () => app.store.change((d) => { d.dial.image = null; }) }, 'Remove picture'),
    );
    return [
      section('Colour', K.swatches('dial.color', C.DIAL_COLORS), K.field('Gradient edge', K.swatches('dial.color2', ['#000000', ...C.DIAL_COLORS.slice(0, 10)]), { hint: 'fumé & stripes' })),
      section('Finish', tex),
      section('Art on the dial',
        note('Put your own picture on the dial. It stays in this browser and isn\'t uploaded anywhere.'),
        h('button', { class: 'btn wide', onclick: () => fileIn.click() }, 'Choose a picture…'), fileIn, imageControls),
      section('Style',
        K.segmented('dial.style', [['solid', 'Solid'], ['skeleton', 'Skeleton'], ['open-heart', 'Open heart']], { onPick: (v) => v === 'solid' ? app.store.change((d) => { d.dial.style = v; }) : app.toast('Skeleton and open-heart dials arrive in milestone 3, with a moving movement.') })),
      section('Minute track',
        K.field('Style', K.select('track.style', C.TRACKS)),
        K.field('Colour', K.swatches('track.color', C.INK_COLORS))),
      section('Rehaut (inner ring)',
        K.field('Style', K.segmented('rehaut.style', C.REHAUTS)),
        K.field('Colour', K.swatches('rehaut.color', C.DIAL_COLORS.slice(0, 12), { none: true }), { hint: 'none = match dial' }),
        K.field('Engraved text', K.text('rehaut.text', { maxlength: 24 }))),
    ];
  },

  markers(app, K) {
    const d0 = app.store.design;
    const grid = h('div', { class: 'tiles cols-3' });
    const entries = C.MARKERS.map((m) => {
      const c = thumbCanvas(90);
      const tile = h('button', { type: 'button', class: 'tile', title: m.name }, c, h('span', {}, m.name));
      const make = (prev) => newMarker(app.store.design, m.id, prev, app.ui.selection);
      const payload = {
        kind: 'marker', label: m.name, make,
        click: () => {
          const sel = app.ui.selection;
          if (sel?.type === 'slot') app.store.change((d) => { d.slots[sel.i] = make(d.slots[sel.i]); });
          else app.store.change((d) => { d.slots = d.slots.map((s) => make(s)); });
        },
      };
      tile.addEventListener('pointerdown', (e) => app.dnd.start(e, payload, c));
      grid.append(tile);
      return { m, c, tile };
    });
    grid.refresh = () => {
      const d = app.store.design;
      const sel = app.ui.selection;
      for (const e of entries) {
        renderMarkerThumb(e.c, d, newMarker(d, e.m.id, null, sel), 3);
        e.tile.classList.toggle('on', sel?.type === 'slot' && d.slots[sel.i]?.type === e.m.id);
      }
    };
    grid.refresh();
    const allSet = (key) => (v) => app.store.change((d) => { for (const s of d.slots) s[key] = v; for (const it of d.items) if (it.kind === 'marker') it[key] = v; });
    const layouts = h('div', { class: 'chips' }, LAYOUTS.map(([id, name, fn]) => h('button', {
      class: 'chip', onclick: () => app.store.change((d) => {
        const sel = app.ui.selection;
        const ref = (sel?.type === 'slot' && d.slots[sel.i]) || d.slots.find((s) => s.type !== 'none') || C.slot('baton');
        d.slots = fn(d, ref);
      }),
    }, name)));
    return [
      note('Drag a marker onto any hour, or click to use it everywhere (or on the selected hour). Hold Shift while dropping to place it anywhere. Drag a marker off the dial to remove it.'),
      grid,
      section('Quick layouts', layouts),
      section('All markers',
        K.field('Finish', K.segmented('slots.0.finish', C.MARKER_FINISHES, { onPick: allSet('finish') })),
        K.field('Metal', K.metals('slots.0.metal', C.MATERIALS, { onPick: allSet('metal') })),
        K.field('Print colour', K.swatches('slots.0.color', C.INK_COLORS, { onPick: allSet('color') })),
        K.toggle('slots.0.lume', 'Lume', { onPick: allSet('lume') }),
        K.field('Size', K.slider('slots.0.size', { min: 0.5, max: 1.6, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, onLive: (d, v) => { for (const s of d.slots) s.size = v; } }))),
      section('Lume colour', K.segmented('lume.color', C.LUME_COLORS)),
    ];
  },

  hands(app, K) {
    const grid = tiles(app, C.HANDS, {
      frame: FRAMES.dial,
      make: (d, [id]) => variant(d, (x) => { x.hands.style = id; }),
      isOn: (d, [id]) => d.hands.style === id,
      apply: ([id]) => app.store.change((d) => { d.hands.style = id; }),
    });
    return [
      section('Style', grid),
      section('Finish',
        K.segmented('hands.finish', C.HAND_FINISHES),
        K.field('Metal', K.metals('hands.metal', C.HAND_METALS)),
        K.field('Paint', K.swatches('hands.paint', C.INK_COLORS), { hint: 'painted hands' }),
        K.toggle('hands.lume', 'Lume')),
      section('Seconds hand',
        K.field('Style', K.segmented('hands.seconds', C.SECONDS)),
        K.field('Colour', K.swatches('hands.secondsColor', C.INK_COLORS)),
        K.field('Tip colour', K.swatches('hands.secondsTip', C.INK_COLORS, { none: true }))),
      section('GMT hand',
        K.toggle('comp.gmt', 'Show a 24-hour GMT hand'),
        K.field('Colour', K.swatches('hands.gmtColor', C.INK_COLORS)),
        K.field('Second time zone', K.slider('comp.gmtOffset', { min: -12, max: 12, step: 1, format: (v) => `${v >= 0 ? '+' : ''}${v} h` }))),
      section('Lume colour', K.segmented('lume.color', C.LUME_COLORS)),
    ];
  },

  text(app, K) {
    const place = (spec) => (x, y) => {
      const id = uid();
      app.store.change((d) => { d.items.push(C.textItem(spec.text, { color: inkFor(d.dial.color), ...spec, id, x: +x.toFixed(2), y: +y.toFixed(2) })); });
      return id;
    };
    const chip = (label, spec) => {
      const b = h('button', { class: 'drag-chip', style: { fontFamily: `"${spec.font || 'Montserrat'}"` } }, label);
      const payload = { kind: 'place', label, place: place(spec), click: () => { const id = place(spec)(0, spec.y ?? 5); app.select({ type: 'item', id }, true); } };
      b.addEventListener('pointerdown', (e) => app.dnd.start(e, payload, null, b));
      return b;
    };
    const fileIn = h('input', { type: 'file', accept: 'image/png,image/svg+xml,image/webp,image/jpeg', hidden: true, onchange: async () => {
      const f = fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      try {
        const { id: asset, img } = await addImageFile(f);
        const id = uid();
        app.store.change((d) => { d.items.push({ id, kind: 'image', asset, x: 0, y: -6.5, width: 8, rot: 0, finish: 'original', color: '#f2f1ec', metal: 'steel', opacity: 1 }); });
        app.select({ type: 'item', id }, true);
      } catch (e) { app.toast(e.message); }
    } });
    return [
      note('Drag onto the dial, or click to add. Then drag it into place and style it on the right.'),
      section('Logo', h('div', { class: 'chips' },
        chip('Logo (applied metal)', { text: 'CLAUDELIER', font: 'Cinzel', weight: 700, size: 1.3, spacing: 0.18, finish: 'applied', y: -6.8 }),
        chip('Script logo', { text: 'Claudelier', font: 'Pinyon Script', weight: 400, size: 1.9, spacing: 0, y: -6.5 }),
        chip('Your text', { text: 'YOUR TEXT', size: 1.1, y: 5 })),
        h('button', { class: 'btn wide', onclick: () => fileIn.click() }, 'Upload a logo image…'), fileIn,
        note('PNG or SVG with a transparent background works best. Images stay in this browser.')),
      section('Dial writing', h('div', { class: 'chips' },
        ['AUTOMATIC', 'SELF-WINDING', 'CHRONOMETER', '200 m / 660 ft', '300m = 1000ft', "DIVER'S 200m", '25 JEWELS', 'GMT', 'WATER RESISTANT', 'OFFICIALLY CERTIFIED', 'TITANIUM', 'HAND MADE']
          .map((t) => chip(t, { text: t, size: 0.95, spacing: 0.14, y: 5.5 })))),
      section('Curved text', h('div', { class: 'chips' },
        chip('Along the top', { text: 'CURVED TEXT', size: 0.9, spacing: 0.2, y: -10.5, arc: 10.5 }),
        chip('Along the bottom', { text: 'CURVED TEXT', size: 0.9, spacing: 0.2, y: 10.5, arc: -10.5 }))),
    ];
  },

  comp(app, K) {
    // the style rows only matter once the complication is on
    const when = (path, el) => { K.reg((d) => { el.hidden = getPath(d, path) === 'none'; }); return el; };
    return [
      section('Date',
        K.segmented('comp.date', C.DATES),
        when('comp.date', h('div', { class: 'stack' },
          K.field('Date position', K.segmented('comp.datePos', C.DATE_POS)),
          dayPosField(K),
          note('Or drag the window on the watch: it snaps to these spots. Hold Shift to put it anywhere.'),
          K.field('Wheel', K.segmented('comp.dateWheel', [['white', 'White'], ['black', 'Black']])),
          K.toggle('comp.dateFrame', 'Polished frame'),
          K.field('Font', K.select('comp.dateFont', C.FONTS.map(([f]) => [f, f]), { fontPreview: true }))))),
      section('Chronograph',
        K.field('Layout', K.select('comp.chrono', C.CHRONOS)),
        K.field('Subdial colour', K.swatches('comp.subColor', C.DIAL_COLORS.slice(0, 14), { none: true }), { hint: 'none = match dial' }),
        note('Click the top pusher to start/stop, the bottom one to reset.')),
      section('Small seconds',
        K.segmented('comp.smallSeconds', C.SMALL_SECONDS),
        when('comp.smallSeconds', K.field('Style', K.segmented('comp.secondsStyle', C.SECONDS_STYLES)))),
      section('Moon phase',
        K.segmented('comp.moon', C.MOONS),
        when('comp.moon', K.field('Style', K.segmented('comp.moonStyle', C.MOON_STYLES))),
        note('Shows tonight\'s real moon.')),
      section('Power reserve',
        K.segmented('comp.power', C.POWERS),
        when('comp.power', K.field('Style', K.segmented('comp.powerStyle', C.POWER_STYLES)))),
      section('GMT', K.toggle('comp.gmt', 'GMT hand'), note('Style it under Hands.')),
    ];
  },

  movement(app, K) {
    const open = tiles(app, C.OPENINGS, {
      make: (d, [id]) => variant(d, (x) => { x.movement.open = id; }),
      isOn: (d, [id]) => d.movement.open === id,
      apply: ([id]) => app.store.change((d) => { d.movement.open = id; }),
    });
    const auto = (el) => { K.reg((d) => { el.hidden = d.movement.winding === 'manual'; }); return el; };
    const turn = h('button', { class: 'btn wide', onclick: () => app.turnTo(app.ui.side === 'front' ? 'back' : 'front') });
    const slowIn = h('input', { type: 'checkbox', onchange: () => { app.ui.slow = slowIn.checked; } });
    const slow = h('label', { class: 'toggle' }, slowIn, h('span', { class: 'toggle-track' }), h('span', {}, 'Slow motion (one tenth speed)'));
    K.reg(() => {
      turn.textContent = app.ui.side === 'front' ? 'Turn the watch over (F)' : 'Back to the dial (F)';
      slowIn.checked = app.ui.slow;
    });
    return [
      section('Opening', open,
        K.field('Balance at', K.segmented('movement.balanceAt', C.BALANCE_POS)),
        note('An open heart cuts a window over the balance wheel. A skeleton cuts the dial away inside the hour ring, so subdials and windows float over the movement.')),
      section('Calibre',
        K.field('Winding', K.segmented('movement.winding', C.WINDINGS)),
        K.field('Beat rate', K.segmented('movement.bph', C.BEAT_RATES), { hint: 'vph' }),
        note('Faster movements tick more smoothly: 28,800 vph is 8 beats a second. The seconds hand follows it.')),
      section('Finishing',
        K.field('Plates', K.segmented('movement.plates', C.PLATES)),
        K.field('Decoration', K.segmented('movement.deco', C.DECORATIONS)),
        K.field('Screws', K.segmented('movement.screws', C.SCREW_FINISHES)),
        auto(K.field('Rotor', K.segmented('movement.rotor', C.ROTORS)))),
      section('Caseback',
        K.segmented('movement.caseback', C.CASEBACKS),
        turn, slow,
        note('On the back, flick the rotor to wind the watch, or click the crown. The power reserve hand follows.')),
    ];
  },

  crystal(app, K) {
    const grid = tiles(app, C.CRYSTALS, {
      make: (d, [id]) => variant(d, (x) => { x.crystal.type = id; }),
      isOn: (d, [id]) => d.crystal.type === id,
      apply: ([id]) => app.store.change((d) => { d.crystal.type = id; }),
    });
    return [
      section('Shape', grid),
      section('Coating', K.segmented('crystal.ar', C.AR)),
      section('Cyclops', K.toggle('crystal.cyclops', 'Magnifier over the date')),
    ];
  },

  bracelet(app, K) {
    const grid = tiles(app, C.BRACELETS, {
      frame: FRAMES.bracelet,
      make: (d, [id]) => variant(d, (x) => { x.bracelet.type = id; }),
      isOn: (d, [id]) => d.bracelet.type === id,
      apply: ([id]) => app.store.change((d) => { d.bracelet.type = id; }),
    });
    return [
      section('Type', grid),
      section('Strap colours',
        K.field('Colour', K.swatches('bracelet.color', C.STRAP_COLORS)),
        K.field('NATO stripes', K.segmented('bracelet.stripes', C.NATO_STRIPES)),
        K.field('Stripe 2', K.swatches('bracelet.color2', C.STRAP_COLORS)),
        K.field('Stripe 3', K.swatches('bracelet.color3', C.STRAP_COLORS)),
        K.field('Leather', K.segmented('bracelet.texture', C.LEATHER_TEXTURES)),
        K.field('Stitching', K.swatches('bracelet.stitch', ['#e8e2d4', '#161618', '#a26a3d', '#c8382f', '#e3c34a', '#2f6fd0'])),
        K.field('Taper', K.slider('bracelet.taper', { min: 0, max: 0.4, step: 0.01, format: (v) => `${Math.round(v * 100)}%` }))),
      section('Metal bracelets',
        K.metals('bracelet.material', [['', 'Match case'], ...C.MATERIALS], { onPick: (v) => app.store.change((d) => { d.bracelet.material = v || null; }) })),
    ];
  },
};

export function buildTray(app, tab, number = '') {
  const K = createControls(app.store);
  const body = BUILD[tab](app, K);
  const root = h('div', { class: 'tray-body' }, body);
  // section headings count up from the tab's number: 01.1 Shape, 01.2 Size…
  root.style.setProperty('--no', `"${number}"`);
  const grids = [...root.querySelectorAll('.tiles')];
  root.refresh = () => grids.forEach((g) => g.refresh?.());
  root.controls = K;
  return root;
}

// ---------- inspector ----------
const HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

function markerFields(app, K, base) {
  const p = (k) => `${base}.${k}`;
  const d = app.store.design;
  const spec = getPath(d, base);
  const numeral = ['arabic', 'roman', 'breguet'].includes(spec.type);
  return [
    K.field('Type', K.select(p('type'), C.MARKERS.map((m) => [m.id, m.name]), {
      onPick: (v) => app.store.change((dd) => { const cur = getPath(dd, base); const next = newMarker(dd, v, cur, null); setPath(dd, base, { ...cur, ...next, ...(cur.kind ? { kind: cur.kind, id: cur.id, x: cur.x, y: cur.y, rot: cur.rot, value: cur.value } : {}) }); }),
    })),
    K.field('Finish', K.segmented(p('finish'), C.MARKER_FINISHES)),
    spec.finish === 'applied' ? K.field('Metal', K.metals(p('metal'), C.MATERIALS)) : K.field('Colour', K.swatches(p('color'), C.INK_COLORS)),
    K.toggle(p('lume'), 'Lume'),
    K.field('Size', K.slider(p('size'), { min: 0.4, max: 1.8, step: 0.01, format: (v) => `${Math.round(v * 100)}%` })),
    numeral ? K.field('Font', K.select(p('font'), [['', 'Default'], ...C.FONTS.map(([f]) => [f, f])], { fontPreview: true, onPick: (v) => K.set(p('font'), v || null) })) : null,
    numeral ? K.field('Orientation', K.segmented(p('orient'), C.ORIENTS)) : null,
  ];
}

export function buildInspector(app) {
  const K = createControls(app.store);
  const d = app.store.design, sel = app.ui.selection;
  const root = h('div', { class: 'insp-body' });
  root.controls = K;
  const add = (...xs) => root.append(...xs.flat().filter((x) => x != null && x !== false));

  if (sel?.type === 'slot') {
    const i = sel.i;
    const spec = d.slots[i];
    add(h('h2', {}, `Marker at ${HOURS[i]} o'clock`));
    if (!spec || spec.type === 'none') {
      add(note('Empty. Drag a marker here from the Markers tray, or pick one:'),
        K.field('Type', K.select(`slots.${i}.type`, C.MARKERS.map((m) => [m.id, m.name]), { onPick: (v) => app.store.change((dd) => { dd.slots[i] = newMarker(dd, v, null, null); }) })));
      return root;
    }
    add(...markerFields(app, K, `slots.${i}`).filter(Boolean));
    const copyTo = (which) => app.store.change((dd) => {
      const src = dd.slots[i];
      dd.slots.forEach((s, j) => { if (j !== i && which(j)) dd.slots[j] = structuredClone(src); });
    });
    add(h('div', { class: 'chips' },
      h('button', { class: 'chip', onclick: () => copyTo(() => true) }, 'Use on all hours'),
      h('button', { class: 'chip', onclick: () => copyTo((j) => j % 3 === 0) }, 'Use on 12, 3, 6, 9'),
      h('button', { class: 'chip', onclick: () => copyTo((j) => j % 3 !== 0) }, 'Use on the others'),
      h('button', { class: 'chip danger', onclick: () => app.store.change((dd) => { dd.slots[i] = C.slot('none'); }) }, 'Remove')));
    return root;
  }

  if (sel?.type === 'window') {
    const day = sel.which === 'day';
    add(h('h2', {}, day ? 'Day window' : 'Date window'),
      day ? K.field('Position', K.segmented('comp.dayPos', C.DAY_POS)) : K.field('Position', K.segmented('comp.datePos', C.DATE_POS)),
      note('Drag the window on the watch to move it. It snaps to these spots; hold Shift to put it anywhere.'),
      K.field('Wheel', K.segmented('comp.dateWheel', [['white', 'White'], ['black', 'Black']])),
      K.toggle('comp.dateFrame', 'Polished frame'),
      K.field('Font', K.select('comp.dateFont', C.FONTS.map(([f]) => [f, f]), { fontPreview: true })),
      h('div', { class: 'chips' },
        day ? h('button', { class: 'chip', onclick: () => app.store.change((dd) => { dd.comp.dayPos = 'beside'; }) }, 'Put it beside the date') : null,
        h('button', { class: 'chip danger', onclick: () => app.deleteSelection() }, day ? 'Remove the day' : 'Remove the date')));
    return root;
  }

  const it = sel?.type === 'item' && d.items.find((x) => x.id === sel.id);
  if (it) {
    const idx = d.items.indexOf(it), base = `items.${idx}`, p = (k) => `${base}.${k}`;
    const actions = h('div', { class: 'chips' },
      h('button', { class: 'chip', onclick: () => app.store.change((dd) => { dd.items[idx].x = 0; }) }, 'Centre'),
      h('button', { class: 'chip', onclick: () => app.duplicateSelection() }, 'Duplicate'),
      h('button', { class: 'chip', onclick: () => app.store.change((dd) => { const [x] = dd.items.splice(idx, 1); dd.items.push(x); }) }, 'Bring to front'),
      h('button', { class: 'chip danger', onclick: () => app.deleteSelection() }, 'Delete'));
    if (it.kind === 'text') {
      add(h('h2', {}, 'Text'),
        K.field('Text', K.text(p('text'), { maxlength: 60 })),
        K.field('Font', K.select(p('font'), C.FONTS.map(([f]) => [f, f]), { fontPreview: true })),
        K.field('Weight', K.segmented(p('weight'), [[300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semi'], [700, 'Bold']], { onPick: (v) => K.set(p('weight'), +v) })),
        K.toggle(p('italic'), 'Italic'),
        K.field('Size', K.slider(p('size'), { min: 0.4, max: 5, step: 0.05, unit: ' mm' })),
        K.field('Letter spacing', K.slider(p('spacing'), { min: -0.05, max: 0.8, step: 0.01 })),
        K.field('Curve', K.slider(p('arc'), { min: -16, max: 16, step: 0.1, format: (v) => (Math.abs(v) < 0.05 ? 'Straight' : `${v > 0 ? 'Top' : 'Bottom'} arc · ${Math.abs(v).toFixed(1)} mm`), onLive: (dd, v) => { setPath(dd, p('arc'), Math.abs(v) < 2.5 ? 0 : v); } })),
        K.field('Rotation', K.slider(p('rot'), { min: -180, max: 180, step: 0.5, unit: '°' })),
        K.field('Finish', K.segmented(p('finish'), [['printed', 'Printed'], ['applied', 'Applied metal']])),
        it.finish === 'applied' ? K.field('Metal', K.metals(p('metal'), C.MATERIALS)) : K.field('Colour', K.swatches(p('color'), C.INK_COLORS)),
        K.toggle(p('lume'), 'Lume-filled (glows in the dark)'),
        actions);
    } else if (it.kind === 'image') {
      add(h('h2', {}, 'Logo image'),
        K.field('Width', K.slider(p('width'), { min: 1, max: 30, step: 0.1, unit: ' mm' })),
        K.field('Rotation', K.slider(p('rot'), { min: -180, max: 180, step: 0.5, unit: '°' })),
        K.field('Finish', K.segmented(p('finish'), [['original', 'Original colours'], ['printed', 'Printed'], ['applied', 'Applied metal']])),
        it.finish === 'applied' ? K.field('Metal', K.metals(p('metal'), C.MATERIALS)) : it.finish === 'printed' ? K.field('Colour', K.swatches(p('color'), C.INK_COLORS)) : null,
        K.field('Opacity', K.slider(p('opacity'), { min: 0.05, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%` })),
        actions);
    } else if (it.kind === 'marker') {
      add(h('h2', {}, 'Free marker'), ...markerFields(app, K, base).filter(Boolean),
        K.field('Rotation', K.slider(p('rot'), { min: 0, max: 360, step: 0.5, unit: '°' })),
        h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => app.store.change((dd) => { const m = dd.items[idx]; m.rot = +angleOf(m.x, m.y).toFixed(1); }) }, 'Point at centre')),
        actions);
    }
    return root;
  }

  // nothing selected: a spec sheet
  add(h('h2', {}, 'Specification'));
  const name = (list, id) => (list.find((x) => x[0] === id || x.id === id) || [])[1] || id;
  const types = [...new Set(d.slots.map((s) => s.type).filter((t) => t !== 'none'))].map((t) => C.markerInfo(t).name);
  const comps = [d.comp.date !== 'none' && name(C.DATES, d.comp.date), d.comp.chrono !== 'none' && 'Chronograph', d.comp.smallSeconds !== 'none' && 'Small seconds',
    d.comp.moon !== 'none' && 'Moon phase', d.comp.power !== 'none' && 'Power reserve', d.comp.gmt && 'GMT'].filter(Boolean);
  const rows = [
    ['Case', `${d.case.size} mm ${name(C.CASES, d.case.shape).toLowerCase()}, ${METALS[d.case.material]?.name.toLowerCase()}`],
    ['Finish', name(C.CASE_FINISHES, d.case.finish)],
    ['Bezel', name(C.BEZELS, d.bezel.type)],
    ['Dial', `${name(C.TEXTURES, d.dial.texture)}${d.dial.image ? ' + picture' : ''}`],
    ['Markers', types.join(', ') || 'None'],
    ['Hands', `${name(C.HANDS, d.hands.style)}${d.hands.lume ? ', lumed' : ''}`],
    ['Lume', LUME[d.lume.color]?.name],
    ['Functions', comps.join(', ') || 'Time only'],
    ['Movement', `${name(C.WINDINGS, d.movement.winding)}, ${Number(d.movement.bph).toLocaleString('en')} vph${d.movement.open !== 'none' ? `, ${name(C.OPENINGS, d.movement.open).toLowerCase()}` : ''}`],
    ['Caseback', name(C.CASEBACKS, d.movement.caseback)],
    ['Crystal', name(C.CRYSTALS, d.crystal.type) + (d.crystal.cyclops ? ' + cyclops' : '')],
    ['Bracelet', name(C.BRACELETS, d.bracelet.type)],
    ['Lug width', `${d.case.lugWidth} mm`],
  ];
  add(h('dl', { class: 'spec' }, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
  add(h('div', { class: 'tips' },
    h('h3', {}, 'On the watch'),
    h('ul', {},
      h('li', {}, 'Click a marker or text to edit it. Drag to move it.'),
      h('li', {}, 'Drag the bezel to turn it.'),
      h('li', {}, 'Click the chronograph pushers to start, stop and reset.'),
      h('li', {}, 'Press F to turn the watch over. Flick the rotor or click the crown to wind it.'),
      h('li', {}, 'Scroll to zoom, drag the background to pan, double-click to fit.'),
      h('li', {}, 'Keys: Delete, arrows to nudge, Ctrl+Z / Ctrl+Y, Ctrl+D duplicate, L lume, P pose.'))));
  return root;
}
