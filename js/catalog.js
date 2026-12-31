// Everything you can pick: parts, colours, fonts, and the starting presets.
// Add a new option here first, then teach the matching renderer to draw it.

import { merge, uid } from './util.js';

export const MATERIALS = [
  ['steel', 'Steel'], ['titanium', 'Titanium'], ['yellow-gold', 'Yellow gold'], ['rose-gold', 'Rose gold'],
  ['bronze', 'Bronze'], ['black-pvd', 'Black PVD'],
];
export const HAND_METALS = [...MATERIALS, ['blued', 'Blued steel']];

export const CASES = [
  ['round', 'Round'], ['cushion', 'Cushion'], ['tonneau', 'Tonneau'], ['square', 'Square'],
  ['rectangle', 'Rectangle'], ['hexagon', 'Hexagon'], ['octagon', 'Octagon integrated'],
  ['porthole', 'Porthole integrated'], ['round-integrated', 'Round integrated'],
];
export const CASE_FINISHES = [['mixed', 'Brushed + polished'], ['brushed', 'Brushed'], ['polished', 'Polished']];
export const CROWNS = [['screw', 'Screw-down'], ['standard', 'Fluted'], ['onion', 'Onion'], ['cabochon', 'Cabochon']];

export const BEZELS = [
  ['none', 'Thin / none'], ['polished', 'Polished'], ['fluted', 'Fluted'], ['dive', 'Dive (60 min)'],
  ['countdown', 'Countdown'], ['gmt', 'GMT 24 h'], ['twelve', '12 hour'], ['tachymeter', 'Tachymeter'], ['minimal', 'Minute ticks'],
];
export const RIMS = [['coin', 'Coin edge'], ['notched', 'Notched grip'], ['smooth', 'Smooth']];
export const INSERT_MATERIALS = [['ceramic', 'Ceramic (gloss)'], ['aluminium', 'Aluminium (matte)']];
export const PIPS = [['dot', 'Lume dot'], ['triangle', 'Lume triangle'], ['bar', 'Lume bar'], ['none', 'None']];

export const TEXTURES = [
  ['sunburst', 'Sunburst'], ['matte', 'Matte'], ['gloss', 'Gloss lacquer'], ['fume', 'Fumé gradient'],
  ['tapisserie', 'Tapisserie'], ['waffle', 'Waffle'], ['clous', 'Clous de Paris'], ['guilloche', 'Guilloché wave'],
  ['stripes', 'Horizontal stripes'], ['linen', 'Linen'], ['sector', 'Sector'], ['enamel', 'Enamel'],
  ['tropical', 'Tropical (aged)'], ['meteorite', 'Meteorite'],
];
export const TRACKS = [
  ['ticks', 'Minute ticks'], ['railroad', 'Railroad'], ['dots', 'Dots'], ['numbers', 'Minute numbers'],
  ['fifths', '1/5 seconds'], ['h24', '24-hour ring'], ['none', 'None'],
];
export const REHAUTS = [['plain', 'Plain'], ['ticks', 'Printed ticks'], ['engraved', 'Engraved text']];

export const MARKERS = [
  { id: 'baton', name: 'Baton', finish: 'applied', lume: true },
  { id: 'stick', name: 'Stick', finish: 'printed' },
  { id: 'prism', name: 'Prism', finish: 'applied' },
  { id: 'double-baton', name: 'Double baton', finish: 'applied', lume: true },
  { id: 'wedge', name: 'Wedge', finish: 'applied' },
  { id: 'dagger', name: 'Dagger', finish: 'applied' },
  { id: 'deltoid', name: 'Deltoid', finish: 'applied' },
  { id: 'diamond', name: 'Diamond cut', finish: 'applied' },
  { id: 'arrow', name: 'Arrow', finish: 'applied' },
  { id: 'triangle', name: 'Lume triangle', finish: 'applied', lume: true },
  { id: 'lume-bar', name: 'Lume bar', finish: 'applied', lume: true },
  { id: 'circle-lume', name: 'Lume circle', finish: 'applied', lume: true },
  { id: 'dot', name: 'Dot', finish: 'printed' },
  { id: 'square', name: 'Square', finish: 'applied' },
  { id: 'square-tip', name: 'Square, tip in', finish: 'applied' },
  { id: 'gem', name: 'Gem set', finish: 'applied' },
  { id: 'star', name: 'Star', finish: 'applied' },
  { id: 'arabic', name: 'Arabic', finish: 'applied' },
  { id: 'roman', name: 'Roman', finish: 'printed' },
  { id: 'breguet', name: 'Breguet', finish: 'applied' },
  { id: 'none', name: 'None', finish: 'printed' },
];
export const markerInfo = (id) => MARKERS.find((m) => m.id === id) || MARKERS[0];
export const MARKER_FINISHES = [['applied', 'Applied metal'], ['printed', 'Printed']];
export const ORIENTS = [['upright', 'Upright'], ['radial', 'Radial']];

export const HANDS = [
  ['mercedes', 'Mercedes'], ['baton', 'Baton'], ['pencil', 'Pencil'], ['sword', 'Sword'], ['dauphine', 'Dauphine'],
  ['alpha', 'Alpha'], ['leaf', 'Leaf'], ['syringe', 'Syringe'], ['snowflake', 'Snowflake'], ['cathedral', 'Cathedral'],
  ['breguet', 'Breguet'], ['broad-arrow', 'Broad arrow'], ['plongeur', 'Plongeur'], ['skeleton', 'Skeleton sword'],
];
export const SECONDS = [['lollipop', 'Lollipop'], ['stick', 'Needle'], ['arrow', 'Arrow tip'], ['paddle', 'Paddle']];
export const HAND_FINISHES = [['metal', 'Polished metal'], ['painted', 'Painted']];

export const CRYSTALS = [['flat', 'Flat sapphire'], ['domed', 'Domed'], ['double-domed', 'Double domed'], ['box', 'Box (vintage)']];
export const AR = [['blue', 'Blue AR'], ['purple', 'Purple AR'], ['none', 'None']];

export const BRACELETS = [
  ['oyster', '3-link'], ['oyster-polished', '3-link, polished centre'], ['oyster-taper', '3-link, tapered'],
  ['five-link', '5-link'], ['jubilee', 'Jubilee'], ['president', 'President'], ['h-link', 'H-link'],
  ['beads', 'Beads of rice'], ['mesh', 'Milanese mesh'],
  ['integrated-h', 'Integrated H-link'], ['integrated-3', 'Integrated 3-piece'], ['integrated-flat', 'Integrated flat link'],
  ['leather', 'Leather'], ['nato', 'NATO'], ['rubber', 'Rubber'], ['tropic', 'Tropic rubber'], ['canvas', 'Canvas'],
];
export const isStrap = (t) => ['leather', 'nato', 'rubber', 'tropic', 'canvas'].includes(t);
export const isIntegratedBracelet = (t) => t.startsWith('integrated');
export const LEATHER_TEXTURES = [['smooth', 'Smooth'], ['croc', 'Croc'], ['suede', 'Suede']];
export const NATO_STRIPES = [['solid', 'Solid'], ['centre', 'Centre stripe'], ['regimental', 'Regimental']];

export const LUME_COLORS = [['c3', 'C3 green'], ['bgw9', 'BGW9 blue'], ['vintage', 'Vintage'], ['white', 'Old radium'], ['orange', 'Orange']];

export const DATES = [['none', 'None'], ['date', 'Date'], ['day-date', 'Day + date']];
// Fixed spots a date or day window can snap to (hours; 4.5 = 4:30). 'free' = dragged anywhere.
export const WINDOW_SPOTS = [['12', '12'], ['1.5', '1:30'], ['3', '3'], ['4.5', '4:30'], ['6', '6'], ['7.5', '7:30'], ['9', '9'], ['10.5', '10:30']];
export const DATE_POS = WINDOW_SPOTS;
export const DAY_POS = [['beside', 'Beside the date'], ...WINDOW_SPOTS];
export const CHRONOS = [['none', 'None'], ['tri', '3 subdials (3·6·9)'], ['bi', '2 subdials (3·9)'], ['bi-vertical', '2 subdials (12·6)']];
export const SMALL_SECONDS = [['none', 'None'], ['6', 'At 6'], ['9', 'At 9'], ['3', 'At 3']];
export const SECONDS_STYLES = [['sunken', 'Sunken subdial'], ['printed', 'Printed ring'], ['disc', 'Turning disc']];
export const MOONS = [['none', 'None'], ['6', 'At 6'], ['12', 'At 12'], ['9', 'At 9'], ['3', 'At 3']];
export const MOON_STYLES = [['classic', 'Classic window'], ['realistic', 'Realistic moon'], ['age', 'Moon-age pointer']];
export const POWERS = [['none', 'None'], ['12', 'At 12'], ['9', 'At 9'], ['3', 'At 3'], ['6', 'At 6']];
export const POWER_STYLES = [['subdial', 'Subdial'], ['fan', 'Printed fan'], ['linear', 'Linear gauge']];

// ---------- movement ----------
export const OPENINGS = [['none', 'Closed dial'], ['heart', 'Open heart'], ['skeleton', 'Skeleton']];
export const BALANCE_POS = [['12', '12'], ['3', '3'], ['6', '6'], ['9', '9']];
export const WINDINGS = [['auto', 'Automatic'], ['manual', 'Hand-wound']];
// beats an hour; the seconds hand ticks bph / 3600 times a second
export const BEAT_RATES = [[18000, '18,000'], [21600, '21,600'], [28800, '28,800'], [36000, '36,000']];
export const PLATES = [['rhodium', 'Rhodium'], ['gilt', 'Gilt'], ['german-silver', 'German silver'], ['ruthenium', 'Ruthenium']];
export const DECORATIONS = [['geneva', 'Geneva stripes'], ['perlage', 'Perlage'], ['frosted', 'Frosted']];
export const SCREW_FINISHES = [['blued', 'Blued'], ['polished', 'Polished'], ['gold', 'Gold']];
export const ROTORS = [['geneva', 'Striped'], ['openwork', 'Openwork'], ['gold', 'Solid gold']];
export const CASEBACKS = [['sapphire', 'Sapphire'], ['solid', 'Solid, engraved']];

export const FONTS = [
  ['Cinzel', 'serif'], ['Playfair Display', 'serif'], ['Cormorant Garamond', 'serif'], ['Bodoni Moda', 'serif'],
  ['DM Serif Display', 'serif'], ['Libre Baskerville', 'serif'], ['Old Standard TT', 'serif'],
  ['Montserrat', 'sans'], ['Josefin Sans', 'sans'], ['Oswald', 'sans'], ['Bebas Neue', 'sans'],
  ['Barlow Condensed', 'sans'], ['Saira Condensed', 'sans'], ['Michroma', 'sans'], ['Syncopate', 'sans'],
  ['Space Grotesk', 'sans'], ['Archivo', 'sans'], ['Inter', 'sans'], ['Pinyon Script', 'script'],
];

export const DIAL_COLORS = [
  '#0f1012', '#f1efe9', '#d7d9db', '#ece3cf', '#d8c49a', '#e2a48c', '#16223d', '#1e4a8c', '#cfe2ec',
  '#145c62', '#1f4c36', '#5a613f', '#5c6166', '#2e3944', '#5d1e26', '#4a3022', '#3c2a58', '#d7672b', '#e2b634',
];
export const INSERT_COLORS = ['#141517', '#16223d', '#1e4a8c', '#a3262d', '#1f4c36', '#5a3a24', '#d7672b', '#c9c7c0', '#e2b634'];
export const INK_COLORS = ['#f2f1ec', '#17181a', '#c9a25a', '#c8382f', '#e07a2e', '#e3c34a', '#2f6fd0', '#4c9a5a', '#a9adb2'];
export const STRAP_COLORS = [
  '#161618', '#5a3523', '#a26a3d', '#7c4321', '#5a1e22', '#1c2740', '#2d3f2c', '#6f7176', '#5e6140',
  '#e8e6df', '#d26a2a', '#2c5aa0', '#9b2a2a', '#c9b593',
];

// ---------- designs ----------
/** A marker for one hour slot. */
export function slot(type, extra = {}) {
  const info = markerInfo(type);
  return { type, finish: info.finish, metal: 'steel', color: '#f2f1ec', lume: !!info.lume, size: 1, font: null, orient: null, ...extra };
}
/** Twelve slots: special positions plus a default for the rest. */
export function slots(map, common = {}) {
  return Array.from({ length: 12 }, (_, i) => {
    const v = map[i] ?? map.rest;
    return typeof v === 'string' ? slot(v, common) : slot(v.type, { ...common, ...v });
  });
}
export function textItem(text, extra = {}) {
  return {
    id: uid(), kind: 'text', text, font: 'Montserrat', weight: 500, italic: false, size: 1.1, spacing: 0.12,
    color: '#f2f1ec', finish: 'printed', metal: 'steel', x: 0, y: 0, rot: 0, arc: 0, ...extra,
  };
}

export const DEFAULT_DESIGN = {
  v: 1,
  name: 'Diver',
  case: { shape: 'round', size: 40, lugWidth: 20, material: 'steel', finish: 'mixed', crown: 'screw', crownGuards: true, crownAt: 3 },
  bezel: {
    type: 'dive', rim: 'coin', material: 'ceramic', insert: '#141517', insert2: '#16223d', accent: null,
    numerals: '#e8e6df', font: 'Barlow Condensed', pip: 'dot', clicks: 120, screws: 0, rotation: 0,
  },
  dial: {
    color: '#0f1012', color2: '#000000', texture: 'gloss', style: 'solid',
    image: null, imageScale: 1, imageX: 0, imageY: 0, imageOpacity: 1, imageBlend: 'source-over', imageLit: true,
  },
  track: { style: 'ticks', color: '#f2f1ec' },
  rehaut: { style: 'plain', color: null, text: 'CLAUDELIER', textColor: null },
  slots: slots({ 0: 'triangle', 3: 'none', 6: 'lume-bar', 9: 'lume-bar', rest: 'circle-lume' }),
  items: [
    textItem('CLAUDELIER', { font: 'Cinzel', weight: 700, size: 1.33, spacing: 0.18, y: -7.1, finish: 'applied' }),
    textItem('AUTOMATIC', { size: 0.95, y: -4.7, spacing: 0.2 }),
    textItem('300m = 1000ft', { font: 'Barlow Condensed', size: 1.05, y: 6.2, spacing: 0.08 }),
    textItem('PROFESSIONAL', { font: 'Barlow Condensed', size: 1.0, y: 7.7, spacing: 0.14 }),
  ],
  hands: { style: 'mercedes', finish: 'metal', metal: 'steel', paint: '#f2f1ec', lume: true, seconds: 'lollipop', secondsColor: '#f2f1ec', secondsTip: null, gmtColor: '#c8382f' },
  lume: { color: 'c3' },
  comp: {
    date: 'date', datePos: '3', dateX: 0, dateY: 0, dayPos: 'beside', dayX: 0, dayY: 0,
    dateWheel: 'white', dateFrame: true, dateFont: 'Archivo',
    chrono: 'none', subColor: null, smallSeconds: 'none', secondsStyle: 'sunken',
    moon: 'none', moonStyle: 'classic', power: 'none', powerStyle: 'subdial', gmt: false, gmtOffset: 0,
  },
  crystal: { type: 'flat', ar: 'blue', cyclops: true },
  movement: {
    winding: 'auto', open: 'none', balanceAt: '6', bph: 28800,
    plates: 'rhodium', deco: 'geneva', screws: 'blued', rotor: 'geneva', caseback: 'sapphire',
  },
  bracelet: { type: 'oyster', material: null, color: '#161618', color2: '#c9b593', color3: '#1c2740', stitch: '#e8e2d4', texture: 'smooth', stripes: 'solid', taper: 0.15 },
};

const P = (name, extra) => merge(DEFAULT_DESIGN, { name, ...extra });
const NO_DATE = { date: 'none' };

export const PRESETS = {
  diver: P('Diver', {}),

  gmt: P('GMT traveller', {
    bezel: { type: 'gmt', insert: '#a3262d', insert2: '#16223d', material: 'aluminium', rim: 'coin', numerals: '#ecebe6' },
    hands: { gmtColor: '#c8382f' },
    comp: { gmt: true, gmtOffset: -5 },
    bracelet: { type: 'jubilee' },
    items: [
      textItem('CLAUDELIER', { font: 'Cinzel', weight: 700, size: 1.33, spacing: 0.18, y: -7.1, finish: 'applied' }),
      textItem('AUTOMATIC CHRONOMETER', { size: 0.85, y: -4.8, spacing: 0.16 }),
      textItem('GMT', { font: 'Barlow Condensed', size: 1.25, y: 6.4, spacing: 0.1, color: '#c8382f' }),
    ],
  }),

  chrono: P('Racing chrono', {
    case: { crownGuards: true },
    bezel: { type: 'tachymeter', insert: '#141517', material: 'ceramic', rim: 'smooth', numerals: '#ecebe6' },
    dial: { color: '#f1efe9', texture: 'matte' },
    comp: { chrono: 'tri', subColor: '#141517', date: 'none' },
    slots: slots({ rest: 'baton', 3: 'none', 6: 'none', 9: 'none' }, { lume: true }),
    track: { style: 'fifths', color: '#17181a' },
    hands: { style: 'baton', lume: true, seconds: 'stick', secondsColor: '#f2f1ec' },
    crystal: { cyclops: false },
    items: [
      textItem('CLAUDELIER', { font: 'Cinzel', weight: 700, size: 1.14, spacing: 0.18, y: -8.0, finish: 'applied' }),
      textItem('CHRONOGRAPH', { font: 'Barlow Condensed', size: 1.0, y: -6.3, color: '#c8382f', spacing: 0.12 }),
    ],
  }),

  octagon: P('Octagon sport', {
    case: { shape: 'octagon', size: 41, finish: 'mixed', crownGuards: false },
    bezel: { type: 'polished', screws: 8 },
    dial: { color: '#1d3866', texture: 'tapisserie' },
    track: { style: 'ticks', color: '#e8eaee' },
    slots: slots({ rest: 'baton', 3: 'none' }, { lume: true, size: 1.05 }),
    hands: { style: 'baton', lume: true, seconds: 'stick' },
    comp: { datePos: '3', dateFrame: true },
    crystal: { cyclops: false },
    bracelet: { type: 'integrated-h' },
    items: [textItem('CLAUDELIER', { font: 'Michroma', weight: 400, size: 0.95, spacing: 0.2, y: -6.0, finish: 'applied' }), textItem('AUTOMATIC', { size: 0.9, y: 6.4, spacing: 0.25 })],
  }),

  porthole: P('Porthole', {
    case: { shape: 'porthole', size: 40, finish: 'mixed', crownGuards: true },
    bezel: { type: 'polished' },
    dial: { color: '#1f3e6b', color2: '#0a1222', texture: 'stripes' },
    track: { style: 'ticks', color: '#e8eaee' },
    slots: slots({ rest: 'baton', 3: 'none' }, { lume: true, size: 1.08 }),
    hands: { style: 'baton', lume: true, seconds: 'stick' },
    comp: { datePos: '3', dateFrame: true },
    crystal: { cyclops: false },
    bracelet: { type: 'integrated-3' },
    items: [textItem('CLAUDELIER', { font: 'Cormorant Garamond', weight: 600, size: 1.22, spacing: 0.12, y: -6.2, finish: 'applied' }), textItem('AUTOMATIC', { size: 0.85, y: 6.4, spacing: 0.25 })],
  }),

  waffle: P('Waffle integrated', {
    case: { shape: 'round-integrated', size: 40, finish: 'mixed', crownGuards: false },
    bezel: { type: 'polished' },
    dial: { color: '#cfe2ec', texture: 'waffle' },
    track: { style: 'ticks', color: '#1b2430' },
    slots: slots({ rest: 'baton', 3: 'none' }, { lume: true, size: 0.95 }),
    hands: { style: 'baton', lume: true, seconds: 'stick', secondsColor: '#1b2430' },
    comp: { datePos: '3', dateFrame: true },
    crystal: { cyclops: false },
    bracelet: { type: 'integrated-flat' },
    items: [textItem('CLAUDELIER', { font: 'Michroma', size: 0.91, spacing: 0.2, y: -6.0, color: '#1b2430' }), textItem('80H AUTOMATIC', { size: 0.8, y: 6.1, spacing: 0.22, color: '#1b2430' })],
  }),

  dress: P('Dress', {
    case: { size: 38, material: 'rose-gold', finish: 'polished', crown: 'standard', crownGuards: false, lugWidth: 20 },
    bezel: { type: 'none' },
    dial: { color: '#ece6da', texture: 'matte' },
    track: { style: 'railroad', color: '#6b4a3a' },
    slots: slots({ rest: 'dagger', 6: 'none' }, { metal: 'rose-gold', lume: false, size: 1.05 }),
    hands: { style: 'dauphine', metal: 'rose-gold', lume: false, seconds: 'stick', secondsColor: '#c98e79' },
    comp: { ...NO_DATE, smallSeconds: '6' },
    crystal: { type: 'domed', cyclops: false },
    bracelet: { type: 'leather', color: '#4a2a1b', texture: 'croc', stitch: '#4a2a1b', taper: 0.2 },
    items: [textItem('CLAUDELIER', { font: 'Cormorant Garamond', weight: 600, size: 1.29, spacing: 0.1, y: -6.2, color: '#6b4a3a' }), textItem('Automatique', { font: 'Pinyon Script', weight: 400, size: 1.5, spacing: 0, y: -4.3, color: '#6b4a3a' })],
  }),

  rectangle: P('Rectangle', {
    case: { shape: 'rectangle', size: 34, material: 'yellow-gold', finish: 'polished', crown: 'cabochon', crownGuards: false, lugWidth: 18 },
    bezel: { type: 'none' },
    dial: { color: '#f3f0e8', texture: 'enamel' },
    track: { style: 'railroad', color: '#1b1b1d' },
    slots: slots({ rest: 'roman' }, { finish: 'printed', color: '#1b1b1d', orient: 'radial', size: 1.05, font: 'Cinzel' }),
    hands: { style: 'breguet', metal: 'blued', lume: false, seconds: 'stick', secondsColor: '#1d3c96' },
    comp: NO_DATE,
    crystal: { type: 'flat', cyclops: false },
    bracelet: { type: 'leather', color: '#161618', texture: 'croc', stitch: '#161618', taper: 0.2 },
    items: [textItem('CLAUDELIER', { font: 'Cinzel', weight: 600, size: 0.87, spacing: 0.15, y: -3.2, color: '#1b1b1d' })],
  }),

  pilot: P('Pilot', {
    case: { size: 42, finish: 'brushed', crown: 'onion', crownGuards: false },
    bezel: { type: 'none' },
    dial: { color: '#141517', texture: 'matte' },
    track: { style: 'dots', color: '#f2f1ec' },
    slots: slots({ 0: { type: 'triangle', finish: 'printed', lume: true }, rest: { type: 'arabic', finish: 'printed', lume: true, font: 'Oswald', size: 1.1 } }),
    hands: { style: 'sword', lume: true, seconds: 'stick', metal: 'blued', finish: 'metal' },
    comp: NO_DATE,
    crystal: { type: 'domed', cyclops: false },
    bracelet: { type: 'leather', color: '#6a4126', texture: 'smooth', stitch: '#efe6d3' },
    items: [],
  }),

  field: P('Field', {
    case: { size: 38, finish: 'brushed', crown: 'standard', crownGuards: false },
    bezel: { type: 'none' },
    dial: { color: '#23281d', texture: 'matte' },
    track: { style: 'h24', color: '#e8e2cc' },
    slots: slots({ rest: { type: 'arabic', finish: 'printed', lume: true, font: 'Oswald', size: 1.05 } }),
    hands: { style: 'pencil', lume: true, seconds: 'stick', secondsColor: '#d7672b' },
    lume: { color: 'vintage' },
    comp: NO_DATE,
    crystal: { type: 'box', cyclops: false, ar: 'none' },
    bracelet: { type: 'nato', color: '#5e6140', stripes: 'solid' },
    items: [textItem('CLAUDELIER', { font: 'Oswald', size: 0.84, spacing: 0.18, y: -4.7, color: '#e8e2cc' })],
  }),

  tool: P('Tool diver', {
    case: { size: 42, crownAt: 4, crownGuards: false, finish: 'brushed', crown: 'standard' },
    bezel: { type: 'dive', insert: '#16223d', accent: '#a3262d', material: 'aluminium', rim: 'notched' },
    dial: { color: '#16223d', texture: 'matte' },
    slots: slots({ 0: { type: 'double-baton' }, 3: 'none', rest: 'circle-lume' }, { size: 1.1 }),
    hands: { style: 'sword', lume: true, seconds: 'lollipop', secondsColor: '#c8382f' },
    comp: { date: 'day-date', datePos: '3', dateFrame: true },
    crystal: { cyclops: false, ar: 'none' },
    movement: { caseback: 'solid', bph: 21600 },
    bracelet: { type: 'jubilee' },
    items: [
      textItem('CLAUDELIER', { font: 'Saira Condensed', weight: 600, size: 1.18, spacing: 0.08, y: -4.6, finish: 'applied' }),
      textItem('AUTOMATIC', { size: 0.85, y: 4.3, spacing: 0.2 }),
      textItem("DIVER'S 200m", { font: 'Saira Condensed', size: 1.05, y: 6.2, spacing: 0.06 }),
    ],
  }),

  heart: P('Open heart', {
    case: { size: 40, finish: 'polished', crown: 'onion', crownGuards: false, lugWidth: 20 },
    bezel: { type: 'none' },
    dial: { color: '#1e4a8c', texture: 'sunburst' },
    track: { style: 'railroad', color: '#e8eaee' },
    slots: slots({ rest: 'baton', 6: 'none' }, { lume: false, size: 1.0 }),
    hands: { style: 'dauphine', lume: false, seconds: 'stick', secondsColor: '#e8eaee' },
    comp: NO_DATE,
    crystal: { type: 'domed', cyclops: false },
    movement: { open: 'heart', balanceAt: '6', rotor: 'gold', deco: 'geneva', plates: 'rhodium', bph: 28800 },
    bracelet: { type: 'leather', color: '#1c2740', texture: 'croc', stitch: '#1c2740', taper: 0.2 },
    items: [
      textItem('CLAUDELIER', { font: 'Cormorant Garamond', weight: 600, size: 1.25, spacing: 0.12, y: -6.3, finish: 'applied' }),
      textItem('AUTOMATIC', { size: 0.8, y: -4.6, spacing: 0.3 }),
    ],
  }),

  skeleton: P('Skeleton', {
    case: { size: 41, finish: 'polished', crown: 'onion', crownGuards: false, lugWidth: 21 },
    bezel: { type: 'none' },
    dial: { color: '#e9e6df', texture: 'matte' },
    track: { style: 'railroad', color: '#1b1b1d' },
    slots: slots({ rest: 'roman' }, { finish: 'printed', color: '#1b1b1d', orient: 'radial', size: 0.92, font: 'Cinzel', lume: false }),
    hands: { style: 'breguet', metal: 'blued', lume: false, seconds: 'stick', secondsColor: '#1d3c96' },
    comp: NO_DATE,
    crystal: { type: 'domed', cyclops: false },
    movement: { open: 'skeleton', winding: 'manual', balanceAt: '6', bph: 21600, plates: 'rhodium', deco: 'perlage', screws: 'blued' },
    bracelet: { type: 'leather', color: '#161618', texture: 'croc', stitch: '#161618', taper: 0.2 },
    items: [],
  }),
};
export const PRESET_LIST = Object.entries(PRESETS).map(([id, d]) => [id, d.name]);
