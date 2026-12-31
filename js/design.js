// Turns any design (a saved one, a share link, a design file) into one the
// editor can safely draw: missing parts are filled in from the default, values
// of the wrong type are dropped, numbers are kept in sensible ranges, and
// JavaScript's hidden object labels (__proto__ and friends) are ignored.
// A broken or tampered design then can't crash the editor or freeze the tab.

import { uid, merge, isPlain, clamp } from './util.js';
import * as C from './catalog.js';
import { fitBezel } from './geometry.js';

const MARKER_IDS = new Set(C.MARKERS.map((m) => m.id));
const MAX_ITEMS = 120;

// [min, max] for numbers that set sizes; the same ranges the sliders use
const RANGES = {
  'case.size': [28, 48], 'case.lugWidth': [14, 26], 'case.crownAt': [3, 4],
  'bezel.screws': [0, 8], 'bezel.clicks': [60, 120],
  'dial.imageScale': [0.3, 4], 'dial.imageX': [-20, 20], 'dial.imageY': [-20, 20], 'dial.imageOpacity': [0.05, 1],
  'bracelet.taper': [0, 0.4], 'comp.gmtOffset': [-12, 12],
  'movement.bph': [18000, 36000],
  'comp.dateX': [-20, 20], 'comp.dateY': [-20, 20], 'comp.dayX': [-20, 20], 'comp.dayY': [-20, 20],
};
const ITEM_RANGES = {
  x: [-30, 30], y: [-30, 30], rot: [-360, 360], size: [0.2, 8], width: [0.5, 40],
  spacing: [-0.2, 2], arc: [-40, 40], opacity: [0, 1], weight: [100, 900], value: [0, 11],
};

const ITEM_BASE = {
  text: () => ({ ...C.textItem(''), lume: false }),
  image: () => ({ kind: 'image', asset: null, x: 0, y: 0, width: 8, rot: 0, finish: 'original', color: '#f2f1ec', metal: 'steel', opacity: 1 }),
  marker: () => ({ ...C.slot('baton'), kind: 'marker', x: 0, y: 0, rot: 0, value: 0 }),
};

function clampNumbers(obj, ranges) {
  for (const [path, [lo, hi]] of Object.entries(ranges)) {
    const keys = path.split('.'), last = keys.pop();
    const target = keys.reduce((o, k) => o?.[k], obj);
    if (target && typeof target[last] === 'number') target[last] = clamp(target[last], lo, hi);
  }
}

function cleanSlot(raw) {
  const s = merge(C.slot('none'), isPlain(raw) ? raw : {}, true);
  if (!MARKER_IDS.has(s.type)) s.type = 'none';
  s.size = clamp(s.size, 0.3, 2);
  return s;
}

function cleanItem(raw, fresh) {
  if (!isPlain(raw) || !ITEM_BASE[raw.kind]) return null;
  const it = merge(ITEM_BASE[raw.kind](), raw, true);
  it.kind = raw.kind;
  if (it.kind === 'marker' && !MARKER_IDS.has(it.type)) it.type = 'baton';
  clampNumbers(it, ITEM_RANGES);
  it.id = fresh || typeof raw.id !== 'string' || !raw.id ? uid() : raw.id.slice(0, 40);
  return it;
}

/** A design the editor can safely use. `fresh` gives every item a new id. */
export function cleanDesign(raw, { fresh = false } = {}) {
  const src = isPlain(raw) ? raw : {};
  const d = merge(C.DEFAULT_DESIGN, src, true);
  clampNumbers(d, RANGES);
  d.bezel.clicks = d.bezel.clicks < 90 ? 60 : 120;
  d.bezel.rotation = ((d.bezel.rotation % 360) + 360) % 360;
  d.case.crownAt = d.case.crownAt === 4 ? 4 : 3;
  // beat rates come in a few fixed steps; snap anything else to the nearest
  d.movement.bph = C.BEAT_RATES.map(([v]) => v).reduce((a, b) => (Math.abs(b - d.movement.bph) < Math.abs(a - d.movement.bph) ? b : a));
  fitBezel(d);
  const slots = Array.isArray(src.slots) ? src.slots : [];
  d.slots = Array.from({ length: 12 }, (_, i) => cleanSlot(slots[i]));
  const items = Array.isArray(src.items) ? src.items.slice(0, MAX_ITEMS) : [];
  d.items = items.map((it) => cleanItem(it, fresh)).filter(Boolean);
  // ids must be unique, or selecting one item would grab another
  const seen = new Set();
  for (const it of d.items) { if (seen.has(it.id)) it.id = uid(); seen.add(it.id); }
  if (fresh || typeof d.id !== 'string') delete d.id;
  return d;
}
