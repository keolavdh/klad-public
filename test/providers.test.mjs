// Runs the same API checks against Google Drive and OneDrive, then tests backup and switching.
import assert from 'node:assert/strict';
import { drive, od, kvStore, env, accessJwt, ctx, drain } from './harness.mjs';
import worker from '../src/worker.js';
let kvWrites = 0;
const realPut = env.TOKENS.put.bind(env.TOKENS);
env.TOKENS.put = async (k, v, o) => { kvWrites++; return realPut(k, v, o); };

const call = async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt());
  const r = await worker.fetch(new Request('https://notes.example.com' + path, { ...opts, headers }), env, ctx);
  return r;
};
const J = async (path, opts) => { const r = await call(path, opts); const b = await r.json(); if (!r.ok) throw Object.assign(new Error(b.error), { status: r.status, body: b }); return b; };
const put = (path, obj) => J(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) });
const post = (path, obj) => J(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) });

async function connect(p) {
  const r = await call(`/auth/${p}/start`);
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get('location'));
  if (p === 'onedrive') assert.match(loc.searchParams.get('scope'), /Files\.ReadWrite\.AppFolder/);
  const st = loc.searchParams.get('state');
  const cb = await call(`/auth/${p}/callback?state=${st}&code=c`, { headers: { cookie: `klad_state=${st}` } });
  assert.equal(cb.status, 302, await cb.text());
}

async function exercise(label) {
  const nb = await post('/api/notebooks', { name: `${label} book`, lineSpacing: 'wide', spine: '#0F766E' });
  const p1 = await J(`/api/notebooks/${nb.id}/pages?name=Page%201.svg`, { method: 'POST', body: '<svg>one</svg>' });
  const p2 = await J(`/api/notebooks/${nb.id}/pages?name=Page%202.svg`, { method: 'POST', body: '<svg>two</svg>' });
  let r = await call(`/api/pages/${encodeURIComponent(p1.id)}`);
  assert.equal(await r.text(), '<svg>one</svg>');
  const v1 = r.headers.get('x-version');
  const ok = await J(`/api/pages/${encodeURIComponent(p1.id)}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>one v2</svg>' });
  r = await call(`/api/pages/${encodeURIComponent(p1.id)}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>stale</svg>' });
  assert.equal(r.status, 409, label + ': stale write rejected');
  assert.equal((await r.json()).version, ok.version);
  await put(`/api/notebooks/${nb.id}/manifest`, { manifest: { ...nb.manifest, pages: [p1.id, p2.id] }, manifestId: nb.manifestId });
  const full = await J(`/api/notebooks/${nb.id}`);
  assert.deepEqual(full.manifest.pages, [p1.id, p2.id]);
  assert.equal(full.files.length, 2);
  const list = await J('/api/notebooks');
  const card = list.find(x => x.id === nb.id);
  assert.equal(card.pages, 2, label + ': page count');
  assert.equal(card.spine, '#0F766E', label + ': cover colour');
  await J(`/api/notebooks/${nb.id}`, { method: 'PATCH', body: JSON.stringify({ name: `${label} renamed` }) });
  await J(`/api/pages/${encodeURIComponent(p2.id)}`, { method: 'DELETE' });
  assert.equal((await J(`/api/notebooks/${nb.id}`)).files.length, 1);
  return { nb, p1 };
}

// ---- Google Drive as sync ----
await connect('google');
let st = await J('/api/status');
assert.equal(st.primary, 'google');
assert.deepEqual(st.connected, { google: true, onedrive: false });
const g = await exercise('G');
console.log('Google Drive: ok');

// ---- connect OneDrive, turn on backup, back up everything ----
await connect('onedrive');
await put('/api/settings', { backup: 'onedrive' });
let cursor = 0;
do { cursor = (await post('/api/backup/run', { notebookId: g.nb.id, cursor })).next; } while (cursor != null);
const odFiles = () => [...od.items.values()].filter(i => !i.deleted);
const odBook = odFiles().find(i => i.name === 'G renamed' && i.folder);
assert.ok(odBook, 'notebook folder copied to OneDrive');
assert.equal(odFiles().find(i => i.parent === odBook.id && i.name === 'Page 1.svg').content, '<svg>one v2</svg>');

// a new save is mirrored automatically
const gp1 = encodeURIComponent(g.p1.id);
let r = await call(`/api/pages/${gp1}`);
await J(`/api/pages/${gp1}`, { method: 'PUT', headers: { 'x-base-version': r.headers.get('x-version') }, body: '<svg>one v3</svg>' });
await drain();
assert.equal(odFiles().find(i => i.parent === odBook.id && i.name === 'Page 1.svg').content, '<svg>one v3</svg>', 'backup follows edits');
const mf = JSON.parse(odFiles().find(i => i.parent === odBook.id && i.name === '_notebook.json').content);
assert.equal(mf.pages.length, 1);
assert.ok(mf.pages[0].startsWith('OD'), 'backup manifest uses OneDrive ids');
assert.equal(mf.source.id, g.nb.id, 'backup manifest records where it came from');
st = await J('/api/status');
assert.equal(st.backupState.ok, true);
console.log('Backup to OneDrive: ok');

// ---- switch sync to OneDrive ----
await assert.rejects(put('/api/settings', { primary: 'onedrive', backup: 'google' }), /Copy your notebooks/);
const next = await put('/api/settings', { primary: 'onedrive', backup: 'google', copied: true });
assert.equal(next.epoch, 2);
// a device still on the old ids is told to refresh
r = await call('/api/notebooks', { headers: { 'x-epoch': '1' } });
assert.equal(r.status, 409);
assert.equal((await r.json()).code, 'epoch');
// and can translate its unsaved page ids
const tr = await post('/api/translate', { from: 'google', items: [{ notebook: g.nb.id, page: g.p1.id, name: 'Page 1.svg' }, { notebook: 'nope' }] });
assert.equal(tr.notebooks[g.nb.id], odBook.id);
assert.ok(tr.pages[g.p1.id].startsWith('OD'));
assert.equal(tr.notebooks.nope, null);
const map = tr.pages;
const books = await J('/api/notebooks');
assert.ok(books.some(b => b.id === odBook.id), 'OneDrive notebooks listed');
const odNb = await J(`/api/notebooks/${encodeURIComponent(odBook.id)}`);
assert.equal(odNb.files.length, 1);
// edits now go to OneDrive and back up to Google Drive
const odp = encodeURIComponent(map[g.p1.id]);

r = await call(`/api/pages/${odp}`);
assert.equal(await r.text(), '<svg>one v3</svg>');
await J(`/api/pages/${odp}`, { method: 'PUT', headers: { 'x-base-version': r.headers.get('x-version') }, body: '<svg>from onedrive</svg>' });
await drain();
assert.equal(drive.files.get(g.p1.id).content, '<svg>from onedrive</svg>', 'Google Drive is now the backup');
console.log('Switch to OneDrive: ok');

// ---- OneDrive as sync for a brand-new notebook ----
await exercise('O');
await drain();
assert.ok([...drive.files.values()].some(f => f.name === 'O renamed' && !f.trashed), 'new OneDrive notebook backed up to Google Drive');
console.log('OneDrive: ok');

// ---- Microsoft refresh tokens rotate ----
kvStore.delete('onedrive:access');
const before = kvStore.get('onedrive:refresh');
const realNow = Date.now;
Date.now = () => realNow() + 2 * 3600_000; // the cached access token has expired
await J('/api/notebooks');
Date.now = realNow;
assert.equal(kvStore.get('onedrive:refresh'), before, 'a fresh refresh token is not rewritten');
Date.now = () => realNow() + 8 * 24 * 3600_000; // a week later
await J('/api/notebooks');
Date.now = realNow;
assert.notEqual(kvStore.get('onedrive:refresh'), before, 'refresh token replaced weekly');
console.log('Refresh token rotation: ok');

// ---- a lost backup link is recovered instead of making a duplicate notebook ----
// (Google Drive is the backup now)
const gIdx = [...drive.files.values()].find(f => f.name === '_klad.json' && !f.trashed);
const odBookId = (await J('/api/notebooks')).find(b => b.name === 'O renamed').id;
const before2 = [...drive.files.values()].filter(f => f.name === 'O renamed' && !f.trashed).length;
gIdx.content = JSON.stringify({});           // forget every backup link
const odPage = (await J(`/api/notebooks/${encodeURIComponent(odBookId)}`)).files[0];
let rr = await call(`/api/pages/${encodeURIComponent(odPage.id)}`);
await J(`/api/pages/${encodeURIComponent(odPage.id)}`, { method: 'PUT', headers: { 'x-base-version': rr.headers.get('x-version') }, body: '<svg>after relink</svg>' });
await drain();
assert.equal([...drive.files.values()].filter(f => f.name === 'O renamed' && !f.trashed).length, before2, 'no duplicate backup notebook');
assert.ok([...drive.files.values()].some(f => f.content === '<svg>after relink</svg>'), 'backup still updated');
console.log('Lost backup link recovered: ok');
console.log('KV writes during the whole test run:', kvWrites);
console.log('All provider tests passed');
