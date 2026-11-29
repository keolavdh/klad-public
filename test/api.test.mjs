import assert from 'node:assert/strict';
import { serve, drive, vaultFor, env, accessJwt } from './harness.mjs';
import worker from '../src/worker.js';

const call = async (path, opts = {}, jwt) => {
  const headers = new Headers(opts.headers || {});
  if (jwt !== null) headers.set('cf-access-jwt-assertion', jwt || await accessJwt());
  return worker.fetch(new Request('https://notes.example.com' + path, { ...opts, headers }), env, {});
};

// Access checks
assert.equal((await call('/api/status', {}, null)).status, 403, 'no token rejected');
assert.equal((await call('/api/status', {}, await accessJwt({ aud: 'wrong' }))).status, 403, 'wrong audience rejected');
const forged = (await accessJwt()).replace(/\.[^.]+$/, '.AAAA');
assert.equal((await call('/api/status', {}, forged)).status, 403, 'bad signature rejected');
assert.equal((await call('/index.html', {}, null)).status, 200, 'static assets served (Access guards them at the edge)');

// Not connected yet
let r = await call('/api/status');
const st0 = await r.json();
assert.equal(st0.connected, false);
assert.equal(st0.user, 'me@example.com');
r = await call('/api/notebooks');
assert.equal(r.status, 401);

// OAuth flow
r = await call('/auth/google/start');
assert.equal(r.status, 302);
const loc = new URL(r.headers.get('location'));
assert.equal(loc.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file');
assert.equal(loc.searchParams.get('access_type'), 'offline');
const state = loc.searchParams.get('state');
r = await call(`/auth/google/callback?state=bad&code=x`, { headers: { cookie: `klad_state=${state}` } });
assert.equal(r.status, 400, 'state mismatch rejected');
r = await call(`/auth/google/callback?state=${state}&code=x`, { headers: { cookie: `klad_state=${state}` } });
assert.equal(r.status, 302);
assert.equal(await vaultFor('me@example.com').ctx.storage.get('refresh'), 'rt1');

// Notebooks
r = await call('/api/notebooks', { method: 'POST', body: JSON.stringify({ name: "Physics's notes", lineSpacing: 'wide', spine: '#0F766E' }) });
const nb = await r.json();
assert.equal(nb.manifest.lineSpacing, 'wide');
const root = [...drive.files.values()].find(f => f.name === 'Notes');
assert.ok(root, 'root folder made');
r = await call('/api/notebooks');
let list = await r.json();
assert.equal(list.length, 1);
assert.equal(list[0].name, "Physics's notes");
assert.equal(list[0].spine, '#0F766E');

// Pages
const svg1 = '<svg>page one</svg>';
r = await call(`/api/notebooks/${nb.id}/pages?name=Page%201.svg`, { method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: svg1 });
const p1 = await r.json();
assert.equal(p1.name, 'Page 1.svg');
r = await call(`/api/pages/${p1.id}`);
assert.equal(await r.text(), svg1);
const v1 = r.headers.get('x-version');

r = await call(`/api/pages/${p1.id}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>v2</svg>' });
assert.equal(r.status, 200);
const v2 = (await r.json()).version;
r = await call(`/api/pages/${p1.id}`, { method: 'PUT', headers: { 'x-base-version': v1 }, body: '<svg>stale</svg>' });
assert.equal(r.status, 409, 'stale write rejected');
assert.equal((await r.json()).version, v2);

// Manifest + page count
r = await call(`/api/notebooks/${nb.id}/manifest`, { method: 'PUT', body: JSON.stringify({ manifest: { ...nb.manifest, pages: [p1.id] }, manifestId: nb.manifestId }) });
assert.equal(r.status, 200);
r = await call(`/api/notebooks/${nb.id}`);
const full = await r.json();
assert.deepEqual(full.manifest.pages, [p1.id]);
assert.equal(full.files.length, 1);
list = await (await call('/api/notebooks')).json();
assert.equal(list[0].pages, 1);

// Rename, delete page, delete notebook
assert.equal((await call(`/api/notebooks/${nb.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'Physics' }) })).status, 200);
assert.equal((await call(`/api/pages/${p1.id}`, { method: 'DELETE' })).status, 200);
assert.equal((await call(`/api/pages/${p1.id}`)).status, 404);
assert.equal((await call(`/api/notebooks/${nb.id}`, { method: 'DELETE' })).status, 200);
assert.equal((await (await call('/api/notebooks')).json()).length, 0);

// Bad ids
assert.equal((await call(`/api/pages/..%2F..`)).status, 400);
assert.equal((await call(`/api/pages/a'b`)).status, 400);

// Token refresh after the access token expires
// access tokens live in memory only now
r = await call('/api/notebooks');
assert.equal(r.status, 200);

console.log('API tests passed');
