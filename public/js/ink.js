// Ink model, rendering, hit-testing and file formats (SVG page files, PDF, PNG).
import { getStroke } from '../lib/perfect-freehand.mjs';
import { DEFAULT_FONT, validFamily, cssFamily, measure, want, fontEpoch, parsedFont } from './fonts.js';

// A page is A4 at 96 units per inch. All stroke coordinates are in these units.
export const PAGE_W = 794;
export const PAGE_H = 1123;
export const MM = PAGE_W / 210;
export const SPACING = { narrow: 7 * MM, wide: 8.7 * MM };
export const TOP = 30 * MM;
export const MARGIN_X = 25 * MM;
export const BOTTOM = PAGE_H - 12 * MM;

// Post-it notes are squares (about 16 cm across) in a choice of colours, with no lines.
export const NOTE = 600;
export const NOTE_COLOURS = [['Yellow', '#FFF2A8'], ['Lemon', '#FBF7C4'], ['Orange', '#FFD8A8'], ['Peach', '#FFC9B9'], ['Pink', '#FBCFE0'], ['Lilac', '#F0D4F5'],
  ['Purple', '#E2D9FB'], ['Blue', '#CDE6FB'], ['Aqua', '#C7F0EC'], ['Green', '#D6F2C9'], ['Sand', '#EFE6D2'], ['White', '#FFFFFF']];
// A dark post-it shows dark ink in white (as dark mode does), here and in exports.
export const noteDark = note => !!note && luminance(note) < 0.18;
export const isColour = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
// Size of a page, or of a note when `note` is its colour.
export const size = note => (note ? [NOTE, NOTE] : [PAGE_W, PAGE_H]);

/* ---------- notes: one or more A4 pages ----------
   A note is one file holding as many A4 pages as it needs, one under the other. Its layout:
     view   'endless' – one long sheet; dashed lines show where each page ends (for printing)
            'pages'   – separate A4 sheets with gaps between them
     margin whether the red margin line is drawn
     pages  how many pages the note has been given (it never shows fewer than its writing needs)
   Strokes are kept in note coordinates: page p runs from y = p * PAGE_H to (p + 1) * PAGE_H.
   On screen, the 'pages' view adds a gap between sheets; geometry() converts between the two. */

export const PAGE_GAP = 28;
export const MAX_PAGES = 200;
export const LEGACY_LAYOUT = { view: 'pages', margin: true, pages: 1 }; // pages made before notes had layouts
export const NEW_LAYOUT = { view: 'endless', margin: false, pages: 1 };
export function validLayout(l) {
  if (!l || typeof l !== 'object') return { ...LEGACY_LAYOUT };
  const pages = Number.isInteger(l.pages) && l.pages >= 1 && l.pages <= MAX_PAGES ? l.pages : 1;
  return { view: l.view === 'endless' ? 'endless' : 'pages', margin: l.margin !== false, pages };
}

// How many A4 pages the writing reaches down to (at least 1). Empty space below doesn't count.
export function contentPages(strokes) {
  let bottom = 0;
  for (const s of strokes) { const b = info(s).box; bottom = Math.max(bottom, b.y + b.h); }
  return Math.max(1, Math.min(MAX_PAGES, Math.ceil((bottom - 2) / PAGE_H)));
}

// The note's pages as they're shown: `pages` sheets, with gaps between them in the 'pages' view.
export function geometry(view, pages) {
  const gap = view === 'pages' ? PAGE_GAP : 0, step = PAGE_H + gap;
  const clampP = p => Math.max(0, Math.min(pages - 1, p));
  return {
    view, pages, gap,
    height: pages * PAGE_H + (pages - 1) * gap,
    top: p => p * step,                                    // where page p starts on screen
    pageAt: yd => clampP(Math.floor(yd / step)),           // the page under a screen position
    toDisp: y => y + clampP(Math.floor(y / PAGE_H)) * gap, // note → screen
    // screen → note; with `page`, kept on that page (a stroke stays on the sheet it started on)
    toNote(yd, page = null) {
      if (!gap) return yd;
      const p = page == null ? clampP(Math.floor(yd / step)) : page;
      return p * PAGE_H + Math.max(0, Math.min(PAGE_H, yd - p * step));
    }
  };
}

// Draws a note's ink in screen coordinates: one pass for an endless note, one per visible sheet otherwise.
export function drawNoteInk(ctx, strokes, g, { dark = false, skip = null, from = 0, to = Infinity } = {}) {
  if (!g.gap) { drawStrokes(ctx, strokes, { dark, skip }); return; }
  for (let p = g.pageAt(from); p < g.pages && g.top(p) <= to; p++) {
    const y0 = p * PAGE_H, y1 = y0 + PAGE_H;
    const here = strokes.filter(s => { const b = info(s).box; return b.y < y1 && b.y + b.h > y0; });
    if (!here.length) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.top(p), PAGE_W, PAGE_H);
    ctx.clip();
    ctx.translate(0, g.top(p) - y0);
    drawStrokes(ctx, here, { dark, skip });
    ctx.restore();
  }
}

export const PAPER = {
  light: { paper: '#FBFAF6', line: '#C9D8EE', margin: '#E8A9A9' },
  dark: { paper: '#1E2024', line: '#34404F', margin: '#6E3B3B' }
};

/* ---------- strokes ----------
   { t: 'pen' | 'hl', c: '#rrggbb', w: size, pr: 1 if real pressure, p: [x, y, pressure, ...] }
   Cached render data is kept in a WeakMap so stroke objects stay plain data. */

const cache = new WeakMap();

// Browsers report pen positions only a few times per frame, so fast curves arrive as a few points
// with straight lines between them. A Catmull-Rom spline fills in the curve between samples.
function smoothPoints(p) {
  const n = p.length / 3;
  const P = i => { const j = Math.max(0, Math.min(n - 1, i)) * 3; return [p[j], p[j + 1], p[j + 2]]; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push(b);
    if (i === n - 1) break;
    const steps = Math.min(16, Math.floor(Math.hypot(c[0] - b[0], c[1] - b[1]) / 3));
    for (let s = 1; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (A, B, C, D) => 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t2 + (3 * B - A - 3 * C + D) * t3);
      out.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1]), b[2] + (c[2] - b[2]) * t]);
    }
  }
  // Even out pressure along the line, so the width changes gradually instead of in beads.
  const r = 4, pr = out.map(q => q[2]);
  for (let i = 0; i < out.length; i++) {
    let sum = 0, cnt = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(out.length - 1, i + r); j++) { sum += pr[j]; cnt++; }
    out[i][2] = sum / cnt;
  }
  return out;
}

// Drops outline points that sit almost on a straight line between their neighbours
// (Ramer-Douglas-Peucker), which keeps page files small without changing how ink looks.
function simplify(pts, eps) {
  if (pts.length < 8) return pts;
  // An outline is a closed loop, so split it at the point farthest from the start and simplify each half.
  let far = 0, best = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > best) { best = d; far = i; }
  }
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[far] = keep[pts.length - 1] = 1;
  const stack = [[0, far], [far, pts.length - 1]];
  while (stack.length) {
    const [s0, e0] = stack.pop();
    const [ax, ay] = pts[s0], [bx, by] = pts[e0];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let worst = -1, at = -1;
    for (let i = s0 + 1; i < e0; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > eps) { keep[at] = 1; stack.push([s0, at], [at, e0]); }
  }
  const out = pts.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : pts;
}

function info(s) {
  let i = cache.get(s);
  // Typed text is laid out again once its font has loaded (until then a stand-in font is measured).
  if (i && (s.t !== 'text' || i.epoch === fontEpoch())) return i;
  if (s.t === 'text') {
    want(fam(s));
    const epoch = fontEpoch();
    const lines = textLines(s);
    const w = Math.max(s.s, ...lines.map(l => textWidth(l, s.s, fam(s))));
    i = { lines, epoch, outline: [], d: '', box: { x: s.x - 2, y: s.y, w: w + 4, h: Math.max(1, lines.length) * lineH(s) }, path: null };
    cache.set(s, i);
    return i;
  }
  const pts = smoothPoints(s.p);
  const hl = s.t === 'hl';
  const outline = simplify(getStroke(pts, hl
    ? { size: s.w, thinning: 0, smoothing: 0.5, streamline: 0.5, simulatePressure: false, last: true, start: { cap: false }, end: { cap: false } }
    : { size: s.w, thinning: 0.55, smoothing: 0.6, streamline: 0.3, simulatePressure: !s.pr, last: true }), 0.25);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let k = 0; k < s.p.length; k += 3) {
    const x = s.p[k], y = s.p[k + 1];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const pad = s.w / 2 + 1;
  const d = svgPath(outline);
  i = { outline, d, box: { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }, path: null };
  cache.set(s, i);
  return i;
}

export function strokeBox(s) { return info(s).box; }

const f1 = n => (Math.round(n * 10) / 10).toString();
const avg = (a, b) => (a + b) / 2;

// Outline to path: each outline point is the control point of a curve through the midpoints on
// either side. (Chained "T" curves ripple when points are close together, so they aren't used.)
export function svgPath(points) {
  const len = points.length;
  if (len < 4) {
    if (!len) return '';
    const [x, y] = points[0];
    return `M${f1(x - 1)},${f1(y)}a1,1 0 1,0 2,0a1,1 0 1,0 -2,0Z`;
  }
  let out = `M${f1(avg(points[len - 1][0], points[0][0]))},${f1(avg(points[len - 1][1], points[0][1]))}`;
  for (let i = 0; i < len; i++) {
    const a = points[i], b = points[(i + 1) % len];
    out += `Q${f1(a[0])},${f1(a[1])} ${f1(avg(a[0], b[0]))},${f1(avg(a[1], b[1]))}`;
  }
  return out + 'Z';
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
// In dark mode, very dark ink is shown light so it stays readable. Files always keep the real colour.
export function displayColour(c, dark) {
  return dark && luminance(c) < 0.06 ? '#E6E9EF' : c;
}

/* ---------- typed text ----------
   { t: 'text', c: '#rrggbb', f: Google Font family, s: font size, l: line height, x, y: top-left, w: wrap width, text }
   Lines are wrapped once, measured in the real font, and the SVG and PDF use the same line breaks. */

const fam = s => (validFamily(s.f) ? s.f : DEFAULT_FONT);
export const TEXT_SIZES = [16, 21, 28];
export const lineH = s => s.l || s.s * 1.35;
// Baseline of line i: the line's middle, plus about a third of the font size (as CSS lays it out).
export const baseline = (s, i) => s.y + i * lineH(s) + lineH(s) / 2 + 0.35 * s.s;

// Helvetica widths (thousandths of the font size) for characters 32–126: used until the real font
// has loaded, and for the PDF's hidden searchable text.
const HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const XW = { '‘': 222, '’': 222, '“': 333, '”': 333, '–': 556, '—': 1000, '•': 350, '…': 1000, '€': 556, '™': 1000 };
function charW(ch) {
  const c = ch.codePointAt(0);
  if (c >= 32 && c <= 126) return HW[c - 32];
  if (XW[ch]) return XW[ch];
  if (c >= 0xC0 && c <= 0xDE) return 722; // accented capitals
  return 556;
}
export function textWidth(str, size, family) {
  const m = family ? measure(str, size, family) : null;
  if (m != null) return m;
  let w = 0;
  for (const ch of str) w += charW(ch);
  return (w * size) / 1000;
}

export function textLines(s) {
  const max = Math.max(s.w, s.s * 2);
  const f = fam(s);
  const out = [];
  for (const para of String(s.text).split('\n')) {
    let line = '';
    const pushWord = word => {
      // A word longer than the box is broken between letters.
      while (textWidth(word, s.s, f) > max) {
        let n = 1;
        while (n < word.length && textWidth(word.slice(0, n + 1), s.s, f) <= max) n++;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    };
    for (const word of para.split(' ')) {
      const cand = line ? line + ' ' + word : word;
      if (!line && !word) { line = ''; continue; }
      if (textWidth(cand, s.s, f) <= max) line = cand;
      else if (!line) pushWord(word);
      else { out.push(line); line = ''; pushWord(word); }
    }
    out.push(line);
  }
  return out;
}

export function hitText(strokes, x, y, pad = 6) {
  for (let k = strokes.length - 1; k >= 0; k--) {
    const s = strokes[k];
    if (s.t !== 'text') continue;
    const b = info(s).box;
    if (x >= b.x - pad && x <= b.x + Math.max(b.w, 40) + pad && y >= b.y - pad && y <= b.y + b.h + pad) return s;
  }
  return null;
}

function drawText(ctx, s, dark) {
  ctx.font = `${s.s}px ${cssFamily(fam(s))}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = displayColour(s.c, dark);
  info(s).lines.forEach((line, i) => ctx.fillText(line, s.x, baseline(s, i)));
}

/* ---------- canvas rendering (ctx already scaled to page units) ---------- */

// Paper for a note, in screen coordinates (see geometry). `g` defaults to a single A4 page.
// breaks: draw the dashed page-break guides of an endless note.
export function drawPaper(ctx, spacingKey, { dark = false, lines = true, note = null, margin = true, g = null, breaks = true, from = 0, to = Infinity } = {}) {
  if (note) { ctx.fillStyle = note; ctx.fillRect(0, 0, NOTE, NOTE); return; }
  g ||= geometry('pages', 1);
  const pal = dark ? PAPER.dark : PAPER.light;
  const gap = SPACING[spacingKey] || SPACING.narrow;
  if (!g.gap) { ctx.fillStyle = pal.paper; ctx.fillRect(0, 0, PAGE_W, g.height); }
  for (let p = g.pageAt(from); p < g.pages && g.top(p) <= to; p++) {
    const top = g.top(p);
    if (g.gap) { ctx.fillStyle = pal.paper; ctx.fillRect(0, top, PAGE_W, PAGE_H); }
    if (lines) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = pal.line;
      ctx.beginPath();
      for (let y = TOP; y <= BOTTOM + 0.1; y += gap) {
        ctx.moveTo(0, Math.round(top + y) + 0.5);
        ctx.lineTo(PAGE_W, Math.round(top + y) + 0.5);
      }
      ctx.stroke();
      if (margin) {
        ctx.strokeStyle = pal.margin;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, top);
        ctx.lineTo(MARGIN_X, top + PAGE_H);
        ctx.stroke();
      }
    }
    if (!g.gap && breaks && p > 0) {
      // Where an A4 page ends, for printing: a dashed line with the page number.
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(255,133,0,.55)' : 'rgba(224,90,0,.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(PAGE_W, top);
      ctx.stroke();
      ctx.setLineDash([]);
      const label = `Page ${p + 1}`;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const w = ctx.measureText(label).width + 16;
      ctx.fillStyle = dark ? '#3A2A1A' : '#FFF3E6';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(PAGE_W - w - 10, top - 9, w, 18, 9); else ctx.rect(PAGE_W - w - 10, top - 9, w, 18);
      ctx.fill();
      ctx.fillStyle = dark ? '#FFB061' : '#B84A00';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, PAGE_W - w - 2, top + 0.5);
      ctx.restore();
    }
  }
}

export function drawStroke(ctx, s, { dark = false, dx = 0, dy = 0 } = {}) {
  if (s.t === 'text') {
    ctx.save();
    if (dx || dy) ctx.translate(dx, dy);
    drawText(ctx, s, dark);
    ctx.restore();
    return;
  }
  const i = info(s);
  if (!i.path) i.path = new Path2D(i.d);
  ctx.save();
  if (dx || dy) ctx.translate(dx, dy);
  ctx.fillStyle = displayColour(s.c, dark);
  ctx.globalAlpha = s.t === 'hl' ? (dark ? 0.35 : 0.45) : 1;
  ctx.fill(i.path);
  ctx.restore();
}

// Highlighter goes under ink, like a real highlighter on printed text.
export function drawStrokes(ctx, strokes, opts = {}) {
  const skip = opts.skip;
  for (const s of strokes) if (s.t === 'hl' && !(skip && skip.has(s))) drawStroke(ctx, s, opts);
  for (const s of strokes) if (s.t !== 'hl' && !(skip && skip.has(s))) drawStroke(ctx, s, opts);
}

/* ---------- editing ---------- */

function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return x * x + y * y;
}

function hitsStroke(s, x, y, r) {
  if (s.t === 'text') return false; // the erasers leave typed text alone
  const b = info(s).box;
  if (x < b.x - r || x > b.x + b.w + r || y < b.y - r || y > b.y + b.h + r) return false;
  const rr = (r + s.w / 2) ** 2;
  const p = s.p;
  if (p.length === 3) return (p[0] - x) ** 2 + (p[1] - y) ** 2 <= rr;
  for (let k = 0; k + 5 < p.length; k += 3) {
    if (segDist2(x, y, p[k], p[k + 1], p[k + 3], p[k + 4]) <= rr) return true;
  }
  return false;
}

// Whole-stroke eraser: removes any stroke the eraser touches.
export function eraseWhole(strokes, x, y, r) {
  const out = strokes.filter(s => !hitsStroke(s, x, y, r));
  return out.length === strokes.length ? strokes : out;
}

// Partial eraser: cuts the touched points out of strokes, splitting them into pieces.
export function erasePartial(strokes, x, y, r) {
  let changed = false;
  const out = [];
  for (const s of strokes) {
    if (!hitsStroke(s, x, y, r)) { out.push(s); continue; }
    changed = true;
    const rr = (r + s.w / 3) ** 2;
    let run = [];
    const flush = () => { if (run.length >= 6) out.push({ ...s, p: run }); run = []; };
    for (let k = 0; k < s.p.length; k += 3) {
      if ((s.p[k] - x) ** 2 + (s.p[k + 1] - y) ** 2 <= rr) flush();
      else run.push(s.p[k], s.p[k + 1], s.p[k + 2]);
    }
    flush();
  }
  return changed ? out : strokes;
}

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Lasso: a stroke is selected when at least half its points are inside the loop.
export function lassoSelect(strokes, poly) {
  if (poly.length < 6) return [];
  return strokes.filter(s => {
    if (s.t === 'text') {
      // Typed text: selected when most of its box is inside the loop.
      const b = info(s).box;
      const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]];
      return pts.filter(([x, y]) => inPolygon(x, y, poly)).length >= 3;
    }
    let n = 0, total = 0;
    for (let k = 0; k < s.p.length; k += 3) { total++; if (inPolygon(s.p[k], s.p[k + 1], poly)) n++; }
    return total && n / total >= 0.5;
  });
}

export function unionBox(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) {
    const b = info(s).box;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function translated(s, dx, dy) {
  if (s.t === 'text') return { ...s, x: s.x + dx, y: s.y + dy };
  const p = s.p.slice();
  for (let k = 0; k < p.length; k += 3) { p[k] += dx; p[k + 1] += dy; }
  return { ...s, p };
}

/* ---------- page files (SVG with the editable ink data inside) ---------- */

const r1 = n => Math.round(n * 10) / 10;
const r2 = n => Math.round(n * 100) / 100;

export function compact(strokes) {
  return strokes.map(s => {
    if (s.t === 'text') return { t: 'text', c: s.c, f: fam(s), s: s.s, l: r1(lineH(s)), x: r1(s.x), y: r1(s.y), w: r1(s.w), text: s.text };
    const p = new Array(s.p.length);
    for (let k = 0; k < s.p.length; k += 3) { p[k] = r1(s.p[k]); p[k + 1] = r1(s.p[k + 1]); p[k + 2] = r2(s.p[k + 2]); }
    const o = { t: s.t, c: s.c, w: s.w, p };
    if (s.pr) o.pr = 1;
    return o;
  });
}

// Pages a note's file holds: enough for its writing, and at least what the note's been given in the
// A4 pages view (an endless note keeps no blank pages at the end).
export function filePages(strokes, layout) {
  const l = validLayout(layout);
  return Math.max(contentPages(strokes), l.view === 'pages' ? l.pages : 1);
}

export function toSVG(strokes, spacingKey, note = null, layout = null) {
  const pal = PAPER.light;
  const gap = SPACING[spacingKey] || SPACING.narrow;
  const lay = note ? null : validLayout(layout || LEGACY_LAYOUT);
  const n = note ? 1 : layout && layout.fixed ? Math.max(1, layout.pages | 0) : filePages(strokes, lay);
  let lines = '';
  for (let p = 0; p < n; p++) for (let y = TOP; y <= BOTTOM + 0.1; y += gap) lines += `M0 ${r1(p * PAGE_H + y)}H${PAGE_W}`;
  const data = JSON.stringify({ app: 'klad', v: 1, ...(note ? { note } : { spacing: spacingKey, layout: { ...lay, pages: n } }), strokes: compact(strokes) });
  const dk = noteDark(note);
  const col = s => (dk ? { ...s, c: displayColour(s.c, true) } : s);
  const hl = strokes.filter(s => s.t === 'hl').map(s => `<path fill="${s.c}" d="${info(s).d}"/>`).join('');
  const ink = strokes.filter(s => s.t !== 'hl').map(col).map(s => (s.t === 'text' ? svgText(s) : `<path fill="${s.c}" d="${info(s).d}"/>`)).join('');
  const mm = n => r1(n / MM) + 'mm';
  const paper = note
    ? `<rect width="${NOTE}" height="${NOTE}" fill="${note}"/>`
    : `<rect width="${PAGE_W}" height="${PAGE_H * n}" fill="${pal.paper}"/>
<path d="${lines}" stroke="${pal.line}" stroke-width="1" fill="none"/>` +
      (lay.margin ? `\n<path d="M${r1(MARGIN_X)} 0V${PAGE_H * n}" stroke="${pal.margin}" stroke-width="1.5" fill="none"/>` : '');
  const [w, h1] = size(note);
  const h = h1 * n;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${mm(w)}" height="${mm(h)}" viewBox="0 0 ${w} ${h}">
<metadata id="klad-data"><![CDATA[${data}]]></metadata>${fontImport(strokes)}
${paper}
<g fill-opacity="0.45">${hl}</g>
<g>${ink}</g>
</svg>
`;
}

// So programs that show the SVG can fetch the fonts too (the line breaks are fixed either way).
function fontImport(strokes) {
  const fams = [...new Set(strokes.filter(s => s.t === 'text').map(fam))];
  if (!fams.length) return '';
  const q = fams.map(f => 'family=' + f.replace(/ /g, '+')).join('&amp;');
  return `\n<style>@import url('https://fonts.googleapis.com/css2?${q}&amp;display=swap');</style>`;
}

const xmlEsc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function svgText(s) {
  const lines = info(s).lines.map((l, i) => (l ? `<tspan x="${r1(s.x)}" y="${r1(baseline(s, i))}">${xmlEsc(l)}</tspan>` : '')).join('');
  return `<text xml:space="preserve" font-family="${cssFamily(fam(s))}" font-size="${s.s}" fill="${s.c}">${lines}</text>`;
}

// Reads only the ink data block. Nothing else in the file is used or run.
export function fromSVG(text) {
  const m = /<metadata id="(?:klad|ink-notes)-data"><!\[CDATA\[([\s\S]*?)\]\]><\/metadata>/.exec(text || '');
  if (!m) return { strokes: [], spacing: null, unreadable: !!text && text.length > 0 };
  let data;
  try { data = JSON.parse(m[1]); } catch { return { strokes: [], spacing: null, unreadable: true }; }
  const strokes = [];
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  for (const s of Array.isArray(data.strokes) ? data.strokes : []) {
    if (s && s.t === 'text') {
      if (!isColour(s.c) || typeof s.text !== 'string' || s.text.length > 20000) continue;
      if (!num(s.s, 4, 200) || !num(s.x, -5000, 5000) || !num(s.y, -5000, PAGE_H * MAX_PAGES) || !num(s.w, 1, 5000)) continue;
      strokes.push({ t: 'text', c: s.c, f: validFamily(s.f) ? s.f : DEFAULT_FONT, s: s.s, l: num(s.l, 4, 400) ? s.l : s.s * 1.35, x: s.x, y: s.y, w: s.w, text: s.text });
      continue;
    }
    if (!s || (s.t !== 'pen' && s.t !== 'hl')) continue;
    if (typeof s.c !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(s.c)) continue;
    const w = Number(s.w);
    if (!(w > 0 && w < 100)) continue;
    if (!Array.isArray(s.p) || s.p.length < 3 || s.p.length % 3) continue;
    if (!s.p.every(n => typeof n === 'number' && isFinite(n))) continue;
    const o = { t: s.t, c: s.c, w, p: s.p };
    if (s.pr) o.pr = 1;
    strokes.push(o);
  }
  return { strokes, spacing: data.spacing === 'wide' ? 'wide' : data.spacing === 'narrow' ? 'narrow' : null, note: isColour(data.note) ? data.note : null, layout: validLayout(data.layout) };
}

/* ---------- PNG ---------- */

export function renderPNG(strokes, spacingKey, lines, scale = 2, note = null, layout = null) {
  const c = document.createElement('canvas');
  const lay = note ? null : validLayout(layout || LEGACY_LAYOUT);
  const n = note ? 1 : layout && layout.fixed ? Math.max(1, layout.pages | 0) : filePages(strokes, lay);
  const [w, h1] = size(note);
  const h = h1 * n;
  scale = Math.min(scale, Math.sqrt(16e6 / (w * h))); // long notes: smaller, within the browser's canvas limit
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  drawPaper(ctx, spacingKey, { dark: false, lines, note, margin: lay ? lay.margin : true, g: geometry('endless', n), breaks: false });
  if (noteDark(note)) { drawStrokes(ctx, strokes, { dark: true }); return new Promise(res => c.toBlob(res, 'image/png')); }
  drawStrokes(ctx, strokes, { dark: false });
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not make image'))), 'image/png'));
}

/* ---------- PDF (vector, written by hand: no library needed) ---------- */

const n2 = n => {
  const s = (Math.round(n * 100) / 100).toString();
  return s === '-0' ? '0' : s;
};
const rgb = hex => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(c => n2(c / 255)).join(' ');
};

function outlineOps(s) {
  const pts = info(s).outline;
  if (!pts.length) return '';
  if (pts.length < 3) {
    const [x, y] = pts[0];
    const r = Math.max(0.8, s.w / 3);
    return `${n2(x - r)} ${n2(y - r)} ${n2(r * 2)} ${n2(r * 2)} re f\n`;
  }
  let o = `${n2(pts[0][0])} ${n2(pts[0][1])} m\n`;
  for (let i = 1; i < pts.length; i++) o += `${n2(pts[i][0])} ${n2(pts[i][1])} l\n`;
  return o + 'h f\n';
}

// The PDF's built-in Helvetica covers Western European text. Other characters print as "?".
const WIN = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F };
function pdfString(str) {
  let o = '';
  for (const ch of str) {
    const c = ch.codePointAt(0);
    let b = c >= 32 && c <= 126 ? c : c >= 0xA0 && c <= 0xFF ? c : WIN[ch] || 63;
    if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b);
    else if (b > 126) o += '\\' + b.toString(8).padStart(3, '0');
    else o += String.fromCharCode(b);
  }
  return o;
}
// Typed text in a PDF: the letters are drawn as shapes from the real font, with invisible text on
// top (stretched to the same width) so the PDF can still be searched and copied from.
// Without the font, it falls back to the PDF's own Helvetica.
function pdfText(s) {
  const font = parsedFont(fam(s));
  // The page is drawn upside down (y grows downwards), so each line's text matrix flips it back.
  const tm = (l, i) => `/F1 ${n2(s.s)} Tf 1 0 0 -1 ${n2(s.x)} ${n2(baseline(s, i))} Tm`;
  return info(s).lines.map((l, i) => {
    if (!l) return '';
    if (!font) return `BT ${tm(l, i)} (${pdfString(l)}) Tj ET\n`;
    let o = glyphOps(font.getPath(l, s.x, baseline(s, i), s.s).commands);
    const real = font.getAdvanceWidth(l, s.s), helv = textWidth(l, s.s);
    if (helv > 0) o += `BT 3 Tr ${n2((100 * real) / helv)} Tz ${tm(l, i)} (${pdfString(l)}) Tj ET\n`;
    return o;
  }).join('');
}
function glyphOps(cmds) {
  let o = '', cx = 0, cy = 0, any = false;
  for (const c of cmds) {
    if (c.type === 'M') { o += `${n2(c.x)} ${n2(c.y)} m\n`; cx = c.x; cy = c.y; }
    else if (c.type === 'L') { o += `${n2(c.x)} ${n2(c.y)} l\n`; cx = c.x; cy = c.y; any = true; }
    else if (c.type === 'C') { o += `${n2(c.x1)} ${n2(c.y1)} ${n2(c.x2)} ${n2(c.y2)} ${n2(c.x)} ${n2(c.y)} c\n`; cx = c.x; cy = c.y; any = true; }
    else if (c.type === 'Q') {
      // Quadratic curve as a cubic one.
      const x1 = cx + (2 / 3) * (c.x1 - cx), y1 = cy + (2 / 3) * (c.y1 - cy);
      const x2 = c.x + (2 / 3) * (c.x1 - c.x), y2 = c.y + (2 / 3) * (c.y1 - c.y);
      o += `${n2(x1)} ${n2(y1)} ${n2(x2)} ${n2(y2)} ${n2(c.x)} ${n2(c.y)} c\n`; cx = c.x; cy = c.y; any = true;
    } else if (c.type === 'Z') o += 'h\n';
  }
  return any ? o + 'f\n' : '';
}

// A note as PDF pages: each A4 page gets the strokes that reach onto it, moved to the page's top.
// (Writing that crosses a page break shows on both pages, cut at the edge.)
export function notePDFPages(strokes, spacingKey, layout) {
  const lay = validLayout(layout);
  const n = filePages(strokes, lay);
  const out = [];
  for (let p = 0; p < n; p++) {
    const y0 = p * PAGE_H, y1 = y0 + PAGE_H;
    const here = strokes.filter(s => { const b = info(s).box; return b.y < y1 && b.y + b.h > y0; }).map(s => (p ? translated(s, 0, -y0) : s));
    out.push({ strokes: here, spacing: spacingKey, margin: lay.margin });
  }
  return out;
}

export function buildPDF(pages, lines) {
  const k = 595.28 / PAGE_W; // 1 page unit in PDF points
  const objs = [];
  const add = s => { objs.push(s); return objs.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('PAGES');
  const gs = add('<< /Type /ExtGState /ca 0.45 >>');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const pg of pages) {
    const pal = PAPER.light;
    const gap = SPACING[pg.spacing] || SPACING.narrow;
    const [pw, ph] = size(pg.note);
    const W = n2(pw * k), H = n2(ph * k);
    let c = `q ${n2(k)} 0 0 ${n2(-k)} 0 ${H} cm\n`;
    c += `${rgb(pg.note || pal.paper)} rg 0 0 ${pw} ${ph} re f\n`;
    if (lines && !pg.note) {
      c += `${rgb(pal.line)} RG 1 w\n`;
      for (let y = TOP; y <= BOTTOM + 0.1; y += gap) c += `0 ${n2(y)} m ${PAGE_W} ${n2(y)} l S\n`;
      if (pg.margin !== false) c += `${rgb(pal.margin)} RG 1.5 w ${n2(MARGIN_X)} 0 m ${n2(MARGIN_X)} ${PAGE_H} l S\n`;
    }
    const hl = pg.strokes.filter(s => s.t === 'hl');
    if (hl.length) {
      c += 'q /GSh gs\n';
      for (const s of hl) c += `${rgb(s.c)} rg\n` + outlineOps(s);
      c += 'Q\n';
    }
    for (const s of pg.strokes) if (s.t !== 'hl') c += `${rgb(noteDark(pg.note) ? displayColour(s.c, true) : s.c)} rg\n` + (s.t === 'text' ? pdfText(s) : outlineOps(s));
    c += 'Q\n';
    const content = add(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /ExtGState << /GSh ${gs} 0 R >> /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map(i => `${i} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([out], { type: 'application/pdf' });
}
