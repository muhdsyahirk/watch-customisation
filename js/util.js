// Small helpers shared by every module.
// Units: all watch geometry is in millimetres. Angles are in degrees:
// 0 = 12 o'clock and positive = clockwise, exactly like a watch hand.

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Point at distance r from the watch centre, at a watch angle. */
export function polar(r, deg) {
  const a = deg * DEG;
  return [r * Math.sin(a), -r * Math.cos(a)];
}
/** Watch angle (0–360) of a point seen from the centre. */
export function angleOf(x, y) {
  return ((Math.atan2(x, -y) / DEG) % 360 + 360) % 360;
}
/** Signed shortest difference a − b, in −180…180. */
export function angleDiff(a, b) {
  return ((a - b) % 360 + 540) % 360 - 180;
}
/** Rotate a vector the same way ctx.rotate() would. */
export function rotateVec([x, y], deg) {
  const a = deg * DEG, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

// ---------- light ----------
// The studio light sits at the upper left. Screen y points down, so "up" is negative.
export const LIGHT = (() => { const x = -0.55, y = -0.83, l = Math.hypot(x, y); return [x / l, y / l]; })();
export const LIGHT_DEG = angleOf(LIGHT[0], LIGHT[1]);
/** How lit a surface tilted towards (nx, ny) is: 0 = turned away from the light, 1 = facing it. */
export function facing(nx, ny) {
  const l = Math.hypot(nx, ny) || 1;
  return 0.5 + 0.5 * (nx * LIGHT[0] + ny * LIGHT[1]) / l;
}

// ---------- colour ----------
const rgbCache = new Map();
export function rgb(hex) {
  let v = rgbCache.get(hex);
  if (v) return v;
  let h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, v);
  return v;
}
export function toHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return toHex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
}
export function alpha(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export const lighten = (h, t) => mix(h, '#ffffff', t);
export const darken = (h, t) => mix(h, '#000000', t);
/** Perceived brightness 0…1. */
export function lum(hex) {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
/** A print colour that reads well on the given background. */
export function inkFor(bg) {
  return lum(bg) > 0.55 ? '#1c1c1e' : '#ecebe6';
}

// ---------- random ----------
/** Repeatable random numbers, so textures look the same every time. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const uid = () => Math.random().toString(36).slice(2, 10);
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- objects ----------
export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}
export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}
// keys that change how JavaScript objects behave; data never needs them
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_STRING = 200;

/**
 * Deep merge for plain objects; arrays and other values are replaced.
 * With `strict` (for designs from links and files), a value of the wrong type
 * is ignored and the base value kept, strings are capped in length, and keys
 * the base doesn't have may only hold plain values.
 */
export function merge(base, extra, strict = false) {
  if (extra === undefined) return structuredClone(base);
  if (strict && !sameKind(base, extra)) return structuredClone(base);
  if (!isPlain(base) || !isPlain(extra)) return strict ? capped(extra) : structuredClone(extra);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(extra)) {
    if (BAD_KEYS.has(k)) continue;
    if (Object.hasOwn(out, k)) out[k] = merge(out[k], v, strict);
    else if (!strict) out[k] = structuredClone(v);
    else if (sameKind(null, v)) out[k] = capped(v);
  }
  return out;
}
export const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Does `v` have the same kind of value as `base`? null bases take any plain value. */
function sameKind(base, v) {
  if (base == null) return v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
  if (Array.isArray(base)) return Array.isArray(v);
  if (isPlain(base)) return isPlain(v);
  return typeof v === typeof base && (typeof v !== 'number' || Number.isFinite(v));
}
const capped = (v) => (typeof v === 'string' ? v.slice(0, MAX_STRING) : structuredClone(v));

// ---------- DOM ----------
/** Tiny element builder: h('button', { class: 'x', onclick }, 'Label'). */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
