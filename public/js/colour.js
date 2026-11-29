// The colour picker used for notebook covers, post-its, and pen, highlighter and text colours:
// preset swatches, recently used colours, and any colour (a strength/brightness square, a hue
// slider and a hex code).

export const isHex = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const same = (a, b) => isHex(a) && isHex(b) && a.toLowerCase() === b.toLowerCase();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round((h * 60 + 360) % 360), s: max ? d / max : 0, v: max };
}
export function hsvToHex({ h, s, v }) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
// Text on a colour: dark on light colours, white on dark ones.
export const textOn = hex => (luminance(hex) > 0.36 ? '#1E2230' : '#FFFFFF');

/* ---------- recently used custom colours (per kind: cover, note, ink, hl) ---------- */
const RKEY = 'klad.recentColours';
export function recent(kind) {
  try { return (JSON.parse(localStorage.getItem(RKEY) || '{}')[kind] || []).filter(isHex); } catch { return []; }
}
export function remember(kind, hex, presets) {
  if (!isHex(hex) || presets.some(([, c]) => same(c, hex))) return;
  try {
    const all = JSON.parse(localStorage.getItem(RKEY) || '{}');
    all[kind] = [hex.toUpperCase(), ...(all[kind] || []).filter(c => !same(c, hex))].slice(0, 6);
    localStorage.setItem(RKEY, JSON.stringify(all));
  } catch { /* storage off: no recent colours */ }
}

/* ---------- the panel ---------- */

export function panelHTML({ kind, presets, value, round = false, cols = 0 }) {
  const rec = recent(kind);
  const isPreset = presets.some(([, c]) => same(c, value)) || rec.some(c => same(c, value));
  const sw = (label, c, extra = '') =>
    `<button type="button" class="cp-sw${round ? ' round' : ''}" data-cp="${c}" aria-label="${esc(label)}" aria-pressed="${same(c, value)}" style="background:${c}" ${extra}></button>`;
  return `<div class="cp" data-kind="${kind}"${cols ? ` style="--cp-cols:${cols}"` : ''}>
    <div class="cp-grid">${presets.map(([n, c]) => sw(n, c)).join('')}<button type="button" class="cp-sw cp-any${round ? ' round' : ''}" aria-label="Any colour" aria-expanded="${!isPreset}" data-cp-any></button></div>
    ${rec.length ? `<div class="cp-recent"><span>Recent</span>${rec.map(c => sw(`Recent colour ${c}`, c)).join('')}</div>` : ''}
    <div class="cp-more"${isPreset ? ' hidden' : ''}>
      <div class="cp-sv" data-cp-sv role="slider" tabindex="0" aria-label="Strength and brightness"><span class="cp-dot"></span></div>
      <input type="range" class="cp-hue" min="0" max="359" step="1" aria-label="Hue">
      <div class="cp-hexrow"><span class="cp-chip"></span><label>Hex <input type="text" class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off"></label></div>
    </div>
  </div>`;
}

// onPick(hex, final): final is false while dragging in the square or along the hue slider.
export function wirePanel(root, value, onPick, presets) {
  const cp = root.querySelector('.cp');
  const kind = cp.dataset.kind;
  let hsv = hexToHsv(isHex(value) ? value : '#888888');
  let cur = isHex(value) ? value.toUpperCase() : hsvToHex(hsv);
  const sv = cp.querySelector('.cp-sv'), dot = cp.querySelector('.cp-dot'), hue = cp.querySelector('.cp-hue');
  const hex = cp.querySelector('.cp-hex'), chip = cp.querySelector('.cp-chip');

  const paint = () => {
    sv.style.background = `linear-gradient(0deg, #000, transparent), linear-gradient(90deg, #fff, ${hsvToHex({ h: hsv.h, s: 1, v: 1 })})`;
    dot.style.left = hsv.s * 100 + '%';
    dot.style.top = (1 - hsv.v) * 100 + '%';
    dot.style.background = cur;
    hue.value = hsv.h;
    if (document.activeElement !== hex) hex.value = cur;
    chip.style.background = cur;
    cp.querySelectorAll('[data-cp]').forEach(b => b.setAttribute('aria-pressed', String(same(b.dataset.cp, cur))));
  };
  const set = (c, final) => {
    cur = c.toUpperCase();
    paint();
    onPick(cur, final);
    if (final) remember(kind, cur, presets);
  };
  paint();

  cp.addEventListener('click', e => {
    const b = e.target.closest('[data-cp]');
    if (b) { hsv = hexToHsv(b.dataset.cp); set(b.dataset.cp, true); return; }
    const any = e.target.closest('[data-cp-any]');
    if (any) {
      const more = cp.querySelector('.cp-more');
      more.hidden = !more.hidden;
      any.setAttribute('aria-expanded', String(!more.hidden));
    }
  });
  const fromPoint = (e, final) => {
    const r = sv.getBoundingClientRect();
    hsv = { h: hsv.h, s: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), v: Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) };
    set(hsvToHex(hsv), final);
  };
  sv.addEventListener('pointerdown', e => {
    e.preventDefault();
    sv.setPointerCapture(e.pointerId);
    fromPoint(e, false);
    const move = ev => fromPoint(ev, false);
    const up = ev => { fromPoint(ev, true); sv.removeEventListener('pointermove', move); sv.removeEventListener('pointerup', up); sv.removeEventListener('pointercancel', up); };
    sv.addEventListener('pointermove', move);
    sv.addEventListener('pointerup', up);
    sv.addEventListener('pointercancel', up);
  });
  sv.addEventListener('keydown', e => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    hsv = { h: hsv.h, s: Math.max(0, Math.min(1, hsv.s + d[0])), v: Math.max(0, Math.min(1, hsv.v + d[1])) };
    set(hsvToHex(hsv), true);
  });
  hue.addEventListener('input', () => { hsv = { ...hsv, h: +hue.value }; set(hsvToHex(hsv), false); });
  hue.addEventListener('change', () => set(cur, true));
  hex.addEventListener('change', () => {
    let v = hex.value.trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + [...v.slice(1)].map(c => c + c).join('');
    if (!isHex(v)) { hex.value = cur; return; }
    hsv = hexToHsv(v);
    set(v, true);
  });
  hex.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); hex.dispatchEvent(new Event('change')); } });
}
