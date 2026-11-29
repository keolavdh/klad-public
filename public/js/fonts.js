// Fonts for typed text. Any Google Font can be used; Inter is the default.
// The Worker fetches the font file from Google Fonts (/api/font) and this device keeps a copy, so
// text still shows offline. The same file is used on screen, to wrap lines and to draw PDFs.

export const DEFAULT_FONT = 'Inter';
export const SUGGESTED = ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Lora', 'Merriweather', 'Playfair Display', 'Caveat', 'Patrick Hand', 'JetBrains Mono'];
const FALLBACK = 'Helvetica, Arial, sans-serif';

export const validFamily = f => typeof f === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/.test(f) && !/ {2}| $/.test(f);
export const cssFamily = f => `'${validFamily(f) ? f : DEFAULT_FONT}', ${FALLBACK}`;

const HAS_DOM = typeof document !== 'undefined' && typeof FontFace !== 'undefined';
const ready = new Set();
const pending = new Map();
const failed = new Map(); // family -> error message
const bytes = new Map();
const parsed = new Map();
const listeners = new Set();
let epoch = 0;

export const fontEpoch = () => epoch;
export const onFontsChange = fn => listeners.add(fn);
export const isReady = f => ready.has(f);
export const failure = f => failed.get(f) || null;

if (typeof window !== 'undefined') window.addEventListener('online', () => failed.clear());

async function fetchBytes(family) {
  const url = '/api/font?family=' + encodeURIComponent(family);
  let cache = null;
  try { cache = await caches.open('klad-fonts'); } catch { /* no Cache Storage */ }
  let r = cache ? await cache.match(url) : null;
  if (!r) {
    r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 404) throw new Error(`“${family}” isn’t a Google Font. Check the spelling on fonts.google.com.`);
    if (!r.ok) throw new Error(`Couldn’t load the font “${family}”. Check your connection.`);
    if (cache) await cache.put(url, r.clone()).catch(() => {});
  }
  return r.arrayBuffer();
}

// Loads a font for use on screen. Resolves when it's ready; rejects with a readable message.
export function loadFont(family) {
  if (!HAS_DOM || ready.has(family)) return Promise.resolve(true);
  if (pending.has(family)) return pending.get(family);
  const p = (async () => {
    const buf = await fetchBytes(family);
    bytes.set(family, buf);
    const face = new FontFace(family, buf.slice(0));
    await face.load();
    document.fonts.add(face);
    ready.add(family);
    failed.delete(family);
    epoch++;
    listeners.forEach(fn => { try { fn(family); } catch (e) { console.error(e); } });
    return true;
  })().catch(e => {
    failed.set(family, e.message);
    throw e;
  }).finally(() => pending.delete(family));
  pending.set(family, p);
  return p;
}

// Starts loading in the background. Text shows in a stand-in font until then, and is redrawn after.
export function want(family) {
  if (HAS_DOM && !ready.has(family) && !pending.has(family) && !failed.has(family)) loadFont(family).catch(() => {});
}

let mctx = null;
// Width of a line in the real font, or null until the font has loaded.
export function measure(str, size, family) {
  if (!ready.has(family)) return null;
  mctx ||= document.createElement('canvas').getContext('2d');
  mctx.font = `${size}px ${cssFamily(family)}`;
  return mctx.measureText(str).width;
}

// The font's glyph shapes, for drawing text into PDFs.
export async function outlineFont(family) {
  if (parsed.has(family)) return parsed.get(family);
  await loadFont(family);
  const buf = bytes.get(family) || await fetchBytes(family);
  const { parse } = await import('/lib/opentype.mjs');
  const font = parse(buf.slice(0));
  parsed.set(family, font);
  return font;
}
export const parsedFont = f => parsed.get(f) || null;
