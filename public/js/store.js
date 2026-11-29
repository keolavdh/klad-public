// Local storage (IndexedDB) and sync with Google Drive through the Worker API.
// Pages are saved on the device first, then pushed to Drive in the background.
import { toSVG, fromSVG, compact, NOTE_COLOURS } from './ink.js';
import { structure, toManifest, mergeManifest, renameId, insertPage } from './structure.js';

export class OfflineError extends Error {}
export class AuthError extends Error {}
export class NotConnectedError extends Error {}

/* ---------- API ---------- */

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, { credentials: 'same-origin', redirect: 'manual', ...opts });
  } catch {
    throw new OfflineError('offline');
  }
  // Cloudflare Access redirects to its login page when the session has expired.
  if (res.type === 'opaqueredirect' || res.status === 0) throw new AuthError('session expired');
  if (res.status === 403) throw new AuthError('not authorised');
  if (!res.ok) {
    let body = {};
    try { body = await res.json(); } catch { /* not json */ }
    if (res.status === 401 && body.code === 'not_connected') throw new NotConnectedError(body.error);
    const e = new Error(body.error || `Request failed (${res.status})`);
    e.status = res.status;
    e.body = body;
    throw e;
  }
  return res;
}
const apiJson = async (path, opts) => (await api(path, opts)).json();
export const apiCall = apiJson;

/* ---------- IndexedDB ---------- */

// Each person signed in through Cloudflare Access gets their own on-device storage, so people
// sharing a browser never see each other's offline copies.
// The first person to use Klad on a device keeps the original store (with anything saved before
// Klad had separate people); everyone after them gets one named after their login.
let dbName = 'klad';
export function setAccount(user) {
  if (!user) return;
  user = String(user).toLowerCase();
  let owner = null;
  try {
    owner = localStorage.getItem('klad-db-owner');
    if (!owner) { owner = user; localStorage.setItem('klad-db-owner', user); }
  } catch { /* storage off: separate stores */ }
  const name = owner === user ? 'klad' : 'klad:' + user;
  if (name === dbName) return;
  dbName = name;
  if (dbp) dbp.then(d => d.close()).catch(() => {});
  dbp = null;
}

let dbp;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore('kv');
        d.createObjectStore('pages', { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const d = req.result;
        // Another tab with an older version open: let it upgrade instead of blocking it.
        d.onversionchange = () => { d.close(); dbp = null; };
        resolve(d);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('On-device storage is busy in another Klad tab. Close other Klad tabs and reload.'));
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}

// On-device storage should answer in milliseconds; never let the app wait on it forever.
function timeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`On-device storage didn't respond (${what})`)), ms); })])
    .finally(() => clearTimeout(t));
}
// If this browser won't give Klad on-device storage, keep working from memory instead:
// everything still saves to Drive, it just isn't available offline after a reload.
const mem = { kv: new Map(), pages: new Map() };
let useMemory = false;
function memStore(name) {
  const m = mem[name];
  const keyPath = name === 'pages' ? 'id' : null;
  const clone = v => (v === undefined ? undefined : structuredClone(v));
  const request = fn => { const r = {}; queueMicrotask(() => { r.result = fn(); if (r.onsuccess) r.onsuccess(); }); return r; };
  return {
    get: k => request(() => clone(m.get(k))),
    getAll: () => request(() => [...m.values()].map(clone)),
    getAllKeys: () => request(() => [...m.keys()]),
    put: (v, k) => request(() => { m.set(keyPath ? v[keyPath] : k, clone(v)); }),
    delete: k => request(() => { m.delete(k); })
  };
}
function switchToMemory(e) {
  if (useMemory) return;
  useMemory = true;
  console.warn('Klad: on-device storage unavailable, keeping notes in memory until they reach Drive.', e);
  emit('storage', 'memory');
}

async function tx(store, mode, fn) {
  let d = null;
  if (!useMemory) {
    try { d = await timeout(db(), 4000, 'open'); } catch (e) { switchToMemory(e); }
  }
  if (useMemory) {
    const result = await fn(memStore(store));
    await new Promise(r => setTimeout(r, 0)); // let any follow-up requests finish
    return result;
  }
  return timeout(new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }), 5000, store);
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

const kvGet = key => tx('kv', 'readonly', s => req(s.get(key)));
const kvSet = (key, val) => tx('kv', 'readwrite', s => { s.put(val, key); });
const kvDel = key => tx('kv', 'readwrite', s => { s.delete(key); });
const kvKeys = () => tx('kv', 'readonly', s => req(s.getAllKeys()));
const pageGet = id => tx('pages', 'readonly', s => req(s.get(id)));
const pagePut = rec => tx('pages', 'readwrite', s => { s.put(rec); });
const pageDel = id => tx('pages', 'readwrite', s => { s.delete(id); });
const pagesAll = () => tx('pages', 'readonly', s => req(s.getAll()));

/* ---------- events for the UI ---------- */

const listeners = {};
export function on(name, fn) { (listeners[name] ||= []).push(fn); }
function emit(name, ...args) { (listeners[name] || []).forEach(fn => fn(...args)); }

let status = 'saved';
export function getStatus() { return status; }
function setStatus(s, detail) { status = s; emit('status', s, detail); }

/* ---------- connection ---------- */

export async function checkStatus() {
  return apiJson('/api/status');
}

/* ---------- notebooks ---------- */

export async function listNotebooks() {
  try {
    const list = await apiJson('/api/notebooks');
    kvSet('notebooks', list).catch(e => console.warn('Could not keep the notebook list for offline use:', e));
    return { list, offline: false };
  } catch (e) {
    if (e instanceof OfflineError) return { list: (await kvGet('notebooks')) || [], offline: true };
    throw e;
  }
}

export async function createNotebook(name, lineSpacing, spine) {
  const nb = await apiJson('/api/notebooks', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, lineSpacing, spine })
  });
  const rec = { ...nb, manifestDirty: false, deleted: [] };
  try { await kvSet('nb:' + nb.id, rec); } catch (e) { console.warn('Could not keep the notebook for offline use:', e); }
  return rec;
}

// The post-it board: found in the notebook list, or made the first time it's opened.
export async function openBoard() {
  const { list } = await listNotebooks();
  const found = list.find(n => n.kind === 'postits');
  if (found) return found.id;
  const made = await apiJson('/api/notebooks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'postits' }) });
  return made.id;
}
export const isBoard = nb => !!nb && nb.manifest && nb.manifest.kind === 'postits';
const noteColour = (nb, p) => (isBoard(nb) ? p.note || NOTE_COLOURS[0][1] : null);

export async function renameNotebook(id, name) {
  await api(`/api/notebooks/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  const rec = await kvGet('nb:' + id);
  if (rec) { rec.name = name; await kvSet('nb:' + id, rec); }
}

export async function setCover(id, spine) {
  await api(`/api/notebooks/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spine }) });
  const rec = await kvGet('nb:' + id);
  if (rec) { rec.manifest = { ...rec.manifest, spine }; await kvSet('nb:' + id, rec); }
}

export async function deleteNotebook(id) {
  await api(`/api/notebooks/${id}`, { method: 'DELETE' });
  const rec = await kvGet('nb:' + id);
  await kvDel('nb:' + id);
  if (rec) for (const p of await pagesAll()) if (p.notebookId === id) await pageDel(p.id);
}

// Loads a notebook, preferring Drive and falling back to the copy on this device.
export async function openNotebook(id) {
  const local = await kvGet('nb:' + id);
  let rec;
  try {
    const server = await apiJson(`/api/notebooks/${id}`);
    rec = { ...server, sections: server.sections || [], manifestDirty: false, deleted: [], moved: [] };
    if (local) {
      rec.deleted = local.deleted || [];
      rec.moved = local.moved || [];
      rec.localNames = local.localNames || [];
      rec.mrev = local.mrev || 0;
      rec.files = rec.files.filter(f => !rec.deleted.includes(f.id));
      if (local.manifestDirty || rec.deleted.length || rec.moved.length) {
        rec.manifest = mergeManifest(local.manifest, server.manifest, rec.deleted, rec.moved);
        rec.manifestDirty = true;
      }
    }
  } catch (e) {
    if (!(e instanceof OfflineError) || !local) throw e;
    rec = local;
  }
  rec.sections ||= [];
  rec.manifest = toManifest(rec.manifest, structure(rec));
  await kvSet('nb:' + id, rec);
  return rec;
}

// Every page in reading order (sections expanded in place).
export function pageOrder(nb) { return structure(nb).pages; }
export { structure };

export async function saveNotebook(nb) { await kvSet('nb:' + nb.id, nb); }

async function editNotebook(nbId, fn) {
  const nb = await kvGet('nb:' + nbId);
  if (!nb) throw new Error('Notebook not found on this device');
  fn(nb);
  nb.mrev = (nb.mrev || 0) + 1;
  nb.manifestDirty = true;
  await kvSet('nb:' + nbId, nb);
  scheduleSync(500);
  return nb;
}

function nextPageName(nb) {
  const word = isBoard(nb) ? 'Note' : 'Page';
  let max = 0;
  for (const n of [...nb.files.map(f => f.name), ...(nb.localNames || [])]) {
    const m = new RegExp(`^${word} (\\d+)`).exec(n);
    if (m) max = Math.max(max, +m[1]);
  }
  return `${word} ${max + 1}.svg`;
}

// Returns { nb, id } for the new page: right after afterId (in its section), or at the end of
// sectionId, or at the end of the notebook.
// opts.first puts it at the start; opts.note is a post-it's colour.
export async function addPage(nbId, afterId, sectionId, opts = {}) {
  const id = 'local-' + crypto.randomUUID();
  let name;
  const nb = await editNotebook(nbId, nb => {
    name = nextPageName(nb);
    (nb.localNames ||= []).push(name);
    nb.manifest = toManifest(nb.manifest, insertPage(nb, id, { after: afterId || null, section: sectionId || null, first: !!opts.first }));
  });
  await pagePut({ id, notebookId: nbId, name, strokes: [], version: null, dirty: true, rev: 1, ...(opts.note ? { note: opts.note } : {}) });
  return { nb, id };
}

export async function deletePage(nbId, id) {
  const nb = await editNotebook(nbId, nb => {
    if (!id.startsWith('local-')) (nb.deleted ||= []).push(id);
    nb.moved = (nb.moved || []).filter(x => x !== id);
    nb.manifest = toManifest(nb.manifest, structure({ ...nb, files: nb.files.filter(f => f.id !== id), manifest: removeId(nb.manifest, id) }));
    nb.files = nb.files.filter(f => f.id !== id);
  });
  await pageDel(id);
  return nb;
}

function removeId(m, id) {
  const sections = {};
  for (const [sid, ids] of Object.entries(m.sections || {})) sections[sid] = ids.filter(x => x !== id);
  return { ...m, items: (m.items || m.pages || []).filter(x => x !== id), sections, pages: (m.pages || []).filter(x => x !== id) };
}

// New order from a drag: items is the top level (page and section ids), sections maps each
// section to its pages. Pages that changed section are moved in Drive on the next sync.
export async function setOrder(nbId, items, sections) {
  return editNotebook(nbId, nb => {
    const before = structure(nb).where;
    const s = structure({ ...nb, manifest: { ...nb.manifest, items, sections, pages: [] }, moved: [...new Set([...(nb.moved || []), ...allPages(items, sections)])] });
    const moved = new Set(nb.moved || []);
    for (const [id, c] of s.where) if (!id.startsWith('local-') && before.has(id) && before.get(id) !== c) moved.add(id);
    nb.moved = [...moved];
    nb.manifest = toManifest(nb.manifest, s);
  });
}
const allPages = (items, sections) => [...items, ...Object.values(sections).flat()];

export async function movePageTo(nbId, id, sectionId) {
  const nb = await kvGet('nb:' + nbId);
  const s = structure(nb);
  const from = s.where.get(id);
  if (from === undefined || from === (sectionId || null)) return nb;
  const list = from ? s.sections[from] : s.items;
  list.splice(list.indexOf(id), 1);
  (sectionId ? s.sections[sectionId] : s.items).push(id);
  return setOrder(nbId, s.items, s.sections);
}

/* ---------- sections (need a connection: they're Drive folders) ---------- */

export async function createSection(nbId, name) {
  const made = await apiJson(`/api/notebooks/${nbId}/sections`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name })
  });
  const nb = await editNotebook(nbId, nb => {
    nb.sections = [...(nb.sections || []), { id: made.id, name: made.name }];
    const s = structure(nb);
    nb.manifest = toManifest(nb.manifest, s);
  });
  return { nb, id: made.id };
}

export async function renameSection(nbId, id, name) {
  await api(`/api/sections/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  const nb = await kvGet('nb:' + nbId);
  nb.sections = (nb.sections || []).map(s => (s.id === id ? { ...s, name } : s));
  await kvSet('nb:' + nbId, nb);
  return nb;
}

// keepPages: the section's pages move to the notebook, where the section was. Otherwise they go
// to the Drive bin with it.
export async function deleteSection(nbId, id, keepPages) {
  const nb0 = await kvGet('nb:' + nbId);
  const inside = structure(nb0).sections[id] || [];
  if (keepPages) {
    let r;
    do {
      r = await apiJson(`/api/sections/${id}?keep=1&notebook=${encodeURIComponent(nbId)}`, { method: 'DELETE' });
    } while (r.more);
  } else {
    await api(`/api/sections/${id}`, { method: 'DELETE' });
  }
  const nb = await editNotebook(nbId, nb => {
    const s = structure(nb);
    const pages = s.sections[id] || inside;
    const at = s.items.indexOf(id);
    s.items.splice(at < 0 ? s.items.length : at, 1, ...(keepPages ? pages : []));
    delete s.sections[id];
    nb.sections = (nb.sections || []).filter(x => x.id !== id);
    if (keepPages) {
      nb.files = nb.files.map(f => (f.section === id ? { ...f, section: null } : f));
    } else {
      nb.files = nb.files.filter(f => f.section !== id);
    }
    nb.moved = (nb.moved || []).filter(x => !pages.includes(x));
    nb.manifest = toManifest(nb.manifest, structure({ ...nb, manifest: { ...nb.manifest, items: s.items, sections: s.sections } }));
  });
  if (!keepPages) for (const p of inside) await pageDel(p).catch(() => {});
  return nb;
}

export async function setLineSpacing(nbId, spacing) {
  return editNotebook(nbId, nb => { nb.manifest.lineSpacing = spacing; });
}

/* ---------- pages ---------- */

const renamed = new Map(); // local id -> Drive id, once a new page has been uploaded

function rmw(id, fn) {
  return tx('pages', 'readwrite', s => new Promise(res => {
    const r = s.get(id);
    r.onsuccess = () => {
      const v = fn(r.result);
      if (v) s.put(v);
      res();
    };
  }));
}

export async function loadPage(nb, id) {
  if (renamed.has(id)) id = renamed.get(id);
  await flushLocal();
  const local = await pageGet(id);
  if (id.startsWith('local-') || (local && local.dirty)) return local || { id, notebookId: nb.id, strokes: [], version: null, dirty: false, rev: 0 };
  // Already have this exact version on the device (the notebook listing says so): no download needed.
  const listed = nb.files.find(f => f.id === id);
  if (local && listed && listed.version && listed.version === local.version) return local;
  try {
    const res = await api(`/api/pages/${id}`);
    const version = res.headers.get('x-version');
    if (local && local.version === version) return local;
    const parsed = fromSVG(await res.text());
    const file = nb.files.find(f => f.id === id);
    const rec = { id, notebookId: nb.id, name: file ? file.name : (local && local.name) || 'Page.svg', strokes: parsed.strokes, version, dirty: false, rev: local ? local.rev : 0, unreadable: parsed.unreadable, ...(parsed.note ? { note: parsed.note } : {}) };
    await pagePut(rec);
    return rec;
  } catch (e) {
    if (e instanceof OfflineError || e instanceof AuthError) {
      if (local) return local;
      return { id, notebookId: nb.id, strokes: [], version: null, dirty: false, rev: 0, missing: true };
    }
    throw e;
  }
}

// Saves on this device straight away; Drive gets it a moment later.
const pending = new Map();

async function writePending(snap) {
  const id = renamed.get(snap.id) || snap.id;
  await rmw(id, existing => ({ ...(existing || { version: null }), ...snap, id, dirty: true }));
  if (pending.get(snap.id) === snap) pending.delete(snap.id);
}

export function savePage(rec) {
  if (renamed.has(rec.id)) rec.id = renamed.get(rec.id);
  rec.rev = (rec.rev || 0) + 1;
  const snap = { id: rec.id, notebookId: rec.notebookId, name: rec.name, strokes: compact(rec.strokes), rev: rec.rev, ...(rec.note ? { note: rec.note } : {}) };
  pending.set(rec.id, snap);
  setStatus('pending');
  return writePending(snap).then(() => scheduleSync(2000));
}

export async function flushLocal() {
  await Promise.all([...pending.values()].map(writePending));
}

/* ---------- sync ---------- */

let syncTimer = null;
let syncing = false;
let again = false;

export function scheduleSync(delay = 2000) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, delay);
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/iPhone/.test(ua)) return 'iPhone';
  return 'another device';
}
function stamp() {
  const d = new Date();
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' +
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
}

// Moves a page record to a new id in one transaction, keeping any newer local edits.
function movePage(oldId, newId, version, startRev) {
  renamed.set(oldId, newId);
  return tx('pages', 'readwrite', s => new Promise(res => {
    const a = s.get(oldId);
    a.onsuccess = () => {
      const b = s.get(newId);
      b.onsuccess = () => {
        const old = a.result, newer = b.result;
        const base = newer || old;
        if (base) s.put({ ...base, id: newId, version, dirty: !!newer || (old ? old.rev !== startRev : false) });
        s.delete(oldId);
        res();
      };
    };
  }));
}

async function syncPage(p) {
  let nb = await kvGet('nb:' + p.notebookId);
  if (!nb) {
    try { nb = await openNotebook(p.notebookId); } catch (e) {
      if (e.status === 404 || e.status === 400) { await pageDel(p.id); return; }
      throw e;
    }
  }
  const svg = toSVG(p.strokes, nb.manifest.lineSpacing, noteColour(nb, p));

  if (p.id.startsWith('local-')) {
    const section = structure(nb).where.get(p.id) || null;
    const made = await apiJson(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent(p.name || 'Page.svg')}${section ? '&section=' + encodeURIComponent(section) : ''}`, {
      method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: svg
    });
    await movePage(p.id, made.id, made.version, p.rev);
    const fresh = await kvGet('nb:' + nb.id);
    const now = structure(fresh).where.get(p.id) || null; // it may have been dragged meanwhile
    fresh.manifest = renameId(fresh.manifest, p.id, made.id);
    fresh.files.push({ id: made.id, name: made.name, version: made.version, section: made.section || null });
    if (now !== (made.section || null)) fresh.moved = [...(fresh.moved || []), made.id];
    fresh.localNames = (fresh.localNames || []).filter(n => n !== p.name);
    fresh.manifestDirty = true;
    fresh.mrev = (fresh.mrev || 0) + 1;
    await kvSet('nb:' + nb.id, fresh);
    emit('pageId', p.id, made.id, fresh);
    return;
  }

  try {
    const res = await apiJson(`/api/pages/${p.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'image/svg+xml', ...(p.version ? { 'x-base-version': p.version } : {}) },
      body: svg
    });
    await rmw(p.id, now => now && { ...now, version: res.version, dirty: now.rev !== p.rev });
  } catch (e) {
    if (e.status === 409) {
      // Changed on another device too: keep both. This device's version is saved as a conflict copy.
      const latest = (await pageGet(p.id)) || p;
      const base = (p.name || 'Page.svg').replace(/\.svg$/i, '');
      const name = `${base} (conflict, ${deviceName()} ${stamp()}).svg`;
      const sec = structure(nb).where.get(p.id) || null;
      const made = await apiJson(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent(name)}${sec ? '&section=' + encodeURIComponent(sec) : ''}`, {
        method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: toSVG(latest.strokes, nb.manifest.lineSpacing, noteColour(nb, latest))
      });
      await pagePut({ id: made.id, notebookId: nb.id, name: made.name, strokes: latest.strokes, version: made.version, dirty: false, rev: 0, ...(latest.note ? { note: latest.note } : {}) });
      await pagePut({ ...latest, version: null, dirty: false }); // next open downloads Drive's version
      const fresh = await kvGet('nb:' + nb.id);
      fresh.files.push({ id: made.id, name: made.name, version: made.version, section: made.section || null });
      fresh.manifest = toManifest(fresh.manifest, insertPage(fresh, made.id, { after: p.id }));
      fresh.manifestDirty = true;
      fresh.mrev = (fresh.mrev || 0) + 1;
      await kvSet('nb:' + nb.id, fresh);
      emit('conflict', p.id, made.id, fresh);
    } else if (e.status === 404) {
      // Deleted elsewhere while edited here: it will be saved again as a new page.
      const newId = 'local-' + crypto.randomUUID();
      await movePage(p.id, newId, null, -1);
      await rmw(newId, r => r && { ...r, dirty: true });
      const fresh = await kvGet('nb:' + nb.id);
      const wasIn = structure(fresh).where.get(p.id) || null;
      fresh.manifest = renameId(fresh.manifest, p.id, newId);
      fresh.files = fresh.files.filter(f => f.id !== p.id);
      fresh.moved = (fresh.moved || []).filter(x => x !== p.id);
      if (!structure(fresh).where.has(newId)) fresh.manifest = toManifest(fresh.manifest, insertPage(fresh, newId, { section: wasIn }));
      fresh.manifestDirty = true;
      fresh.mrev = (fresh.mrev || 0) + 1;
      await kvSet('nb:' + nb.id, fresh);
      emit('pageId', p.id, newId, fresh);
      again = true;
    } else throw e;
  }
}

// Pages dragged into or out of a section: move their files between folders in Drive.
async function syncMoves(nb) {
  const s = structure(nb);
  for (const id of [...(nb.moved || [])]) {
    const f = nb.files.find(x => x.id === id);
    const want = s.where.has(id) ? s.where.get(id) : undefined;
    let section = f ? f.section || null : null;
    if (f && want !== undefined && section !== want) {
      try {
        await apiJson(`/api/pages/${id}`, {
          method: 'PATCH', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notebook: nb.id, section: want })
        });
        section = want;
      } catch (e) { if (e.status !== 404) throw e; }
    }
    const fresh = await kvGet('nb:' + nb.id);
    const wantNow = structure(fresh).where.get(id); // still counted as moved here
    // Dragged again while this one was moving: leave it for the next round.
    if (wantNow === undefined || wantNow === section) fresh.moved = (fresh.moved || []).filter(x => x !== id);
    else again = true;
    fresh.files = fresh.files.map(x => (x.id === id ? { ...x, section } : x));
    fresh.manifestDirty = true;
    await kvSet('nb:' + nb.id, fresh);
    nb = fresh;
  }
}

async function syncManifest(nb) {
  const deleted = [...(nb.deleted || [])];
  for (const id of deleted) {
    try { await api(`/api/pages/${id}`, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; }
  }
  let server;
  try { server = await apiJson(`/api/notebooks/${nb.id}`); } catch (e) {
    if (e.status === 404) { await kvDel('nb:' + nb.id); emit('notebookGone', nb.id); return; }
    throw e;
  }
  const merged = mergeManifest(nb.manifest, server.manifest, deleted, nb.moved || []);
  const view = { ...nb, files: server.files, sections: server.sections || [], manifest: merged };
  const manifest = toManifest(merged, structure(view), { dropLocal: true });
  const res = await apiJson(`/api/notebooks/${nb.id}/manifest`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ manifest, manifestId: server.manifestId })
  });
  const fresh = await kvGet('nb:' + nb.id);
  if (!fresh) return;
  const unchanged = (fresh.mrev || 0) === (nb.mrev || 0);
  if (unchanged) fresh.manifest = mergeManifest(fresh.manifest, manifest, deleted, fresh.moved || []);
  fresh.manifestId = res.manifestId;
  fresh.files = server.files.filter(f => !(fresh.deleted || []).includes(f.id));
  fresh.sections = server.sections || [];
  fresh.deleted = (fresh.deleted || []).filter(id => !deleted.includes(id));
  fresh.manifest = toManifest(fresh.manifest, structure(fresh));
  fresh.manifestDirty = !unchanged || fresh.manifest.pages.some(id => id.startsWith('local-')) || (fresh.moved || []).length > 0;
  await kvSet('nb:' + nb.id, fresh);
  emit('notebook', fresh);
}

export async function syncNow() {
  clearTimeout(syncTimer);
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    await flushLocal();
    for (const p of await pagesAll()) {
      if (!p.dirty) continue;
      setStatus('syncing');
      await syncPage(p);
    }
    for (const key of await kvKeys()) {
      if (!String(key).startsWith('nb:')) continue;
      let nb = await kvGet(key);
      if (nb && (nb.moved || []).length) { setStatus('syncing'); await syncMoves(nb); nb = await kvGet(key); }
      if (nb && (nb.manifestDirty || (nb.deleted || []).length)) { setStatus('syncing'); await syncManifest(nb); }
    }
    const left = (await pagesAll()).some(p => p.dirty) || pending.size > 0;
    setStatus(left ? 'pending' : 'saved');
    if (left) again = true;
  } catch (e) {
    if (e instanceof OfflineError) setStatus('offline');
    else if (e instanceof AuthError) setStatus('auth');
    else if (e instanceof NotConnectedError) setStatus('disconnected');
    else { console.error(e); setStatus('error', e.message); }
  } finally {
    syncing = false;
    if (again && status !== 'offline' && status !== 'auth' && status !== 'disconnected') { again = false; scheduleSync(1500); }
    again = false;
  }
}

export async function hasUnsynced() {
  return (await pagesAll()).some(p => p.dirty);
}

window.addEventListener('online', () => scheduleSync(500));
