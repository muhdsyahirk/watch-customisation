// "Allow, but warn": nothing is ever blocked, but combinations that real
// watches rarely have get a short note, often with a one-click fix.

import { subdials, dateWindow, dayWindow, moonWindow } from './geometry.js';
import { slotLayout } from './render/markers.js';
import { isStrap, isIntegratedBracelet } from './catalog.js';

const HOUR = (i) => (i === 0 ? 12 : i);
const rc = { s: 10, lumePass: false };

function rectCircle(w, c) {
  const nx = Math.max(w.x - w.w / 2, Math.min(c.x, w.x + w.w / 2));
  const ny = Math.max(w.y - w.h / 2, Math.min(c.y, w.y + w.h / 2));
  return Math.hypot(c.x - nx, c.y - ny) < c.r;
}

export function checkDesign(d, g, ctx) {
  const out = [];
  const add = (id, text, fix) => out.push({ id, text, fix });

  if (d.bezel.type === 'tachymeter' && d.comp.chrono === 'none') {
    add('tachy', 'A tachymeter scale only works with a chronograph.', { label: 'Add a chronograph', apply: (x) => { x.comp.chrono = 'tri'; } });
  }
  if (d.bezel.type === 'gmt' && !d.comp.gmt) {
    add('gmt', 'A 24-hour bezel is usually read with a GMT hand.', { label: 'Add a GMT hand', apply: (x) => { x.comp.gmt = true; } });
  }
  if (d.crystal.cyclops && d.comp.date === 'none') {
    add('cyclops', 'The cyclops lens has no date to magnify.', { label: 'Add a date', apply: (x) => { x.comp.date = 'date'; } });
  }
  if (d.case.crownAt === 4 && d.comp.chrono !== 'none') {
    add('crown4', 'Chronograph pushers need the crown at 3, so it moved there.');
  }

  // things sitting on top of each other
  const subs = subdials(d, g);
  const mw = moonWindow(d, g);
  const discs = [...subs.map((s) => ({ ...s, label: s.kind === 'power' ? 'power reserve' : 'subdial' }))];
  if (mw) discs.push({ x: mw.x, y: mw.y, r: mw.r, angle: mw.angle, label: 'moon phase' });
  for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) {
    const a = discs[i], b = discs[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.3) {
      add(`overlap-${i}-${j}`, `The ${a.label} and ${b.label} overlap.`, a.label === 'moon phase' || b.label === 'moon phase'
        ? { label: 'Move the moon to 12', apply: (x) => { x.comp.moon = '12'; } }
        : null);
    }
  }
  const slots = slotLayout(ctx, rc, d, g).filter((s) => s.spec && s.spec.type !== 'none');
  const under = slots.filter((s) => discs.some((c) => Math.hypot(s.x - c.x, s.y - c.y) < c.r + s.r * 0.6));
  if (under.length) {
    const hours = under.map((s) => HOUR(s.i)).join(', ');
    add('slots-under', `The marker${under.length > 1 ? 's' : ''} at ${hours} sit${under.length > 1 ? '' : 's'} under a subdial.`,
      { label: 'Remove them', apply: (x) => { for (const s of under) x.slots[s.i].type = 'none'; } });
  }
  for (const [label, win] of [['date', dateWindow(d, g)], ['day', dayWindow(d, g)]].filter(([, w]) => w)) {
    const hit = slots.filter((s) => rectCircle({ ...win, w: win.w + 0.6, h: win.h + 0.6 }, s));
    if (hit.length) {
      add('date-slot-' + label, `The ${label} window covers the marker at ${hit.map((s) => HOUR(s.i)).join(', ')}.`,
        { label: 'Remove that marker', apply: (x) => { for (const s of hit) x.slots[s.i].type = 'none'; } });
    }
    if (discs.some((c) => rectCircle(win, c))) {
      add('date-sub-' + label, `The ${label} window runs into a subdial.`, label === 'date'
        ? { label: 'Move date to 4:30', apply: (x) => { x.comp.datePos = '4.5'; } }
        : { label: 'Put the day beside the date', apply: (x) => { x.comp.dayPos = 'beside'; } });
    }
  }

  const dw = dateWindow(d, g), yw = dayWindow(d, g);
  if (dw && yw && Math.abs(dw.x - yw.x) < (dw.w + yw.w) / 2 && Math.abs(dw.y - yw.y) < (dw.h + yw.h) / 2) {
    add('day-date-overlap', 'The day and date windows overlap.', { label: 'Put the day beside the date', apply: (x) => { x.comp.dayPos = 'beside'; } });
  }

  // proportions and pairings
  if (isIntegratedBracelet(d.bracelet.type) && !g.integrated) {
    add('int-bracelet', 'Integrated bracelets are made for integrated cases.', { label: 'Use an integrated case', apply: (x) => { x.case.shape = 'octagon'; } });
  }
  if (g.integrated && !isIntegratedBracelet(d.bracelet.type)) {
    add('int-case', `Integrated cases usually come with their own bracelet${isStrap(d.bracelet.type) ? ' (a strap here is rare)' : ''}.`,
      { label: 'Use an integrated bracelet', apply: (x) => { x.bracelet.type = 'integrated-h'; } });
  }
  if (d.case.size < 30 || d.case.size > 46) add('size', `A ${d.case.size} mm case is unusually ${d.case.size < 30 ? 'small' : 'large'}.`);
  const ratio = d.case.lugWidth / d.case.size;
  if (!g.integrated && (ratio > 0.6 || ratio < 0.4)) add('lugs', `${d.case.lugWidth} mm lugs look ${ratio > 0.6 ? 'wide' : 'narrow'} on a ${d.case.size} mm case (most are about half).`);

  const types = new Set(d.slots.map((s) => s.type).filter((t) => t !== 'none'));
  if (types.size > 3) add('mix', `This dial mixes ${types.size} marker styles. Real dials rarely use more than 2 or 3.`);

  const applied = d.slots.filter((s) => s.type !== 'none' && s.finish === 'applied');
  if (d.hands.finish === 'metal' && d.hands.metal !== 'blued' && applied.length && applied.some((s) => s.metal !== d.hands.metal)) {
    add('metals', 'Hands and applied markers are usually the same metal.', { label: 'Match markers to hands', apply: (x) => { for (const s of x.slots) s.metal = x.hands.metal; } });
  }
  const outside = d.items.filter((it) => Math.hypot(it.x, it.y) > g.dialR * 0.97);
  if (outside.length) add('outside', 'Something sits past the edge of the dial.');
  return out;
}
