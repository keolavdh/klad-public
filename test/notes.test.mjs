// Notes of several A4 pages: file format, page counts, PDF pages, joining offsets, and renaming on save.
import assert from 'node:assert/strict';
import { drive, connectUser, env, accessJwt } from './harness.mjs';
import worker from '../src/worker.js';
import * as ink from '../public/js/ink.js';
import { structure, toManifest, mergeManifest, renameId } from '../public/js/structure.js';

const H = ink.PAGE_H;
const line = (y0, y1) => ({ t: 'pen', c: '#112233', w: 2, p: [100, y0, 0.5, 120, (y0 + y1) / 2, 0.5, 140, y1, 0.5] });

// Page counts come from how far down the writing reaches.
assert.equal(ink.contentPages([]), 1);
assert.equal(ink.contentPages([line(100, 200)]), 1);
assert.equal(ink.contentPages([line(H - 40, H + 60)]), 2, 'a sketch across the break counts both pages');
assert.equal(ink.contentPages([line(2 * H + 300, 2 * H + 400)]), 3);
assert.equal(ink.filePages([line(100, 200)], { view: 'pages', margin: true, pages: 4 }), 4, 'A4 pages view keeps its blank pages');
assert.equal(ink.filePages([line(100, 200)], { view: 'endless', margin: false, pages: 4 }), 1, 'endless keeps none');

// Layouts: old files have none and stay single pages with a margin.
assert.deepEqual(ink.validLayout(undefined), { view: 'pages', margin: true, pages: 1 });
assert.deepEqual(ink.validLayout({ view: 'endless', margin: false, pages: 3 }), { view: 'endless', margin: false, pages: 3 });
assert.deepEqual(ink.validLayout({ view: 'odd', pages: 9999 }), { view: 'pages', margin: true, pages: 1 });

// SVG round trip of a 3-page endless note with no margin line.
const strokes = [line(100, 200), line(H - 40, H + 60), line(2 * H + 300, 2 * H + 400)];
const svg = ink.toSVG(strokes, 'narrow', null, { view: 'endless', margin: false, pages: 1 });
assert.match(svg, /viewBox="0 0 794 3369"/, 'three A4 pages tall');
assert.doesNotMatch(svg, /stroke="#E8A9A9"/, 'no margin line');
const back = ink.fromSVG(svg);
assert.equal(back.strokes.length, 3);
assert.deepEqual(back.layout, { view: 'endless', margin: false, pages: 3 });
assert.match(ink.toSVG([line(1, 2)], 'narrow', null, { view: 'pages', margin: true, pages: 1 }), /stroke="#E8A9A9"/, 'margin when asked');
// Old single-page files still read.
const old = ink.toSVG([line(100, 200)], 'wide').replace(/,"layout":\{[^}]*\}/, '');
assert.deepEqual(ink.fromSVG(old).layout, ink.LEGACY_LAYOUT);
// A post-it has no layout and stays square.
assert.match(ink.toSVG([], 'narrow', '#FFF2A8'), /viewBox="0 0 600 600"/);

// PDF pages: each A4 page gets the writing on it, moved to the top; the crossing sketch is on both.
const pdfPages = ink.notePDFPages(strokes, 'narrow', { view: 'endless', margin: false, pages: 1 });
assert.equal(pdfPages.length, 3);
assert.deepEqual(pdfPages.map(p => p.strokes.length), [2, 1, 1]);
assert.equal(pdfPages[2].strokes[0].p[1], 300, 'third page writing moved to its own page');
assert.equal(pdfPages[0].margin, false);
const pdf = ink.buildPDF(pdfPages, true);
const text = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
assert.equal((text.match(/\/Type \/Page\b/g) || []).length, 3, 'three PDF pages');

// Screen geometry of the A4 pages view: gaps between sheets, strokes stay on their sheet.
const g = ink.geometry('pages', 3);
assert.equal(g.height, 3 * H + 2 * ink.PAGE_GAP);
assert.equal(g.toDisp(H + 10), H + 10 + ink.PAGE_GAP);
assert.equal(g.toNote(H + ink.PAGE_GAP + 10), H + 10);
assert.equal(g.toNote(H + 5, 0), H, 'kept on the page it started on');
assert.equal(g.pageAt(H + ink.PAGE_GAP + 1), 1);
const e = ink.geometry('endless', 3);
assert.equal(e.height, 3 * H);
assert.equal(e.toNote(H + 5, 0), H + 5, 'endless strokes cross breaks freely');
console.log('note format tests passed');

// Notes made of page files.
{
  const files = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id + '.svg', section: null }));
  const nb = { files, sections: [], manifest: { items: ['n1', 'c', 'd'], sections: {}, notes: { n1: { title: 'Visit', view: 'endless', margin: false, pages: ['a', 'b'] } } } };
  let s = structure(nb);
  assert.deepEqual(s.pages, ['n1', 'c', 'd', 'e'], 'a note of two pages, two of one page, and a file nobody listed');
  assert.deepEqual(s.unitPages('n1'), ['a', 'b']);
  assert.equal(s.noteOf('b'), 'n1');
  // A page listed both on its own and in a note belongs to the note.
  s = structure({ ...nb, manifest: { ...nb.manifest, items: ['n1', 'b', 'c'] } });
  assert.deepEqual(s.pages, ['n1', 'c', 'd', 'e']);
  // Deleted page files drop out of the note; a note with none left disappears.
  s = structure({ ...nb, deleted: ['a', 'b'] });
  assert.deepEqual(s.pages, ['c', 'd', 'e']);
  // Joining on this device (n1 gone, n2 new) wins over Drive's older manifest.
  const local = toManifest({ ...nb.manifest, items: ['n2', 'd'], notes: { n2: { title: 'Both', view: 'pages', margin: true, pages: ['a', 'b', 'c'] } } },
    structure({ ...nb, deletedNotes: ['n1'], manifest: { ...nb.manifest, items: ['n2', 'd'], notes: { n1: nb.manifest.notes.n1, n2: { title: 'Both', view: 'pages', margin: true, pages: ['a', 'b', 'c'] } } } }));
  assert.ok(!local.notes.n1, 'the old note is gone from the manifest');
  const merged = mergeManifest(local, nb.manifest, [], [], ['n1']);
  s = structure({ ...nb, manifest: merged });
  assert.deepEqual(s.pages, ['n2', 'd', 'e'], s.pages);
  assert.deepEqual(s.unitPages('n2'), ['a', 'b', 'c']);
  // A page another device added to the note joins it, after the page it followed there.
  const theirs = { ...nb.manifest, notes: { n1: { ...nb.manifest.notes.n1, pages: ['a', 'x', 'b'] } } };
  const m2 = mergeManifest(nb.manifest, theirs);
  assert.deepEqual(m2.notes.n1.pages, ['a', 'x', 'b']);
  // A page uploaded from this device keeps its place in its note.
  assert.deepEqual(renameId({ notes: { n1: { pages: ['local-1', 'b'] } } }, 'local-1', 'f9').notes.n1.pages, ['f9', 'b']);
  // A note whose pages are all still on this device keeps its title in the manifest sent to Drive.
  const kept = toManifest({ notes: { n3: { title: 'New', view: 'endless', margin: false, pages: ['local-9'] } } }, structure({ files: [], sections: [], manifest: { items: ['n3'], notes: { n3: { title: 'New', view: 'endless', margin: false, pages: ['local-9'] } } } }), { dropLocal: true });
  assert.deepEqual(kept.notes.n3, { title: 'New', view: 'endless', margin: false, pages: [] });
  assert.deepEqual(kept.items, ['n3']);
  console.log('note structure tests passed');
}

// Renaming a note: the save carries the new title and Drive's file is renamed with it.
const call = async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt());
  return worker.fetch(new Request('https://notes.example.com' + path, { ...opts, headers }), env, {});
};
const J = async (path, opts) => { const r = await call(path, opts); assert.ok(r.ok, `${path} ${r.status} ${await r.clone().text()}`); return r.json(); };
await connectUser();
const nb = await J('/api/notebooks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Site visits' }) });
const pg = await J(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent('Note 1.svg')}`, { method: 'POST', body: svg });
const r1 = await J(`/api/pages/${pg.id}?name=${encodeURIComponent('Penrith: rear boundary')}`, { method: 'PUT', body: svg });
assert.equal(r1.name, 'Penrith- rear boundary.svg', 'title cleaned for file names');
assert.equal(drive.files.get(pg.id).name, 'Penrith- rear boundary.svg');
const r2 = await J(`/api/pages/${pg.id}`, { method: 'PUT', body: svg });
assert.equal(r2.name, 'Penrith- rear boundary.svg', 'a save without a title leaves the name');
const list = await J(`/api/notebooks/${nb.id}`);
assert.equal(list.files[0].name, 'Penrith- rear boundary.svg');
console.log('note rename tests passed');
