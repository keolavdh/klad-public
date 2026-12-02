// OneDrive: connecting, notebooks, sections and pages in the app folder, choosing where notes live.
import assert from 'node:assert/strict';
import { od, msCalls, vaultFor, env, accessJwt, connectUser, drive } from './harness.mjs';
import worker from '../src/worker.js';

const call = async (path, opts = {}, who = 'od@example.com') => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt({ email: who }));
  return worker.fetch(new Request('https://notes.example.com' + path, { ...opts, headers, redirect: 'manual' }), env, {});
};
const J = async (path, opts, who) => { const r = await call(path, opts, who); assert.ok(r.ok, `${path} ${r.status} ${await r.clone().text()}`); return r.json(); };
const body = (o, method = 'POST') => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });

// Not connected yet: both services offered.
let st = await J('/api/status');
assert.equal(st.connected, false);
assert.deepEqual(Object.keys(st.providers), ['google', 'onedrive']);
assert.equal(st.providers.onedrive.available, true);

// Connecting OneDrive: Microsoft's sign-in, asking only for Klad's app folder.
let r = await call('/auth/onedrive/start');
assert.equal(r.status, 302);
const loc = new URL(r.headers.get('location'));
assert.equal(loc.host, 'login.microsoftonline.com');
assert.match(loc.pathname, /\/common\/oauth2\/v2\.0\/authorize$/, 'personal and work accounts');
assert.equal(loc.searchParams.get('scope'), 'Files.ReadWrite.AppFolder offline_access');
const state = loc.searchParams.get('state');
r = await call(`/auth/onedrive/callback?code=mscode-M&state=${state}`, { headers: { cookie: `klad_state=${state}` } });
assert.equal(r.status, 302);
assert.equal(r.headers.get('location'), '/?connected=onedrive');
st = await J('/api/status');
assert.equal(st.provider, 'onedrive', 'the first service connected is where notes go');
assert.equal(st.connected, true);
assert.equal(st.rootName, 'Apps › Klad');

// Notebooks, sections and pages, all inside the app folder.
const nb = await J('/api/notebooks', body({ name: 'Site visits', spine: '#1F7A7A' }));
assert.match(nb.id, /!/, 'OneDrive ids have a ! in them');
const app = [...od.items.values()].find(f => f.approot && f.owner === 'M');
assert.equal(od.items.get(nb.id).parent, app.id);
const sec = await J(`/api/notebooks/${encodeURIComponent(nb.id)}/sections`, body({ name: 'Week 1' }));
const p1 = await J(`/api/notebooks/${encodeURIComponent(nb.id)}/pages?name=${encodeURIComponent('Visit · 1.svg')}`, { method: 'POST', body: '<svg>one</svg>' });
const p2 = await J(`/api/notebooks/${encodeURIComponent(nb.id)}/pages?name=${encodeURIComponent('Visit · 2.svg')}&section=${encodeURIComponent(sec.id)}`, { method: 'POST', body: '<svg>two</svg>' });
assert.equal(p2.section, sec.id);
assert.equal(od.items.get(p2.id).parent, sec.id);
await J(`/api/notebooks/${encodeURIComponent(nb.id)}/manifest`, body({ manifest: { v: 3, lineSpacing: 'narrow', items: ['n1'], sections: {}, pages: ['n1'], notes: { n1: { title: 'Visit', view: 'endless', margin: false, pages: [p1.id, p2.id] } } }, manifestId: nb.manifestId }, 'PUT'));
let got = await J(`/api/notebooks/${encodeURIComponent(nb.id)}`);
assert.deepEqual(got.sections, [{ id: sec.id, name: 'Week 1' }]);
assert.deepEqual(got.files.map(f => [f.name, f.section]).sort(), [['Visit · 1.svg', null], ['Visit · 2.svg', sec.id]]);
assert.equal(got.manifest.notes.n1.title, 'Visit');
let list = await J('/api/notebooks');
assert.equal(list.length, 1);
assert.equal(list[0].spine, '#1F7A7A', 'cover colour from the settings file');
assert.equal(list[0].pages, 1);

// Pages: read, save with the version check, rename, move, delete to the recycle bin.
r = await call(`/api/pages/${encodeURIComponent(p1.id)}`);
assert.equal(await r.text(), '<svg>one</svg>');
const v1 = r.headers.get('x-version');
const saved = await J(`/api/pages/${encodeURIComponent(p1.id)}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>one, edited</svg>' });
assert.notEqual(saved.version, v1);
r = await call(`/api/pages/${encodeURIComponent(p1.id)}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>stale</svg>' });
assert.equal(r.status, 409, 'changed on another device');
await J(`/api/pages/${encodeURIComponent(p1.id)}`, body({ name: 'Penrith · 1.svg' }, 'PATCH'));
assert.equal(od.items.get(p1.id).name, 'Penrith · 1.svg');
await J(`/api/pages/${encodeURIComponent(p2.id)}`, body({ notebook: nb.id, section: null }, 'PATCH'));
assert.equal(od.items.get(p2.id).parent, nb.id);
await J(`/api/pages/${encodeURIComponent(p2.id)}`, { method: 'DELETE' });
assert.equal(od.items.get(p2.id).deleted, true);
got = await J(`/api/notebooks/${encodeURIComponent(nb.id)}`);
assert.deepEqual(got.files.map(f => f.name), ['Penrith · 1.svg']);

// Sections: rename, delete keeping pages.
await J(`/api/sections/${encodeURIComponent(sec.id)}`, body({ name: 'Week one' }, 'PATCH'));
const p3 = await J(`/api/notebooks/${encodeURIComponent(nb.id)}/pages?name=x.svg&section=${encodeURIComponent(sec.id)}`, { method: 'POST', body: '<svg/>' });
await J(`/api/sections/${encodeURIComponent(sec.id)}?keep=1&notebook=${encodeURIComponent(nb.id)}`, { method: 'DELETE' });
assert.equal(od.items.get(p3.id).parent, nb.id);
assert.equal(od.items.get(sec.id).deleted, true);

// Cover colour and notebook name.
await J(`/api/notebooks/${encodeURIComponent(nb.id)}`, body({ name: 'Visits', spine: '#F66002' }, 'PATCH'));
list = await J('/api/notebooks');
assert.deepEqual([list[0].name, list[0].spine], ['Visits', '#F66002']);

// The post-it board.
const board = await J('/api/notebooks', body({ kind: 'postits' }));
const again = await J('/api/notebooks', body({ kind: 'postits' }));
assert.equal(board.id, again.id);
assert.equal((await J('/api/notebooks')).find(n => n.id === board.id).kind, 'postits');

// Microsoft's refresh tokens change each time; the newest is kept.
const v = vaultFor('od@example.com');
const before = msCalls.token;
await v.token('onedrive', true);
assert.equal(msCalls.token, before + 1);
assert.equal(await v.ctx.storage.get('refresh:onedrive'), 'ms-rt-M-2');

// Copying across: Google Drive connected too, reached with x-klad-store, without switching.
await vaultFor('od@example.com').ctx.storage.put('refresh', 'rt-G');
st = await J('/api/status');
assert.equal(st.provider, 'onedrive');
assert.equal(st.providers.google.connected, true);
const gnb = await J('/api/notebooks', { ...body({ name: 'Copied' }), headers: { 'content-type': 'application/json', 'x-klad-store': 'google' } });
assert.ok(drive.files.has(gnb.id), 'made in Google Drive');
assert.ok(!(await J('/api/notebooks')).some(n => n.name === 'Copied'), 'not in OneDrive');
// Switch to Google Drive.
await J('/api/storage', body({ active: 'google' }));
assert.equal((await J('/api/status')).provider, 'google');
assert.ok((await J('/api/notebooks')).some(n => n.name === 'Copied'));
// Disconnecting the one in use moves to the other.
await J('/auth/google/disconnect', { method: 'POST' });
st = await J('/api/status');
assert.equal(st.provider, 'onedrive');
assert.equal(st.providers.google.connected, false);
// Switching to a service that isn't connected is refused.
assert.equal((await call('/api/storage', body({ active: 'google' }))).status, 401);

// People who only ever used Google Drive carry on as before.
await connectUser('old@example.com', 'rt1');
st = await J('/api/status', undefined, 'old@example.com');
assert.equal(st.provider, 'google');
assert.equal(st.connected, true);
console.log('OneDrive tests passed');
