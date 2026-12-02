// A notebook holds notes and sections. Sections are folders (one level deep) in the notebook's folder.
// A note is one or more A4 page files. Each page is its own SVG file; the manifest says which pages
// make up a note, its title, and how it's shown.
//
// The notebook's manifest keeps:
//   items    – the top level, in order: note ids and section ids
//   sections – { sectionId: [note ids in order] }
//   pages    – every note in reading order (what the editor's arrows step through)
//   notes    – { noteId: { title, view: 'endless' | 'pages', margin, pages: [page file ids in order] } }
//
// A page file that isn't in `notes` is a note of one page on its own, and its id is the note's id
// (every page made before notes existed is one of these). Its title is its file name.
// Which section a note is in comes from where its first page's file is, except for notes this device
// has moved and not yet synced (nb.moved), where the local placement wins.

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

export function structure(nb) {
  const m = nb.manifest || {};
  const deleted = new Set(nb.deleted || []);
  const gone = new Set(nb.deletedNotes || []);
  const lists = new Map((nb.sections || []).map(s => [s.id, []]));
  const fileSec = new Map();
  for (const f of nb.files || []) {
    if (!deleted.has(f.id)) fileSec.set(f.id, f.section && lists.has(f.section) ? f.section : null);
  }
  const exists = p => typeof p === 'string' && !deleted.has(p) && !lists.has(p) && (fileSec.has(p) || p.startsWith('local-'));

  // Notes of several pages (or with their own title and layout).
  const groups = new Map(), groupOf = new Map();
  for (const [gid, g] of Object.entries(m.notes || {})) {
    if (gone.has(gid) || !g || !Array.isArray(g.pages)) continue;
    const pages = g.pages.filter(p => exists(p) && !groupOf.has(p));
    if (!pages.length) continue;
    pages.forEach(p => groupOf.set(p, gid));
    groups.set(gid, { title: g.title, view: g.view, margin: g.margin, pages });
  }
  const unitPages = id => (groups.has(id) ? groups.get(id).pages : [id]);
  const isUnit = id => typeof id === 'string' && (groups.has(id) || (exists(id) && !groupOf.has(id)));
  const unitSec = id => { for (const p of unitPages(id)) if (fileSec.has(p)) return fileSec.get(p); return undefined; };
  const moved = new Set(nb.moved || []);
  const unitMoved = id => moved.has(id) || unitPages(id).some(p => moved.has(p));

  // Every place the manifest mentions each note (one can be listed twice after two devices' orders merge).
  const topSrc = m.items || m.pages || [];
  const secSrc = Object.entries(m.sections || {}).map(([sid, ids]) => [lists.has(sid) ? sid : null, ids || []]);
  const claims = new Map();
  const claim = (id, c) => { if (isUnit(id)) (claims.get(id) || claims.set(id, []).get(id)).push(c); };
  topSrc.forEach(id => claim(id, null));
  secSrc.forEach(([c, ids]) => ids.forEach(id => claim(id, c)));

  const chosen = new Map();
  for (const [id, cands] of claims) { const f = unitSec(id); chosen.set(id, unitMoved(id) || f === undefined ? cands[0] : f); }

  const top = [];
  const where = new Map();
  const put = (id, c) => { if (where.has(id)) return; where.set(id, c); (c ? lists.get(c) : top).push(id); };
  for (const id of topSrc) {
    if (lists.has(id)) { if (!top.includes(id)) top.push(id); } else if (chosen.get(id) === null) put(id, null);
  }
  for (const [c, ids] of secSrc) for (const id of ids) if (chosen.has(id) && chosen.get(id) === c) put(id, c);
  // Notes whose section changed on another device: to the end of their new section.
  for (const [id, c] of chosen) put(id, c);
  // Notes the manifest's order doesn't mention yet.
  for (const gid of groups.keys()) if (!where.has(gid)) put(gid, unitSec(gid) ?? null);
  // Page files the manifest doesn't mention (conflict copies, files added in Drive itself), by name.
  (nb.files || []).filter(f => isUnit(f.id) && !where.has(f.id)).sort(byName).forEach(f => put(f.id, fileSec.get(f.id)));
  // Sections the manifest doesn't mention yet, by name.
  (nb.sections || []).filter(s => !top.includes(s.id)).sort(byName).forEach(s => top.push(s.id));

  const sections = Object.fromEntries(lists);
  const pages = top.flatMap(id => (lists.has(id) ? lists.get(id) : [id]));
  // The note a page file belongs to, and the section a page file should be in.
  const noteOf = p => groupOf.get(p) || p;
  const pageWhere = p => where.get(noteOf(p));
  return { items: top, sections, pages, where, groups, unitPages, noteOf, pageWhere, gone };
}

// The manifest to keep, from a structure.
export function toManifest(base, s, { dropLocal = false } = {}) {
  const keep = id => !dropLocal || !String(id).startsWith('local-');
  const sections = {};
  for (const [sid, ids] of Object.entries(s.sections)) sections[sid] = ids.filter(keep);
  // Notes keep their settings even while their pages are only on this device.
  const notes = {};
  for (const [gid, g] of Object.entries(base.notes || {})) if (!(s.gone && s.gone.has(gid)) && g && Array.isArray(g.pages)) notes[gid] = { ...g, pages: g.pages.filter(keep) };
  for (const [gid, g] of s.groups || []) notes[gid] = { ...(notes[gid] || {}), title: g.title, view: g.view, margin: g.margin, pages: g.pages.filter(keep) };
  return { ...base, v: 3, items: s.items.filter(keep), sections, pages: s.pages.filter(keep), notes };
}

// Combines this device's order with Drive's. This device's order wins; anything new from Drive
// goes in after the item it follows there. Notes this device has moved keep their local place.
export function mergeOrder(local, server, deleted = [], skip = []) {
  const out = local.filter(id => !deleted.includes(id));
  server.forEach((id, i) => {
    if (out.includes(id) || deleted.includes(id) || skip.includes(id)) return;
    const prev = server[i - 1];
    const at = prev ? out.indexOf(prev) : -1;
    out.splice(at + 1, 0, id);
  });
  return out;
}

// gone: notes this device removed (joined into another, or deleted).
export function mergeManifest(local, server, deleted = [], moved = [], gone = []) {
  const L = local || {}, R = server || {};
  const skip = [...deleted, ...gone];
  const sections = {};
  for (const sid of new Set([...Object.keys(L.sections || {}), ...Object.keys(R.sections || {})])) {
    sections[sid] = mergeOrder((L.sections || {})[sid] || [], (R.sections || {})[sid] || [], skip, moved);
  }
  const notes = {};
  const LN = L.notes || {}, RN = R.notes || {};
  for (const gid of new Set([...Object.keys(LN), ...Object.keys(RN)])) {
    if (gone.includes(gid)) continue;
    const l = LN[gid], r = RN[gid];
    notes[gid] = l && r ? { ...r, ...l, pages: mergeOrder(l.pages || [], r.pages || [], deleted) } : { ...(l || r) };
  }
  return {
    ...R, ...L,
    items: mergeOrder(L.items || L.pages || [], R.items || R.pages || [], skip, moved),
    sections,
    pages: mergeOrder(L.pages || [], R.pages || [], skip, moved),
    notes
  };
}

export function renameId(manifest, oldId, newId) {
  const sw = x => (x === oldId ? newId : x);
  const sections = {};
  for (const [sid, ids] of Object.entries(manifest.sections || {})) sections[sid] = (ids || []).map(sw);
  const notes = {};
  for (const [gid, g] of Object.entries(manifest.notes || {})) notes[gid] = { ...g, pages: (g.pages || []).map(sw) };
  return { ...manifest, items: (manifest.items || manifest.pages || []).map(sw), sections, pages: (manifest.pages || []).map(sw), notes };
}

// Puts a note right after another note (in that note's section), or at the end of a section
// (sectionId) or of the top level (neither).
export function insertPage(nb, id, { after = null, section = null, first = false } = {}) {
  const s = structure(nb);
  for (const list of [s.items, ...Object.values(s.sections)]) { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); }
  let c = section && s.sections[section] ? section : null;
  if (after && s.where.has(after)) c = s.where.get(after);
  const list = c ? s.sections[c] : s.items;
  const at = after ? list.indexOf(after) : -1;
  if (at >= 0) list.splice(at + 1, 0, id); else if (first) list.unshift(id); else list.push(id);
  s.pages = s.items.flatMap(x => (s.sections[x] ? s.sections[x] : [x]));
  s.where.set(id, c);
  return s;
}

// A page file's name for a note: "Title · 2.svg" (just "Title.svg" for a note of one page on its own).
export const pageFileName = (title, i) => `${String(title || 'Untitled').replace(/[\\/:*?"<>|]/g, '-').slice(0, 140)} · ${i + 1}.svg`;
