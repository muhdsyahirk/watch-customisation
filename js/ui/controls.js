// Small form controls that read from and write to the design.
// Each control registers a sync() so undo/redo and presets update it.

import { h, getPath, setPath } from '../util.js';

export function createControls(store) {
  const syncs = new Set();
  const sync = () => syncs.forEach((fn) => fn(store.design));
  const reg = (fn) => { syncs.add(fn); fn(store.design); return fn; };
  const set = (path, value) => store.change((d) => setPath(d, path, value));

  /** Run fn(d) for every change while the gesture lasts, as one undo step. */
  const live = (fn) => { store.begin(); store.change(fn); };
  const done = () => store.end();

  const field = (label, control, extra = {}) =>
    h('label', { class: 'field' + (extra.inline ? ' inline' : '') }, h('span', { class: 'field-label' }, label, extra.hint ? h('em', {}, extra.hint) : null), control);

  function segmented(path, options, { onPick } = {}) {
    const wrap = h('div', { class: 'seg', role: 'radiogroup' });
    const btns = options.map(([value, label]) => {
      const b = h('button', { type: 'button', class: 'seg-btn', onclick: () => (onPick ? onPick(value) : set(path, value)) }, label);
      b.dataset.value = String(value);
      wrap.append(b);
      return b;
    });
    reg((d) => { const v = String(getPath(d, path)); btns.forEach((b) => b.classList.toggle('on', b.dataset.value === v)); });
    return wrap;
  }

  function select(path, options, { onPick, fontPreview } = {}) {
    const s = h('select', { class: 'select', onchange: () => (onPick ? onPick(s.value) : set(path, s.value)) },
      options.map(([value, label]) => h('option', { value, style: fontPreview ? { fontFamily: `"${value}"` } : null }, label)));
    reg((d) => { s.value = String(getPath(d, path) ?? ''); });
    return s;
  }

  function slider(path, { min, max, step = 0.1, unit = '', format, onLive } = {}) {
    const out = h('output', { class: 'slider-val' });
    const input = h('input', { type: 'range', class: 'slider', min, max, step });
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      live((d) => (onLive ? onLive(d, v) : setPath(d, path, v)));
    });
    input.addEventListener('change', done);
    reg((d) => {
      const v = getPath(d, path);
      if (v != null && document.activeElement !== input) input.value = v;
      out.textContent = format ? format(v) : `${+(+v).toFixed(2)}${unit}`;
    });
    return h('div', { class: 'slider-row' }, input, out);
  }

  function toggle(path, label, { onPick } = {}) {
    const input = h('input', { type: 'checkbox', onchange: () => (onPick ? onPick(input.checked) : set(path, input.checked)) });
    reg((d) => { input.checked = !!getPath(d, path); });
    return h('label', { class: 'toggle' }, input, h('span', { class: 'toggle-track' }), h('span', {}, label));
  }

  function text(path, { placeholder = '', maxlength = 40 } = {}) {
    const input = h('input', { type: 'text', class: 'text', placeholder, maxlength });
    input.addEventListener('input', () => live((d) => setPath(d, path, input.value)));
    input.addEventListener('change', done);
    input.addEventListener('blur', done);
    reg((d) => { if (document.activeElement !== input) input.value = getPath(d, path) ?? ''; });
    return input;
  }

  function swatches(path, colors, { none = false, onPick } = {}) {
    const pick = (v) => (onPick ? onPick(v) : set(path, v));
    const wrap = h('div', { class: 'swatches' });
    const items = [];
    if (none) {
      const b = h('button', { type: 'button', class: 'swatch none', title: 'None', onclick: () => pick(null) });
      b.dataset.value = ''; wrap.append(b); items.push(b);
    }
    for (const c of colors) {
      const b = h('button', { type: 'button', class: 'swatch', title: c, style: { background: c }, onclick: () => pick(c) });
      b.dataset.value = c; wrap.append(b); items.push(b);
    }
    const custom = h('input', { type: 'color', class: 'swatch custom', title: 'Any colour' });
    custom.addEventListener('input', () => live((d) => setPath(d, path, custom.value)));
    custom.addEventListener('change', done);
    wrap.append(custom);
    reg((d) => {
      const v = getPath(d, path) ?? '';
      let found = false;
      items.forEach((b) => { const on = b.dataset.value.toLowerCase() === String(v).toLowerCase(); b.classList.toggle('on', on); found ||= on; });
      custom.classList.toggle('on', !found && !!v);
      if (v && document.activeElement !== custom) custom.value = v;
    });
    return wrap;
  }

  /** Material chips (steel, gold…) drawn as little metal gradients. */
  function metals(path, list, { onPick } = {}) {
    const wrap = h('div', { class: 'metals' });
    const btns = list.map(([id, name]) => {
      const b = h('button', { type: 'button', class: `metal-chip m-${id}`, title: name, onclick: () => (onPick ? onPick(id) : set(path, id)) }, h('i'), h('span', {}, name));
      b.dataset.value = id; wrap.append(b); return b;
    });
    reg((d) => { const v = getPath(d, path); btns.forEach((b) => b.classList.toggle('on', b.dataset.value === v)); });
    return wrap;
  }

  return { field, segmented, select, slider, toggle, text, swatches, metals, reg, sync, set, live, done, clear: () => syncs.clear(), syncs };
}
