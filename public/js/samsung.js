// Import from Samsung Notes (.sdocx): handwriting becomes editable Klad ink.
// Parsing uses the open-source "sdocx" library (GPL-3.0, public/lib/sdocx), which is only
// downloaded the first time you import, since it's large.
import * as ink from './ink.js';

let lib = null;
function load() {
  if (!lib) {
    lib = import('/lib/sdocx/sdocx.js').then(async m => {
      await m.default({ module_or_path: '/lib/sdocx/sdocx_bg.wasm' });
      return m;
    });
    lib.catch(() => { lib = null; });
  }
  return lib;
}

const hex = c => '#' + [c.r, c.g, c.b].map(v => Math.max(0, Math.min(255, Math.round(v || 0))).toString(16).padStart(2, '0')).join('');
function lum(c) {
  const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(c.r || 0) + 0.7152 * ch(c.g || 0) + 0.0722 * ch(c.b || 0);
}

// Samsung's shapes and straight lines are stored in a format only the library can draw, so they
// are taken from the library's own drawing of the page (outline paths) and turned into ink.
function shapePaths(svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const out = [];
  for (const g of doc.querySelectorAll('g[fill="none"][stroke]')) {
    const colour = g.getAttribute('stroke');
    const width = parseFloat(g.getAttribute('stroke-width')) || 4;
    for (const path of g.querySelectorAll(':scope > path')) {
      for (const pts of flatten(path.getAttribute('d') || '')) if (pts.length >= 2) out.push({ colour, width, pts });
    }
  }
  return out;
}

// Turns an SVG path (M, L, H, V, Q, C, Z; absolute or relative) into lists of points.
function flatten(d) {
  const tokens = d.match(/[MLHVQCZmlhvqcz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  const lines = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0;
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const ax = v => (rel ? x + v : v), ay = v => (rel ? y + v : v);
    switch (cmd.toUpperCase()) {
      case 'M': { x = ax(num()); y = ay(num()); sx = x; sy = y; cur = [[x, y]]; lines.push(cur); cmd = rel ? 'l' : 'L'; break; }
      case 'L': { x = ax(num()); y = ay(num()); cur.push([x, y]); break; }
      case 'H': { x = rel ? x + num() : num(); cur.push([x, y]); break; }
      case 'V': { y = rel ? y + num() : num(); cur.push([x, y]); break; }
      case 'Q': {
        const cx = ax(num()), cy = ay(num()), ex = ax(num()), ey = ay(num());
        for (let t = 1; t <= 8; t++) { const u = t / 8, v = 1 - u; cur.push([v * v * x + 2 * v * u * cx + u * u * ex, v * v * y + 2 * v * u * cy + u * u * ey]); }
        x = ex; y = ey; break;
      }
      case 'C': {
        const c1x = ax(num()), c1y = ay(num()), c2x = ax(num()), c2y = ay(num()), ex = ax(num()), ey = ay(num());
        for (let t = 1; t <= 12; t++) {
          const u = t / 12, v = 1 - u;
          cur.push([v * v * v * x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * ex, v * v * v * y + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * ey]);
        }
        x = ex; y = ey; break;
      }
      case 'Z': { if (cur) cur.push([sx, sy]); x = sx; y = sy; break; }
      default: i++; // unknown command: skip a token
    }
  }
  return lines;
}

// Pages are scaled to A4 width. A tall (scrolling) Samsung page is cut into as many A4 pages as
// its writing needs; a line that crosses a page break continues on the next page.
function convertPage(page, report, svgForShapes) {
  const k = ink.PAGE_W / (page.width || 1848);
  const out = []; // A4 pages, each a list of strokes
  const put = (i, s) => { while (out.length <= i) out.push([]); out[i].push(s); };

  // points: [[x, y, pressure]] in Samsung page units
  function addLine(points, colour, width, hl, hasPr) {
    let cur = null, curPage = -1, lx = null, ly = null, lp = 0.5;
    const flush = () => { if (cur && cur.length >= 3) put(curPage, { t: hl ? 'hl' : 'pen', c: colour, w: width, ...(hasPr ? { pr: 1 } : {}), p: cur }); cur = null; };
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    for (const [px, py, pp] of points) {
      const x = px * k, y = py * k, pr = pp;
      const pg = Math.max(0, Math.floor(y / ink.PAGE_H));
      if (pg !== curPage) {
        flush();
        cur = [];
        // carry the last point over so the line doesn't break visibly at the page edge
        if (lx != null) cur.push(r1(lx), r1(ly - pg * ink.PAGE_H), r2(lp));
        curPage = pg;
      } else if (lx != null && Math.abs(x - lx) + Math.abs(y - ly) < 0.6) continue; // drop near-duplicates
      cur.push(r1(x), r1(y - pg * ink.PAGE_H), r2(pr));
      lx = x; ly = y; lp = pr;
    }
    flush();
  }

  let hasShapes = false;
  for (const obj of page.objects || []) {
    const c = obj.content || {};
    if (!c.Stroke) {
      const el = c.Element || {};
      if (el.Shape || el.Line) { hasShapes = true; continue; }
      if (el.TextBox && el.TextBox.text && el.TextBox.text.trim()) report.text++;
      else if (Object.keys(el).some(key => /image|picture|bitmap/i.test(key))) report.images++;
      else if (Object.keys(el).length && !el.TextBox) report.other++;
      continue;
    }
    const st = c.Stroke;
    const props = (st.rendering && st.rendering.properties) || {};
    if (props.eraser || !st.points || !st.points.length) continue;
    const penName = String((st.rendering && st.rendering.pen_name) || '');
    const hl = /marker|highlight/i.test(penName);
    let colour = st.color ? hex(st.color) : (hl ? '#FDE047' : '#000000'); // no saved colour: Samsung's defaults
    // White ink from a dark-mode note would vanish on Klad's paper.
    if (st.color && lum(st.color) > 0.8 && !hl) colour = '#1E2A44';
    const width = Math.max(0.8, Math.min(hl ? 40 : 20, (st.pen_width || 4) * k * (hl ? 1 : 0.7)));
    const hasPr = Array.isArray(st.pressures) && st.pressures.length === st.points.length;
    addLine(st.points.map((pt, i) => [pt.x, pt.y, hasPr ? Math.max(0.05, Math.min(1, st.pressures[i])) : 0.5]), colour, width, hl, hasPr);
    report.strokes++;
  }

  if (hasShapes && svgForShapes) {
    let shapes = [];
    try { shapes = shapePaths(svgForShapes()); } catch (e) { console.warn('Klad: could not read Samsung shapes', e); }
    for (const sh of shapes) {
      let colour = /^#[0-9a-f]{6}$/i.test(sh.colour) ? sh.colour : '#000000';
      if (lum({ r: parseInt(colour.slice(1, 3), 16), g: parseInt(colour.slice(3, 5), 16), b: parseInt(colour.slice(5, 7), 16) }) > 0.8) colour = '#1E2A44';
      // Sharp corners are drawn as separate lines meeting at the corner (one smooth line would
      // bulge there). Even pressure keeps outlines an even width.
      const pieces = [[sh.pts[0]]];
      for (let i = 1; i < sh.pts.length; i++) {
        pieces[pieces.length - 1].push(sh.pts[i]);
        const prev = sh.pts[i - 1], next = sh.pts[i + 1];
        if (next) {
          const a1 = Math.atan2(sh.pts[i][1] - prev[1], sh.pts[i][0] - prev[0]);
          const a2 = Math.atan2(next[1] - sh.pts[i][1], next[0] - sh.pts[i][0]);
          let turn = Math.abs(a2 - a1);
          if (turn > Math.PI) turn = 2 * Math.PI - turn;
          if (turn > 0.45) pieces.push([sh.pts[i]]);
        }
      }
      const w = Math.max(0.8, Math.min(20, sh.width * k * 0.8));
      for (const piece of pieces) {
        const dense = [];
        for (let i = 0; i < piece.length; i++) {
          const [x, y] = piece[i];
          if (i) {
            const [px, py] = piece[i - 1];
            const n = Math.max(1, Math.floor(Math.hypot(x - px, y - py) / 6));
            for (let j = 1; j < n; j++) dense.push([px + (x - px) * j / n, py + (y - py) * j / n, 0.5]);
          }
          dense.push([x, y, 0.5]);
        }
        addLine(dense, colour, w, false, true);
      }
      report.shapes++;
    }
  }
  return out.length ? out : [[]];
}

// Returns { name, pages: [strokes[]], report }
export async function convert(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error(`“${file.name}” isn’t a Samsung Notes file (.sdocx).`);
  const m = await load();
  let session, info;
  try {
    session = new m.DocumentSession(bytes);
    info = session.inspection();
  } catch (e) {
    if (session) try { session.free(); } catch { /* already freed */ }
    throw new Error(`Couldn’t read “${file.name}”: ${String(e.message || e).slice(0, 120)}`);
  }
  const fromLayout = !!(info.layout && info.layout.pages && info.layout.pages.length);
  const visible = fromLayout ? info.layout.pages.map(p => p.page) : (info.document && info.document.pages) || [];
  const report = { strokes: 0, shapes: 0, text: 0, images: 0, other: 0 };
  const pages = [];
  try {
    visible.forEach((page, i) => {
      pages.push(...convertPage(page, report, fromLayout ? () => session.render_svg(i, 'light') : null));
    });
  } finally {
    try { session.free(); } catch { /* already freed */ }
  }
  // Drop empty pages at the end, but keep at least one.
  while (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();
  const name = file.name.replace(/\.sdocx$/i, '').trim() || 'Samsung note';
  return { name, pages, report };
}
