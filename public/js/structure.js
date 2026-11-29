// A notebook holds pages and sections. Sections are Drive subfolders (one level deep), each holding pages.
//
// The notebook's manifest keeps the order:
//   items    – the top level, in order: page ids and section ids
//   sections – { sectionId: [page ids in order] }
//   pages    – every page in reading order (what the pager steps through)
//
// Which section a page is in comes from Drive (the folder its file is in), except for pages this
// device has moved and not yet synced (nb.moved), where the local placement wins.

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

export function structure(nb) {
  const m = nb.manifest || {};
  const deleted = new Set(nb.deleted || []);
  const lists = new Map((nb.sections || []).map(s => [s.id, []]));
  const fileSec = new Map();
  for (const f of nb.files || []) {
    if (!deleted.has(f.id)) fileSec.set(f.id, f.section && lists.has(f.section) ? f.section : null);
  }
  const moved = new Set(nb.moved || []);
  const isPage = id => typeof id === 'string' && !deleted.has(id) && !lists.has(id) && (fileSec.has(id) || id.startsWith('local-'));

  // Every place the manifest mentions each page (a page can be listed twice after two devices' orders merge).
  const topSrc = m.items || m.pages || [];
  const secSrc = Object.entries(m.sections || {}).map(([sid, ids]) => [lists.has(sid) ? sid : null, ids || []]);
  const claims = new Map();
  const claim = (id, c) => { if (isPage(id)) (claims.get(id) || claims.set(id, []).get(id)).push(c); };
  topSrc.forEach(id => claim(id, null));
  secSrc.forEach(([c, ids]) => ids.forEach(id => claim(id, c)));

  const chosen = new Map();
  for (const [id, cands] of claims) chosen.set(id, moved.has(id) || !fileSec.has(id) ? cands[0] : fileSec.get(id));

  const top = [];
  const where = new Map();
  const put = (id, c) => { if (where.has(id)) return; where.set(id, c); (c ? lists.get(c) : top).push(id); };
  for (const id of topSrc) {
    if (lists.has(id)) { if (!top.includes(id)) top.push(id); } else if (chosen.get(id) === null) put(id, null);
  }
  for (const [c, ids] of secSrc) for (const id of ids) if (chosen.has(id) && chosen.get(id) === c) put(id, c);
  // Pages whose section changed on another device: to the end of their new section.
  for (const [id, c] of chosen) put(id, c);
  // Page files the manifest doesn't mention (conflict copies, files added in Drive itself), by name.
  (nb.files || []).filter(f => isPage(f.id) && !where.has(f.id)).sort(byName).forEach(f => put(f.id, fileSec.get(f.id)));
  // Sections the manifest doesn't mention yet, by name.
  (nb.sections || []).filter(s => !top.includes(s.id)).sort(byName).forEach(s => top.push(s.id));

  const sections = Object.fromEntries(lists);
  const pages = top.flatMap(id => (lists.has(id) ? lists.get(id) : [id]));
  return { items: top, sections, pages, where };
}

// The manifest to keep, from a structure.
export function toManifest(base, s, { dropLocal = false } = {}) {
  const keep = id => !dropLocal || !String(id).startsWith('local-');
  const sections = {};
  for (const [sid, ids] of Object.entries(s.sections)) sections[sid] = ids.filter(keep);
  return { ...base, v: 2, items: s.items.filter(keep), sections, pages: s.pages.filter(keep) };
}

// Combines this device's order with Drive's. This device's order wins; anything new from Drive
// goes in after the item it follows there. Pages this device has moved keep their local place.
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

export function mergeManifest(local, server, deleted = [], moved = []) {
  const L = local || {}, R = server || {};
  const sections = {};
  for (const sid of new Set([...Object.keys(L.sections || {}), ...Object.keys(R.sections || {})])) {
    sections[sid] = mergeOrder((L.sections || {})[sid] || [], (R.sections || {})[sid] || [], deleted, moved);
  }
  return {
    ...R, ...L,
    items: mergeOrder(L.items || L.pages || [], R.items || R.pages || [], deleted, moved),
    sections,
    pages: mergeOrder(L.pages || [], R.pages || [], deleted, moved)
  };
}

export function renameId(manifest, oldId, newId) {
  const sw = x => (x === oldId ? newId : x);
  const sections = {};
  for (const [sid, ids] of Object.entries(manifest.sections || {})) sections[sid] = (ids || []).map(sw);
  return { ...manifest, items: (manifest.items || manifest.pages || []).map(sw), sections, pages: (manifest.pages || []).map(sw) };
}

// Puts a page right after another page (in that page's section), or at the end of a section
// (sectionId) or of the top level (neither).
export function insertPage(nb, id, { after = null, section = null, first = false } = {}) {
  const s = structure(nb);
  let c = section && s.sections[section] ? section : null;
  if (after && s.where.has(after)) c = s.where.get(after);
  const list = c ? s.sections[c] : s.items;
  const at = after ? list.indexOf(after) : -1;
  if (at >= 0) list.splice(at + 1, 0, id); else if (first) list.unshift(id); else list.push(id);
  s.pages = s.items.flatMap(x => (s.sections[x] ? s.sections[x] : [x]));
  s.where.set(id, c);
  return s;
}
