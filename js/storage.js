// Saving: designs and uploaded images live in your browser (IndexedDB), share
// links pack the design into the URL, and design files bundle the images too.

import { uid } from './util.js';

const DB_NAME = 'watch-customiser';
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('designs', { keyPath: 'id' });
      d.createObjectStore('assets', { keyPath: 'id' });
      d.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function run(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}
export const idb = {
  get: (store, key) => run(store, 'readonly', (s) => s.get(key)),
  all: (store) => run(store, 'readonly', (s) => s.getAll()),
  put: (store, value, key) => run(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key))),
  del: (store, key) => run(store, 'readwrite', (s) => s.delete(key)),
};

// ---------- images ----------
/** Loaded images by asset id, ready to draw. */
export const assets = new Map();
export const assetEvents = new EventTarget();
let version = 0;
export const assetsVersion = () => version;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });
}
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
/** Keep big photos to a sensible size so saving stays fast. */
async function shrink(dataUrl, max = 1600) {
  const img = await loadImage(dataUrl);
  if (Math.max(img.width, img.height) <= max || dataUrl.startsWith('data:image/svg')) return { dataUrl, img };
  const k = max / Math.max(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const out = c.toDataURL(dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', 0.92);
  return { dataUrl: out, img: await loadImage(out) };
}

export async function addImageFile(file) {
  const raw = await fileToDataUrl(file);
  const { dataUrl, img } = await shrink(raw);
  const id = 'img_' + uid();
  await idb.put('assets', { id, dataUrl, name: file.name });
  assets.set(id, img);
  version++;
  assetEvents.dispatchEvent(new Event('change'));
  return { id, img };
}

/** Make sure every image a design uses is loaded. */
export async function loadAssetsFor(design) {
  const ids = new Set();
  if (design.dial.image) ids.add(design.dial.image);
  for (const it of design.items) if (it.kind === 'image' && it.asset) ids.add(it.asset);
  let changed = false;
  await Promise.all([...ids].filter((id) => !assets.has(id)).map(async (id) => {
    const rec = await idb.get('assets', id).catch(() => null);
    if (!rec) return;
    try { assets.set(id, await loadImage(rec.dataUrl)); changed = true; } catch { /* broken image: skip */ }
  }));
  if (changed) { version++; assetEvents.dispatchEvent(new Event('change')); }
  return [...ids].filter((id) => !assets.has(id));
}

// ---------- saved designs ----------
export async function saveDesign(design, thumb) {
  const rec = { id: design.id || 'd_' + uid(), name: design.name || 'Untitled', updated: Date.now(), design, thumb };
  rec.design = { ...design, id: rec.id };
  await idb.put('designs', rec);
  return rec;
}
export const listDesigns = async () => (await idb.all('designs')).sort((a, b) => b.updated - a.updated);
export const deleteDesign = (id) => idb.del('designs', id);
export const saveCurrent = (design) => idb.put('kv', design, 'current').catch(() => {});
export const loadCurrent = () => idb.get('kv', 'current').catch(() => null);

// ---------- share links ----------
const b64url = (bytes) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
export async function encodeShare(design) {
  const json = JSON.stringify({ ...design, id: undefined });
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return b64url(packed);
}
// A design is a few KB. These limits stop a tiny link that unzips into
// gigabytes (a "zip bomb") from freezing the tab.
const MAX_SHARE_CODE = 64 * 1024;
const MAX_SHARE_JSON = 512 * 1024;
/** Unzip, but give up as soon as the output passes `limit` bytes. */
async function inflateCapped(bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel().catch(() => {}); throw new Error('That share link is too big to be a watch.'); }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export async function decodeShare(code) {
  if (code.length > MAX_SHARE_CODE) throw new Error('That share link is too big to be a watch.');
  const bytes = await inflateCapped(unb64url(code), MAX_SHARE_JSON);
  return JSON.parse(new TextDecoder().decode(bytes));
}

// ---------- files ----------
export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function designFile(design) {
  const ids = [design.dial.image, ...design.items.filter((i) => i.kind === 'image').map((i) => i.asset)].filter(Boolean);
  const images = {};
  for (const id of ids) { const rec = await idb.get('assets', id).catch(() => null); if (rec) images[id] = rec.dataUrl; }
  return new Blob([JSON.stringify({ format: 'watch-design', v: 1, design, images }, null, 1)], { type: 'application/json' });
}
// Pictures in a design file must be packed inside it as data. A link to a
// picture on another website would make the browser fetch it, telling that
// site your IP address (and it would block Export PNG for the design).
const PACKED_IMAGE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const ASSET_ID = /^img_[A-Za-z0-9_-]{1,60}$/; // the ids this app makes
const MAX_DESIGN_FILE = 60 * 1024 * 1024;

/** Read a design file. Returns the design and how many pictures were left out. */
export async function readDesignFile(file) {
  if (file.size > MAX_DESIGN_FILE) throw new Error('That file is too big to be a watch design.');
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not a watch design.'); }
  if (data?.format !== 'watch-design' || !data.design || typeof data.design !== 'object') throw new Error('That file is not a watch design.');
  let skipped = 0;
  const images = data.images && typeof data.images === 'object' ? Object.entries(data.images) : [];
  for (const [id, dataUrl] of images) {
    if (!ASSET_ID.test(id) || typeof dataUrl !== 'string' || !PACKED_IMAGE.test(dataUrl)) { skipped++; continue; }
    try {
      const img = await loadImage(dataUrl);
      await idb.put('assets', { id, dataUrl });
      assets.set(id, img);
    } catch { skipped++; }
  }
  version++;
  assetEvents.dispatchEvent(new Event('change'));
  return { design: data.design, skipped };
}
