import assert from 'node:assert/strict';
import { drive, connectUser, env, accessJwt } from './harness.mjs';
import worker from '../src/worker.js';
import { structure, mergeManifest, toManifest, insertPage } from '../public/js/structure.js';

const call = async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt());
  return worker.fetch(new Request('https://notes.example.com' + path, { ...opts, headers }), env, {});
};
const J = async (path, opts) => { const r = await call(path, opts); assert.ok(r.ok, `${path} ${r.status} ${await r.clone().text()}`); return r.json(); };
const body = o => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });

await connectUser();

const nb = await J('/api/notebooks', body({ name: 'Uni' }));
const sec = await J(`/api/notebooks/${nb.id}/sections`, body({ name: 'Week 1' }));
assert.equal(sec.name, 'Week 1');
const top = await J(`/api/notebooks/${nb.id}/pages?name=Page%201.svg`, { method: 'POST', body: '<svg/>' });
const inSec = await J(`/api/notebooks/${nb.id}/pages?name=Page%202.svg&section=${sec.id}`, { method: 'POST', body: '<svg/>' });
assert.equal(inSec.section, sec.id);
assert.ok(drive.files.get(inSec.id).parents.includes(sec.id), 'page file is in the section folder');

// A section of a different notebook is refused.
const other = await J('/api/notebooks', body({ name: 'Other' }));
assert.equal((await call(`/api/notebooks/${other.id}/pages?name=x.svg&section=${sec.id}`, { method: 'POST', body: '<svg/>' })).status, 404);

let got = await J(`/api/notebooks/${nb.id}`);
assert.deepEqual(got.sections, [{ id: sec.id, name: 'Week 1' }]);
assert.equal(got.files.find(f => f.id === top.id).section, null);
assert.equal(got.files.find(f => f.id === inSec.id).section, sec.id);

// Move a page into the section and back out.
await J(`/api/pages/${top.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notebook: nb.id, section: sec.id }) });
assert.ok(drive.files.get(top.id).parents.includes(sec.id));
await J(`/api/pages/${top.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notebook: nb.id, section: null }) });
assert.deepEqual(drive.files.get(top.id).parents, [nb.id]);

// Rename
await J(`/api/sections/${sec.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Week one' }) });
assert.equal(drive.files.get(sec.id).name, 'Week one');

// Delete, keeping pages: the page moves up to the notebook.
await J(`/api/sections/${sec.id}?keep=1&notebook=${nb.id}`, { method: 'DELETE' });
assert.deepEqual(drive.files.get(inSec.id).parents, [nb.id]);
got = await J(`/api/notebooks/${nb.id}`);
assert.equal(got.sections.length, 0);
assert.equal(got.files.length, 2);

// Delete with pages: they go with the folder.
const s2 = await J(`/api/notebooks/${nb.id}/sections`, body({ name: 'Scrap' }));
await J(`/api/notebooks/${nb.id}/pages?name=Gone.svg&section=${s2.id}`, { method: 'POST', body: '<svg/>' });
await J(`/api/sections/${s2.id}`, { method: 'DELETE' });
got = await J(`/api/notebooks/${nb.id}`);
assert.equal(got.files.length, 2, 'pages in a deleted section are gone');

/* ---- structure ---- */
const files = [
  { id: 'p1', name: 'Page 1.svg', section: null },
  { id: 'p2', name: 'Page 2.svg', section: 'S' },
  { id: 'p3', name: 'Page 3.svg', section: 'S' },
  { id: 'p4', name: 'Page 4.svg', section: null }
];
const sections = [{ id: 'S', name: 'Sec' }, { id: 'T', name: 'Empty' }];
let s = structure({ files, sections, manifest: { items: ['p1', 'S', 'p4'], sections: { S: ['p3', 'p2'] } } });
assert.deepEqual(s.items, ['p1', 'S', 'p4', 'T'], 'unlisted section appended');
assert.deepEqual(s.pages, ['p1', 'p3', 'p2', 'p4']);

// Old (v1) manifest: everything top level, Drive puts p2/p3 in S.
s = structure({ files, sections: [sections[0]], manifest: { pages: ['p1', 'p2', 'p3', 'p4'] } });
assert.deepEqual(s.items, ['p1', 'p4', 'S']);
assert.deepEqual(s.sections.S, ['p2', 'p3']);

// Another device moved p1 into S (Drive says so); this device's merged order lists it in both.
const f2 = files.map(f => (f.id === 'p1' ? { ...f, section: 'S' } : f));
const merged = mergeManifest({ items: ['p1', 'S', 'p4'], sections: { S: ['p2', 'p3'] } }, { items: ['S', 'p4'], sections: { S: ['p2', 'p1', 'p3'] } });
s = structure({ files: f2, sections: [sections[0]], manifest: merged });
assert.deepEqual(s.items, ['S', 'p4']);
assert.deepEqual(s.sections.S, ['p2', 'p1', 'p3'], 'keeps the position the other device gave it');

// This device moved p4 into S (not synced yet): local placement wins over Drive and the server order.
const local = { items: ['p1', 'S'], sections: { S: ['p2', 'p4', 'p3'] } };
const m2 = mergeManifest(local, { items: ['p1', 'S', 'p4'], sections: { S: ['p2', 'p3'] } }, [], ['p4']);
s = structure({ files, sections: [sections[0]], manifest: m2, moved: ['p4'] });
assert.deepEqual(s.items, ['p1', 'S']);
assert.deepEqual(s.sections.S, ['p2', 'p4', 'p3']);

// New page after a page in a section lands in that section.
s = insertPage({ files, sections: [sections[0]], manifest: { items: ['p1', 'S', 'p4'], sections: { S: ['p2', 'p3'] } } }, 'local-x', { after: 'p2' });
assert.deepEqual(s.sections.S, ['p2', 'local-x', 'p3']);
assert.deepEqual(toManifest({}, s, { dropLocal: true }).sections.S, ['p2', 'p3']);

console.log('sections tests passed');

/* ---- fonts ---- */
import { fontStats } from './harness.mjs';
let r = await call('/api/font?family=Inter');
assert.equal(r.status, 200);
assert.ok((await r.arrayBuffer()).byteLength > 10000);
assert.equal(fontStats.uas[0], 'Mozilla/4.0');
await call('/api/font?family=Inter');
assert.equal(fontStats.files, 1, 'second request comes from the edge cache');
assert.equal((await call('/api/font?family=Not%20A%20Font')).status, 404);
assert.equal((await call('/api/font?family=%3Cscript%3E')).status, 400);
console.log('font route tests passed');
