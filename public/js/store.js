// Local storage (IndexedDB) and sync with Google Drive through the Worker API.
// Pages are saved on the device first, then pushed to Drive in the background.
import { toSVG, fromSVG, compact, NOTE_COLOURS } from './ink.js';
import { structure, toManifest, mergeManifest, renameId, insertPage, pageFileName } from './structure.js';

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
// Notes kept in OneDrive get a store of their own too, so switching between the two never mixes them.
let dbName = 'klad';
export function setAccount(user, provider = 'google') {
  if (!user) return;
  user = String(user).toLowerCase();
  if (provider === 'onedrive') return useDb('klad:onedrive:' + user);
  let owner = null;
  try {
    owner = localStorage.getItem('klad-db-owner');
    if (!owner) { owner = user; localStorage.setItem('klad-db-owner', user); }
  } catch { /* storage off: separate stores */ }
  useDb(owner === user ? 'klad' : 'klad:' + user);
}
function useDb(name) {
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
// A page file holds one A4 page (writing that runs over its bottom edge is kept, and cut off in previews).
function svgOf(nb, p) {
  if (isBoard(nb)) return toSVG(p.strokes, nb.manifest.lineSpacing, noteColour(nb, p));
  const s = structure(nb), g = s.groups.get(s.noteOf(p.id));
  return toSVG(p.strokes, nb.manifest.lineSpacing, null, { view: 'pages', margin: g ? g.margin !== false : true, pages: 1, fixed: true });
}
// The title of a page file that's a note on its own: its file name without .svg.
export const titleOf = rec => String((rec && rec.name) || 'Untitled').replace(/\.svg$/i, '');
const extras = r => (r.note ? { note: r.note } : {});

/* ---------- notes: one or more page files ---------- */

export const NEW_NOTE = { view: 'endless', margin: false };
// What the app needs to know about a note: its title, layout and page files in order.
export function noteInfo(nb, noteId) {
  const s = structure(nb);
  const g = s.groups.get(noteId);
  if (g) return { id: noteId, title: g.title || 'Untitled', view: g.view === 'endless' ? 'endless' : 'pages', margin: g.margin !== false, pages: g.pages.slice(), single: false };
  const f = (nb.files || []).find(x => x.id === noteId);
  return { id: noteId, title: titleOf(f || { name: 'Untitled' }), view: 'pages', margin: true, pages: [noteId], single: true };
}

// A note of one page on its own gets an entry in the manifest (so it can have more pages, a title
// or a layout). Its id changes to the new entry's.
function ensureGroup(nb, noteId) {
  const s = structure(nb);
  if (s.groups.has(noteId)) return noteId;
  const info = noteInfo(nb, noteId);
  const gid = 'n-' + crypto.randomUUID();
  nb.manifest = renameId(nb.manifest, noteId, gid);
  nb.manifest.notes = { ...(nb.manifest.notes || {}), [gid]: { title: info.title, view: 'pages', margin: true, pages: [noteId] } };
  nb.manifest = toManifest(nb.manifest, structure(nb));
  return gid;
}

export async function renameNotebook(id, name) {
  await api(`/api/notebooks/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  await updateNb(id, rec => { rec.name = name; });
}

export async function setCover(id, spine) {
  await api(`/api/notebooks/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spine }) });
  await updateNb(id, rec => { rec.manifest = { ...rec.manifest, spine }; });
}

export async function deleteNotebook(id) {
  await api(`/api/notebooks/${id}`, { method: 'DELETE' });
  const rec = await kvGet('nb:' + id);
  await kvDel('nb:' + id);
  if (rec) for (const p of await pagesAll()) if (p.notebookId === id) await pageDel(p.id);
}

// Loads a notebook, preferring Drive and falling back to the copy on this device.
export async function openNotebook(id) {
  let server = null;
  try { server = await apiJson(`/api/notebooks/${id}`); } catch (e) {
    if (!(e instanceof OfflineError)) throw e;
  }
  return locked(async () => {
    const local = await kvGet('nb:' + id);
    let rec;
    if (server) {
      rec = { ...server, sections: server.sections || [], manifestDirty: false, deleted: [], moved: [] };
      if (local) {
        rec.deleted = local.deleted || [];
        rec.deletedNotes = local.deletedNotes || [];
        rec.moved = local.moved || [];
        rec.localNames = local.localNames || [];
        rec.mrev = local.mrev || 0;
        const listed = new Set(rec.files.map(f => f.id));
        rec.files = [...rec.files, ...justUploaded(local.files || [], listed)].filter(f => !rec.deleted.includes(f.id));
        if (local.manifestDirty || rec.deleted.length || rec.moved.length || rec.deletedNotes.length) {
          rec.manifest = mergeManifest(fixRenamed(local.manifest), server.manifest, rec.deleted, rec.moved, rec.deletedNotes);
          rec.manifestDirty = true;
        }
      }
    } else {
      if (!local) throw new OfflineError('offline');
      rec = local;
    }
    rec.sections ||= [];
    rec.manifest = toManifest(rec.manifest, structure(rec));
    await kvSet('nb:' + id, rec);
    return rec;
  });
}

// Every page in reading order (sections expanded in place).
export function pageOrder(nb) { return structure(nb).pages; }
export { structure };

export async function saveNotebook(nb) { await kvSet('nb:' + nb.id, nb); }

// Changes to a notebook's record on this device happen one at a time (syncing and editing both
// change it, and one mustn't undo the other).
let nbChain = Promise.resolve();
function locked(fn) { const r = nbChain.then(fn); nbChain = r.catch(() => {}); return r; }
// Pages uploaded since this copy of the manifest was made: their Drive ids.
// Files this device uploaded a moment ago, which a listing from Drive may not show yet.
function justUploaded(files, listed) { const mine = new Set(renamed.values()); return files.filter(f => mine.has(f.id) && !listed.has(f.id)); }
function fixRenamed(m) { for (const [o, n] of renamed) m = renameId(m, o, n); return m; }

async function editNotebook(nbId, fn) {
  const nb = await locked(async () => {
    const nb = await kvGet('nb:' + nbId);
    if (!nb) throw new Error('Notebook not found on this device');
    nb.manifest = fixRenamed(nb.manifest);
    fn(nb);
    nb.mrev = (nb.mrev || 0) + 1;
    nb.manifestDirty = true;
    await kvSet('nb:' + nbId, nb);
    return nb;
  });
  scheduleSync(500);
  return nb;
}
// Read, change and save a notebook's record; fn returns false to skip saving.
function updateNb(nbId, fn) {
  return locked(async () => {
    const nb = await kvGet('nb:' + nbId);
    if (!nb) return null;
    if ((await fn(nb)) === false) return nb;
    await kvSet('nb:' + nbId, nb);
    return nb;
  });
}

function nextPageName(nb) {
  const word = 'Note';
  let max = 0;
  const titles = Object.values((nb.manifest && nb.manifest.notes) || {}).map(g => g.title || '');
  for (const n of [...nb.files.map(f => f.name), ...(nb.localNames || []), ...titles]) {
    const m = /^(?:Note|Page) (\d+)/.exec(n);
    if (m) max = Math.max(max, +m[1]);
  }
  return `${word} ${max + 1}.svg`;
}

// Returns { nb, id } for a new note: right after the note afterId (in its section), or at the end of
// sectionId, or at the end of the notebook. opts.first puts it at the start; opts.note is a post-it's
// colour; opts.title and opts.layout ({ view, margin }) set up a notebook note (new notes are endless).
export async function addPage(nbId, afterId, sectionId, opts = {}) {
  const pid = 'local-' + crypto.randomUUID();
  let name, id = pid;
  const nb = await editNotebook(nbId, nb => {
    if (isBoard(nb)) {
      name = nextPageName(nb);
      (nb.localNames ||= []).push(name);
    } else {
      id = 'n-' + crypto.randomUUID();
      const title = opts.title || nextPageName(nb).replace(/\.svg$/, '');
      name = pageFileName(title, 0);
      const lay = { ...NEW_NOTE, ...(opts.layout || {}) };
      nb.manifest.notes = { ...(nb.manifest.notes || {}), [id]: { title, view: lay.view, margin: lay.margin, pages: [pid] } };
    }
    nb.manifest = toManifest(nb.manifest, insertPage(nb, id, { after: afterId || null, section: sectionId || null, first: !!opts.first }));
  });
  await pagePut({ id: pid, notebookId: nbId, name, strokes: opts.strokes || [], version: null, dirty: true, rev: 1, ...(opts.note ? { note: opts.note } : {}) });
  return { nb, id, pageId: pid };
}

// Adds a blank page at the end of a note. Returns { nb, noteId, pageId } (a note of one page on its
// own gets a new id the first time).
export async function addNotePage(nbId, noteId) {
  const pid = 'local-' + crypto.randomUUID();
  let gid, name;
  const nb = await editNotebook(nbId, nb => {
    gid = ensureGroup(nb, noteId);
    const g = nb.manifest.notes[gid];
    g.pages = [...g.pages, pid];
    name = pageFileName(g.title, g.pages.length - 1);
  });
  await pagePut({ id: pid, notebookId: nbId, name, strokes: [], version: null, dirty: true, rev: 1 });
  return { nb, noteId: gid, pageId: pid };
}

// Removes a page from a note (to the Drive bin). Not the only page.
export async function removeNotePage(nbId, noteId, pageId) {
  const nb = await editNotebook(nbId, nb => {
    const g = (nb.manifest.notes || {})[noteId];
    if (!g || g.pages.length < 2) return;
    g.pages = g.pages.filter(p => p !== pageId);
    if (!pageId.startsWith('local-')) (nb.deleted ||= []).push(pageId);
    nb.files = nb.files.filter(f => f.id !== pageId);
  });
  await pageDel(pageId);
  return nb;
}

// Title, view or margin of a note. Returns { nb, noteId }.
export async function setNote(nbId, noteId, patch) {
  let gid;
  const nb = await editNotebook(nbId, nb => {
    gid = ensureGroup(nb, noteId);
    const g = nb.manifest.notes[gid];
    if (patch.title != null) g.title = String(patch.title).replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 140) || g.title;
    if (patch.view) g.view = patch.view === 'endless' ? 'endless' : 'pages';
    if (patch.margin != null) g.margin = !!patch.margin;
  });
  // Page files are renamed after the title on the next sync.
  return { nb, noteId: gid };
}

// Deletes a note (all its page files go to the Drive bin), or a post-it.
export async function deletePage(nbId, id) {
  let pages = [id];
  const nb = await editNotebook(nbId, nb => {
    const s = structure(nb);
    pages = s.unitPages(id);
    if (s.groups.has(id)) (nb.deletedNotes ||= []).push(id);
    for (const p of pages) if (!p.startsWith('local-')) (nb.deleted ||= []).push(p);
    nb.moved = (nb.moved || []).filter(x => !pages.includes(x));
    nb.files = nb.files.filter(f => !pages.includes(f.id));
    nb.manifest = toManifest(removeId(nb.manifest, id), structure({ ...nb, manifest: removeId(nb.manifest, id) }));
  });
  for (const p of pages) await pageDel(p);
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
    for (const [id, c] of s.where) {
      if (!before.has(id) || before.get(id) === c) continue;
      for (const p of s.unitPages(id)) if (!p.startsWith('local-')) moved.add(p);
    }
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
  return updateNb(nbId, nb => { nb.sections = (nb.sections || []).map(s => (s.id === id ? { ...s, name } : s)); });
}

// keepPages: the section's pages move to the notebook, where the section was. Otherwise they go
// to the Drive bin with it.
export async function deleteSection(nbId, id, keepPages) {
  const nb0 = await kvGet('nb:' + nbId);
  const s0 = structure(nb0);
  const inside = (s0.sections[id] || []).flatMap(n => s0.unitPages(n));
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
    const pages = s.sections[id] || [];
    const at = s.items.indexOf(id);
    s.items.splice(at < 0 ? s.items.length : at, 1, ...(keepPages ? pages : []));
    if (!keepPages) nb.deletedNotes = [...(nb.deletedNotes || []), ...pages.filter(n => s.groups.has(n))];
    delete s.sections[id];
    nb.sections = (nb.sections || []).filter(x => x.id !== id);
    if (keepPages) {
      nb.files = nb.files.map(f => (f.section === id ? { ...f, section: null } : f));
    } else {
      nb.files = nb.files.filter(f => f.section !== id);
    }
    nb.moved = (nb.moved || []).filter(x => !inside.includes(x));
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
    const rec = { id, notebookId: nb.id, name: file ? file.name : (local && local.name) || 'Page.svg', strokes: parsed.strokes, version, dirty: false, rev: local ? local.rev : 0, unreadable: parsed.unreadable, ...(parsed.note ? { note: parsed.note } : {}), ...(isBoard(nb) ? {} : { layout: parsed.layout }) };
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
  const snap = { id: rec.id, notebookId: rec.notebookId, name: rec.name, strokes: compact(rec.strokes), rev: rec.rev, ...extras(rec) };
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
  const svg = svgOf(nb, p);

  if (p.id.startsWith('local-')) {
    const section = structure(nb).pageWhere(p.id) || null;
    const made = await apiJson(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent(p.name || 'Page.svg')}${section ? '&section=' + encodeURIComponent(section) : ''}`, {
      method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: svg
    });
    await movePage(p.id, made.id, made.version, p.rev);
    const fresh = await updateNb(nb.id, fresh => {
      const now = structure(fresh).pageWhere(p.id) || null; // it may have been dragged meanwhile
      fresh.manifest = renameId(fresh.manifest, p.id, made.id);
      fresh.files.push({ id: made.id, name: made.name, version: made.version, section: made.section || null });
      if (now !== (made.section || null)) fresh.moved = [...(fresh.moved || []), made.id];
      fresh.localNames = (fresh.localNames || []).filter(n => n !== p.name);
      fresh.manifestDirty = true;
      fresh.mrev = (fresh.mrev || 0) + 1;
    });
    if (!fresh) return;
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
      const sec = structure(nb).pageWhere(p.id) || null;
      const made = await apiJson(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent(name)}${sec ? '&section=' + encodeURIComponent(sec) : ''}`, {
        method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: svgOf(nb, latest)
      });
      await pagePut({ id: made.id, notebookId: nb.id, name: made.name, strokes: latest.strokes, version: made.version, dirty: false, rev: 0, ...extras(latest) });
      await pagePut({ ...latest, version: null, dirty: false }); // next open downloads Drive's version
      const fresh = await updateNb(nb.id, fresh => {
        fresh.files.push({ id: made.id, name: made.name, version: made.version, section: made.section || null });
        fresh.manifest = toManifest(fresh.manifest, insertPage(fresh, made.id, { after: structure(fresh).noteOf(p.id) }));
        fresh.manifestDirty = true;
        fresh.mrev = (fresh.mrev || 0) + 1;
      });
      if (!fresh) return;
      emit('conflict', p.id, made.id, fresh);
    } else if (e.status === 404) {
      // Deleted elsewhere while edited here: it will be saved again as a new page.
      const newId = 'local-' + crypto.randomUUID();
      await movePage(p.id, newId, null, -1);
      await rmw(newId, r => r && { ...r, dirty: true });
      const fresh = await updateNb(nb.id, fresh => {
        const wasIn = structure(fresh).pageWhere(p.id) || null;
        fresh.manifest = renameId(fresh.manifest, p.id, newId);
        fresh.files = fresh.files.filter(f => f.id !== p.id);
        fresh.moved = (fresh.moved || []).filter(x => x !== p.id);
        if (structure(fresh).pageWhere(newId) === undefined) fresh.manifest = toManifest(fresh.manifest, insertPage(fresh, newId, { section: wasIn }));
        fresh.manifestDirty = true;
        fresh.mrev = (fresh.mrev || 0) + 1;
      });
      if (!fresh) return;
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
    const want = s.pageWhere(id);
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
    const fresh = await updateNb(nb.id, fresh => {
      const wantNow = structure(fresh).pageWhere(id); // still counted as moved here
      // Dragged again while this one was moving: leave it for the next round.
      if (wantNow === undefined || wantNow === section) fresh.moved = (fresh.moved || []).filter(x => x !== id);
      else again = true;
      fresh.files = fresh.files.map(x => (x.id === id ? { ...x, section } : x));
      fresh.manifestDirty = true;
    });
    if (!fresh) return;
    nb = fresh;
  }
}

// Page files are named after their note: "Title · 2.svg". Fixes any that aren't (after a rename,
// a join, or pages added).
async function renamePageFiles(view) {
  const s = structure(view);
  for (const [, g] of s.groups) {
    for (let i = 0; i < g.pages.length; i++) {
      const f = view.files.find(x => x.id === g.pages[i]);
      const want = pageFileName(g.title, i);
      if (!f || f.name === want) continue;
      try {
        await apiJson(`/api/pages/${f.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: want }) });
        f.name = want;
      } catch (e) { if (e.status !== 404) throw e; }
    }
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
  const gone = [...(nb.deletedNotes || [])];
  const merged = mergeManifest(nb.manifest, server.manifest, deleted, nb.moved || [], gone);
  const view = { ...nb, files: server.files, sections: server.sections || [], manifest: merged };
  await renamePageFiles(view);
  const manifest = toManifest(merged, structure(view), { dropLocal: true });
  const res = await apiJson(`/api/notebooks/${nb.id}/manifest`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ manifest, manifestId: server.manifestId })
  });
  const fresh = await updateNb(nb.id, fresh => {
    const unchanged = (fresh.mrev || 0) === (nb.mrev || 0);
    if (unchanged) fresh.manifest = mergeManifest(fresh.manifest, manifest, deleted, fresh.moved || [], gone);
    fresh.manifestId = res.manifestId;
    // Pages uploaded while this sync ran aren't in Drive's list from the start of it: keep them.
    const listed = new Set(server.files.map(f => f.id));
    fresh.files = [...server.files, ...justUploaded(fresh.files, listed)].filter(f => !(fresh.deleted || []).includes(f.id));
    fresh.sections = server.sections || [];
    fresh.deleted = (fresh.deleted || []).filter(id => !deleted.includes(id));
    fresh.deletedNotes = (fresh.deletedNotes || []).filter(id => !gone.includes(id));
    fresh.manifest = toManifest(fresh.manifest, structure(fresh));
    fresh.manifestDirty = !unchanged || fresh.manifest.pages.some(id => id.startsWith('local-')) || Object.values(fresh.manifest.notes || {}).some(g => g.pages.some(id => id.startsWith('local-'))) || (fresh.moved || []).length > 0;
  });
  if (!fresh) return;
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
      if (nb && (nb.manifestDirty || (nb.deleted || []).length || (nb.deletedNotes || []).length)) { setStatus('syncing'); await syncManifest(nb); }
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

/* ---------- joining notes ---------- */

// Joins notes into one, in the order given: their page files one after another, so each starts on
// a new page. Nothing is rewritten; only the notebook's manifest changes. The joined note goes where
// the first one was, and its pages move to that note's section. Returns what undoJoin needs.
export async function joinNotes(nbId, ids, { title, view = 'endless' } = {}) {
  let gid, before;
  const nb = await editNotebook(nbId, nb => {
    const s = structure(nb);
    before = { manifest: structuredClone(nb.manifest), moved: [...(nb.moved || [])], deletedNotes: [...(nb.deletedNotes || [])] };
    const infos = ids.map(id => noteInfo(nb, id));
    gid = 'n-' + crypto.randomUUID();
    const pages = infos.flatMap(n => n.pages);
    const margin = view === 'pages' && infos.some(n => n.margin && n.view === 'pages');
    const sec = s.where.get(ids[0]) ?? null;
    nb.manifest.notes = { ...(nb.manifest.notes || {}), [gid]: { title: title || infos[0].title, view, margin, pages } };
    // Out with the old notes, in with the joined one where the first was.
    for (const id of ids) if (s.groups.has(id)) (nb.deletedNotes ||= []).push(id);
    const swap = list => { const out = []; for (const x of list) { if (x === ids[0]) out.push(gid); else if (!ids.includes(x)) out.push(x); } return out; };
    s.items = swap(s.items);
    for (const k of Object.keys(s.sections)) s.sections[k] = swap(s.sections[k]);
    nb.manifest = { ...nb.manifest, items: s.items, sections: s.sections };
    const moved = new Set(nb.moved || []);
    for (const id of ids) if ((s.where.get(id) ?? null) !== sec) for (const p of s.unitPages(id)) if (!p.startsWith('local-')) moved.add(p);
    nb.moved = [...moved];
    nb.manifest = toManifest(nb.manifest, structure(nb));
  });
  return { id: gid, nb, before, ids };
}

// Puts the notes back as they were before joining.
export async function undoJoin(nbId, joined) {
  return editNotebook(nbId, nb => {
    const b = joined.before;
    nb.deletedNotes = [...new Set([...(b.deletedNotes || []), joined.id])];
    nb.manifest = { ...b.manifest, lineSpacing: nb.manifest.lineSpacing, spine: nb.manifest.spine };
    // Back to where they were in Drive too.
    nb.moved = [...new Set([...(nb.moved || []), ...(b.moved || [])])];
    const s = structure(nb);
    for (const id of joined.ids) for (const p of s.unitPages(id)) if (!p.startsWith('local-')) nb.moved.push(p);
    nb.manifest = toManifest(nb.manifest, structure(nb));
  });
}

/* ---------- copying everything to the other service ---------- */

// Copies every notebook, section, page and post-it from where notes are kept now to `to`
// ('google' or 'onedrive'). Nothing is removed from where they are now. What's been copied is
// remembered on this device, so running it again after a break carries on where it stopped.
// onStep(text) reports progress. Returns how many notebooks were copied.
export async function copyAll(to, onStep = () => {}) {
  await syncNow();
  if (await hasUnsynced()) throw new Error('Some notes haven’t been saved online yet. Connect to the internet and try again.');
  const T = { 'x-klad-store': to };
  const jsonOpts = (method, body) => ({ method, headers: { ...T, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const key = `klad-copy:${dbName}:${to}`;
  let map = {};
  try { map = JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* start again */ }
  const save = () => { try { localStorage.setItem(key, JSON.stringify(map)); } catch { /* fine */ } };

  const list = await apiJson('/api/notebooks');
  const there = new Set((await apiJson('/api/notebooks', { headers: T })).map(n => n.id));
  for (let k = 0; k < list.length; k++) {
    const nb = list[k];
    const label = nb.kind === 'postits' ? 'Post-its' : `“${nb.name}”`;
    onStep(`Copying ${label} (${k + 1} of ${list.length})…`);
    const full = await apiJson(`/api/notebooks/${encodeURIComponent(nb.id)}`);
    let tid = map[nb.id];
    if (!tid || !there.has(tid)) {
      const made = nb.kind === 'postits'
        ? await apiJson('/api/notebooks', jsonOpts('POST', { kind: 'postits' }))
        : await apiJson('/api/notebooks', jsonOpts('POST', { name: nb.name, lineSpacing: full.manifest.lineSpacing, spine: nb.spine }));
      tid = made.id;
      map = Object.fromEntries(Object.entries(map).filter(([a]) => !full.files.some(f => f.id === a) && !full.sections.some(x => x.id === a)));
      map[nb.id] = tid;
      save();
    }
    for (const sec of full.sections) {
      if (map[sec.id]) continue;
      const made = await apiJson(`/api/notebooks/${encodeURIComponent(tid)}/sections`, jsonOpts('POST', { name: sec.name }));
      map[sec.id] = made.id;
      save();
    }
    for (let i = 0; i < full.files.length; i++) {
      const f = full.files[i];
      if (map[f.id]) continue;
      onStep(`Copying ${label} (${k + 1} of ${list.length}): page ${i + 1} of ${full.files.length}…`);
      const svg = await (await api(`/api/pages/${encodeURIComponent(f.id)}`)).text();
      const sec = f.section ? map[f.section] : null;
      const made = await apiJson(`/api/notebooks/${encodeURIComponent(tid)}/pages?name=${encodeURIComponent(f.name)}${sec ? '&section=' + encodeURIComponent(sec) : ''}`, {
        method: 'POST', headers: { ...T, 'content-type': 'image/svg+xml' }, body: svg
      });
      map[f.id] = made.id;
      save();
    }
    // The order, sections and notes, with the new ids.
    let m = { ...full.manifest };
    const sections = {};
    for (const [sid, ids] of Object.entries(m.sections || {})) sections[map[sid] || sid] = ids;
    m.sections = sections;
    for (const [a, b] of Object.entries(map)) m = renameId(m, a, b);
    const target = await apiJson(`/api/notebooks/${encodeURIComponent(tid)}`, { headers: T });
    await apiJson(`/api/notebooks/${encodeURIComponent(tid)}/manifest`, jsonOpts('PUT', { manifest: { ...m, kind: nb.kind || m.kind }, manifestId: target.manifestId }));
  }
  return list.length;
}

// Where notes are kept from now on.
export async function useStorage(p) {
  await apiJson('/api/storage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ active: p }) });
}

/* ---------- importing ---------- */

// Adds a note made of the given page files (SVG text, one per page) to a notebook, at the end of
// the notebook or of a section. A title already used in the notebook gets a number: "Title 2".
// Returns the title used.
export async function importNote(nbId, { title, svgs, section = null, view = 'endless', margin = false }) {
  let nb = await kvGet('nb:' + nbId);
  if (!nb) nb = await openNotebook(nbId);
  const s = structure(nb);
  const used = new Set(s.pages.map(id => noteInfo(nb, id).title));
  let t = String(title || 'Untitled').replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 130) || 'Untitled';
  for (let n = 2, base = t; used.has(t); n++) t = `${base} ${n}`;
  const files = [];
  for (let i = 0; i < svgs.length; i++) {
    const made = await apiJson(`/api/notebooks/${encodeURIComponent(nbId)}/pages?name=${encodeURIComponent(pageFileName(t, i))}${section ? '&section=' + encodeURIComponent(section) : ''}`, {
      method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: svgs[i]
    });
    files.push({ id: made.id, name: made.name, version: made.version, section: made.section || null });
  }
  const gid = 'n-' + crypto.randomUUID();
  await editNotebook(nbId, nb => {
    nb.files = [...nb.files, ...files];
    nb.manifest.notes = { ...(nb.manifest.notes || {}), [gid]: { title: t, view: view === 'pages' ? 'pages' : 'endless', margin: !!margin, pages: files.map(f => f.id) } };
    nb.manifest = toManifest(nb.manifest, insertPage(nb, gid, { section }));
  });
  return t;
}

// A notebook's sections, from Drive (for choosing where an import goes).
export async function notebookSections(nbId) {
  const nb = await openNotebook(nbId);
  const s = structure(nb);
  return s.items.filter(id => s.sections[id]).map(id => ({ id, name: (nb.sections.find(x => x.id === id) || {}).name || 'Section' }));
}
