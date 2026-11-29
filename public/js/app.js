import * as ink from './ink.js';
import * as store from './store.js';
import * as fonts from './fonts.js';
import * as colour from './colour.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* ---------- icons ---------- */

const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  back: sv('<path d="m15 18-6-6 6-6"/>'),
  forward: sv('<path d="m9 18 6-6-6-6"/>'),
  plus: sv('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  more: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
  share: sv('<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6 12 2 8 6"/><path d="M12 2v13"/>'),
  undo: sv('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: sv('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  addpage: sv('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>'),
  pen: sv('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>'),
  highlighter: sv('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
  eraser: sv('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'),
  text: sv('<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M9 19h6"/>'),
  font: sv('<path d="m3 18 5-12 5 12"/><path d="M5 14h6"/><circle cx="17.5" cy="15.5" r="2.5"/><path d="M20 13v5"/>'),
  lasso: sv('<path d="M7 22a5 5 0 0 1-2-4"/><path d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1"/><path d="M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>'),
  cloud: sv('<path d="m17 15-5.5 5.5L9 18"/><path d="M5 17.743A7 7 0 1 1 15.71 10h1.79a4.5 4.5 0 0 1 1.5 8.742"/>'),
  cloudoff: sv('<path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/>'),
  sync: sv('<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>'),
  alert: sv('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
  file: sv('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>'),
  book: sv('<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>'),
  image: sv('<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>'),
  trash: sv('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  edit: sv('<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>'),
  fit: sv('<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>'),
  check: sv('<path d="M20 6 9 17l-5-5"/>'),
  import: sv('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  info: sv('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  palette: sv('<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c.93 0 1.5-.75 1.5-1.6 0-.42-.16-.8-.42-1.1-.27-.3-.43-.68-.43-1.1 0-.88.72-1.6 1.6-1.6H16a6 6 0 0 0 6-6C22 6 17.5 2 12 2Z"/>'),
  folder: sv('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'),
  link: sv('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>')
};
function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.icon] || '');
  });
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- settings ---------- */

const PEN_COLOURS = [['Ink navy', '#1E2A44'], ['Black', '#111111'], ['Blue', '#2563EB'], ['Red', '#D14343'], ['Green', '#15803D']];
const HL_COLOURS = [['Yellow', '#FDE047'], ['Green', '#86EFAC'], ['Blue', '#93C5FD'], ['Pink', '#F9A8D4']];
const PEN_SIZES = [2, 3.2, 5];
const HL_SIZES = [12, 18, 26];
const SIZE_NAMES = ['Fine', 'Medium', 'Bold'];
// Notebook cover colours.
const COVERS = [['Klad navy', '#1C2B4A'], ['Ink', '#1F2A44'], ['Slate', '#56657A'], ['Charcoal', '#3A3B3F'], ['Grey', '#8A8F98'], ['Blue', '#2E64B0'], ['Sky', '#4A90C2'],
  ['Teal', '#1F7A7A'], ['Green', '#2F7D4F'], ['Olive', '#6B7A2E'], ['Mustard', '#C99A1E'], ['Klad orange', '#F66002'], ['Terracotta', '#B5522E'], ['Red', '#B83A3A'],
  ['Rose', '#C2577A'], ['Plum', '#7A3E6E'], ['Violet', '#5B4B9A'], ['Brown', '#7A5A3C'], ['Sand', '#D9C9A8']];
const SPINES = COVERS.map(c => c[1]);

let editing = null; // the typing box, when typing: { ta, item, x, y, w, s, l, c, f }
const defaults = { tool: 'pen', penColour: 0, hlColour: 0, penSize: 1, hlSize: 1, txColour: 0, txSize: 0, font: fonts.DEFAULT_FONT, recentFonts: [], eraser: 'stroke', mouseDraws: true, lines: true, lastNb: null, lastPage: 0 };
let settings = { ...defaults };
try { settings = { ...defaults, ...JSON.parse(localStorage.getItem('klad-settings') || '{}') }; } catch { /* storage unavailable */ }
function saveSettings() { try { localStorage.setItem('klad-settings', JSON.stringify(settings)); } catch { /* ignore */ } }

/* ---------- state ---------- */

const S = {
  view: 'loading',
  nb: null,          // notebook record
  order: [],         // page ids in order
  index: 0,          // current page index
  page: null,        // current page record
  strokes: [],
  undo: [],
  redo: [],
  selection: null,   // Set of strokes
  zoom: 1,
  scale: 1,
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
  loadToken: 0
};

// Post-its: the board is a notebook whose pages are square notes in a colour.
const board = () => store.isBoard(S.nb);
const noteOf = () => (board() ? (S.page && S.page.note) || ink.NOTE_COLOURS[0][1] : null);
// Notes keep their own colour in dark mode; dark ink shows white on a dark note.
const dk = () => (noteOf() ? ink.noteDark(noteOf()) : S.dark);
const PW = () => ink.size(noteOf())[0], PH = () => ink.size(noteOf())[1];

function show(view) {
  S.view = view;
  for (const id of ['loading', 'connect', 'library', 'pages', 'editor']) $('#' + id).hidden = id !== view;
  closeMenu();
}

/* ---------- toast & dialogs ---------- */

let toastTimer;
function toast(msg, ms = 3500) {
  if (/wrong|couldn|didn|isn|problem|failed|error/i.test(msg)) console.warn('Klad:', msg);
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

function errorText(e) {
  console.error(e);
  if (e instanceof store.OfflineError) return 'You’re offline. Try again when you’re connected.';
  if (e instanceof store.AuthError) return 'Your sign-in has expired. Reload the app to sign in again.';
  if (e instanceof store.NotConnectedError) return 'Google Drive needs to be reconnected.';
  return e.message || 'Something went wrong.';
}

// Simple modal. `body` is HTML; `read` pulls the result out of the form when confirmed.
function dialog({ title, body = '', confirm = 'OK', cancel = 'Cancel', danger = false, read = () => true, setup }) {
  const dlg = $('#dlg');
  const form = $('#dlg-form');
  form.innerHTML = `<h2>${esc(title)}</h2>${body}
    <div class="dlg-buttons">
      ${cancel ? `<button type="button" class="btn" value="cancel" data-cancel>${esc(cancel)}</button>` : ''}
      <button type="submit" class="btn ${danger ? 'danger' : 'primary'}" value="ok">${esc(confirm)}</button>
    </div>`;
  fillIcons(form);
  if (setup) setup(form);
  return new Promise(resolve => {
    let result = null;
    form.onsubmit = e => { e.preventDefault(); result = read(form); if (result === undefined) return; dlg.close(); };
    const c = form.querySelector('[data-cancel]');
    if (c) c.onclick = () => dlg.close();
    dlg.onclose = () => resolve(result);
    dlg.showModal();
    const input = form.querySelector('input[type="text"]');
    if (input) { input.focus(); input.select(); }
  });
}

/* ---------- menus ---------- */

let menuOwner = null;
function openMenu(anchor, html, bind) {
  const m = $('#menu');
  if (menuOwner === anchor) { closeMenu(); return; }
  closeMenu();
  m.innerHTML = html;
  fillIcons(m);
  m.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = m.offsetWidth;
  let left = Math.min(r.right - w, window.innerWidth - w - 8);
  m.style.left = Math.max(8, left) + 'px';
  // Below the button, or above it when there's more room there; scrolls if it's still too tall.
  const h = m.offsetHeight, below = window.innerHeight - r.bottom - 14, above = r.top - 14;
  m.style.top = (h <= below || below >= above ? r.bottom + 6 : Math.max(8, r.top - 6 - Math.min(h, above))) + 'px';
  m.style.maxHeight = Math.max(below, above) + 'px';
  anchor.setAttribute('aria-expanded', 'true');
  menuOwner = anchor;
  bind(m);
  const first = m.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}
function closeMenu() {
  $('#menu').hidden = true;
  if (menuOwner) menuOwner.setAttribute('aria-expanded', 'false');
  menuOwner = null;
}
document.addEventListener('pointerdown', e => {
  if (!menuOwner) return;
  if ($('#menu').contains(e.target) || menuOwner.contains(e.target)) return;
  closeMenu();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

const item = (icon, label, sub, attrs = '', cls = '') =>
  `<button type="button" role="menuitem" class="item ${cls}" ${attrs}>${icon ? `<span data-icon="${icon}"></span>` : ''}<span class="txt"><span>${esc(label)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span></button>`;
const toggleItem = (label, on, attrs = '') =>
  `<button type="button" role="menuitemcheckbox" aria-checked="${on}" class="item switch" ${attrs}><span>${esc(label)}</span><span class="track"><span class="knob"></span></span></button>`;
const radioItem = (label, on, attrs = '') =>
  `<button type="button" role="menuitemradio" aria-checked="${on}" class="item switch" ${attrs}><span>${esc(label)}</span><span class="check" data-icon="check"></span></button>`;

/* ---------- sync status ---------- */

let INFO = { rootName: 'Notes' };
const STATUS = {
  saved: ['ok', 'cloud', 'Saved to Drive'],
  pending: ['', 'sync', 'Saving…'],
  syncing: ['', 'sync', 'Saving…'],
  offline: ['warn', 'cloudoff', 'Offline · saved on this device'],
  auth: ['bad', 'alert', 'Sign in again'],
  disconnected: ['bad', 'alert', 'Reconnect Drive'],
  error: ['bad', 'alert', 'Sync problem · retry']
};
function renderStatus(s) {
  let [kind, icon, label] = STATUS[s] || STATUS.saved;
  for (const el of $$('[data-status]')) {
    el.dataset.kind = kind;
    el.innerHTML = ICONS[icon] + `<span>${label}</span>`;
    el.dataset.state = s;
  }
}
for (const el of $$('[data-status]')) {
  el.addEventListener('click', () => {
    const s = el.dataset.state;
    if (s === 'auth') location.reload();
    else if (s === 'disconnected') location.href = '/auth/google/start';
    else store.syncNow();
  });
}

/* ---------- library ---------- */

function relDate(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days <= 0) return 'Edited today';
  if (days === 1) return 'Edited yesterday';
  if (days < 7) return 'Edited ' + d.toLocaleDateString(undefined, { weekday: 'short' });
  return 'Edited ' + d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

async function showLibrary() {
  show('library');
  settings.lastNb = null;
  saveSettings();
  S.nb = null;
  let res;
  try { res = await store.listNotebooks(); } catch (e) { return handleFatal(e); }
  const grid = $('#nb-grid');
  const boardInfo = res.list.find(n => n.kind === 'postits');
  const list = res.list.filter(n => !n.kind);
  $('#lib-empty').hidden = list.length > 0;
  const notes = boardInfo ? boardInfo.pages : 0;
  grid.innerHTML = `
    <div class="nb">
      <button type="button" class="nb-open" data-board>
        <span class="nb-cover board-cover"><span class="sticky s1"></span><span class="sticky s2"></span><span class="sticky s3"><span>Post-its</span></span></span>
        <span><span class="nb-name">Post-its</span><br><span class="nb-meta">${notes ? `${notes} note${notes === 1 ? '' : 's'}${boardInfo.updated ? ' · ' + esc(relDate(boardInfo.updated)) : ''}` : 'Quick sticky notes'}</span></span>
      </button>
    </div>` + list.map((nb, i) => `
    <div class="nb">
      <button type="button" class="nb-open" data-open="${esc(nb.id)}" aria-label="${esc(nb.name)}, ${nb.pages} page${nb.pages === 1 ? '' : 's'}">
        ${coverHTML(nb, i)}
        <span class="nb-meta">${nb.pages} page${nb.pages === 1 ? '' : 's'}</span>
      </button>
      <button type="button" class="icon-btn nb-more" aria-label="Options for ${esc(nb.name)}" aria-haspopup="menu" data-more="${esc(nb.id)}" data-name="${esc(nb.name)}" data-spine="${colour.isHex(nb.spine) ? nb.spine : SPINES[i % SPINES.length]}" data-icon="more"></button>
    </div>`).join('');
  fillIcons(grid);
  if (res.offline) toast('You’re offline. Showing notebooks saved on this device.');
  renderWhere();
}

// A cover: its colour, the title, and when it was made and last changed. The block of page edges
// behind it gets thicker as the notebook fills up.
const shortDate = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function coverHTML(nb, i = 0) {
  const c = colour.isHex(nb.spine) ? nb.spine : SPINES[i % SPINES.length];
  const n = nb.pages || 0;
  const layers = n < 3 ? 1 : n < 10 ? 2 : n < 25 ? 3 : n < 50 ? 4 : n < 100 ? 5 : 6;
  const dates = [nb.created ? `Created ${esc(shortDate(nb.created))}` : '', nb.updated ? esc(relDate(nb.updated)) : ''].filter(Boolean).join('<br>');
  return `<span class="nb-block" data-layers="${layers}"><span class="nb-cover solid" style="--c:${c};--t:${colour.textOn(c)}">
    <span class="nb-title">${esc(nb.name)}</span>${dates ? `<span class="nb-dates">${dates}</span>` : ''}</span></span>`;
}

function coverDialogHTML(name, value) {
  return `<div class="cover-pick"><div class="cover-preview">${coverHTML({ name: name || 'Untitled', spine: value, pages: 1 })}</div>
    ${colour.panelHTML({ kind: 'cover', presets: COVERS, value, cols: 10 })}</div>`;
}
function wireCoverDialog(f, value, getName, onPick) {
  const repaint = c => {
    const cov = f.querySelector('.cover-preview .nb-cover');
    cov.style.setProperty('--c', c);
    cov.style.setProperty('--t', colour.textOn(c));
    cov.querySelector('.nb-title').textContent = getName() || 'Untitled';
  };
  colour.wirePanel(f, value, c => { onPick(c); repaint(c); }, COVERS);
  return repaint;
}

function renderWhere() {
  $('#where').textContent = `Each notebook is a folder in Google Drive › ${INFO.rootName || 'Notes'}, with one file per page.`;
}

$('#nb-grid').addEventListener('click', async e => {
  if (e.target.closest('[data-board]')) {
    try { return openPages(await store.openBoard()); } catch (err) { return toast(errorText(err)); }
  }
  const open = e.target.closest('[data-open]');
  if (open) return openPages(open.dataset.open);
  const more = e.target.closest('[data-more]');
  if (more) {
    const id = more.dataset.more, name = more.dataset.name;
    openMenu(more, item('edit', 'Rename', '', 'data-a="rename"') + item('palette', 'Cover colour', '', 'data-a="cover"') + item('trash', 'Delete notebook', '', 'data-a="delete"', 'danger'), m => {
      m.onclick = async ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        closeMenu();
        if (a.dataset.a === 'rename') {
          const nn = await dialog({
            title: 'Rename notebook', confirm: 'Rename',
            body: `<label>Name<input type="text" name="name" maxlength="120" value="${esc(name)}" required></label>`,
            read: f => f.name.value.trim() || undefined
          });
          if (nn && nn !== name) {
            try { await store.renameNotebook(id, nn); showLibrary(); } catch (err) { toast(errorText(err)); }
          }
        } else if (a.dataset.a === 'cover') {
          let spine = more.dataset.spine;
          const ok = await dialog({
            title: 'Cover colour', confirm: 'Save',
            body: coverDialogHTML(name, spine),
            setup: f => { wireCoverDialog(f, spine, () => name, c => { spine = c; }); },
            read: () => spine
          });
          if (ok) {
            try { await store.setCover(id, ok); showLibrary(); } catch (err) { toast(errorText(err)); }
          }
        } else {
          const ok = await dialog({
            title: `Delete “${name}”?`, confirm: 'Delete', danger: true,
            body: '<p>The notebook folder moves to your Google Drive bin, where you can restore it for 30 days.</p>'
          });
          if (ok) {
            try { await store.deleteNotebook(id); showLibrary(); } catch (err) { toast(errorText(err)); }
          }
        }
      };
    });
  }
});

$('#new-nb').addEventListener('click', async () => {
  let spine = COVERS[0][1];
  const res = await dialog({
    title: 'New notebook', confirm: 'Create',
    body: `<label>Name<input type="text" name="name" maxlength="120" placeholder="e.g. Physics" required></label>
      <fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:6px">
        <legend style="font-size:14px;font-weight:500;padding:0;margin-bottom:6px">Line spacing</legend>
        <div class="seg" role="radiogroup" aria-label="Line spacing">
          <button type="button" role="radio" aria-checked="true" data-sp="narrow">Narrow · 7 mm</button>
          <button type="button" role="radio" aria-checked="false" data-sp="wide">Wide · 8.7 mm</button>
        </div>
      </fieldset>
      <fieldset style="border:0;padding:0;margin:0">
        <legend style="font-size:14px;font-weight:500;padding:0;margin-bottom:6px">Cover colour</legend>
        ${coverDialogHTML('', spine)}
      </fieldset>`,
    setup: f => {
      f.addEventListener('click', e => {
        const sp = e.target.closest('[data-sp]');
        if (sp) f.querySelectorAll('[data-sp]').forEach(b => b.setAttribute('aria-checked', String(b === sp)));
      });
      const repaint = wireCoverDialog(f, spine, () => f.name.value.trim(), c => { spine = c; });
      f.name.addEventListener('input', () => repaint(spine));
    },
    read: f => {
      const name = f.name.value.trim();
      if (!name) { f.name.focus(); return undefined; }
      return { name, spacing: f.querySelector('[data-sp][aria-checked="true"]').dataset.sp, spine };
    }
  });
  if (!res) return;
  try {
    const nb = await store.createNotebook(res.name, res.spacing, res.spine);
    openNotebook(nb.id, 0);
  } catch (e) { toast(errorText(e)); }
});

$('#lib-more').addEventListener('click', e => {
  openMenu(e.currentTarget,
    item('import', 'Import from Samsung Notes', '.sdocx files: handwriting becomes editable ink', 'data-a="samsung"') +
    item('sync', 'Sync now', '', 'data-a="sync"') +
    item('link', 'Reconnect Google Drive', 'Use this if saving keeps failing', 'data-a="reconnect"') +
    '<div class="sep"></div>' + item('info', 'About Klad', '', 'data-a="about"'),
    m => {
      m.onclick = ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        closeMenu();
        if (a.dataset.a === 'sync') store.syncNow();
        else if (a.dataset.a === 'samsung') pickSamsungFiles();
        else if (a.dataset.a === 'about') showAbout();
        else location.href = '/auth/google/start';
      };
    });
});

/* ---------- about ---------- */

// Version: the Cloudflare version this Worker is running (as listed under Deployments), and its date.
function versionHTML(v) {
  if (!v || !v.id) return 'Running locally';
  const when = v.created ? new Date(v.created) : null;
  const date = when && !isNaN(when) ? when.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  return `<code title="${esc(v.id)}">${esc(v.id.slice(0, 8))}</code>${date ? ` · ${esc(date)}` : ''}`;
}
function showAbout() {
  const lockup = $('#connect .brand-lockup').outerHTML; // the logo and wordmark, as on the connect screen
  const src = INFO.sourceUrl ? `<a href="${esc(INFO.sourceUrl)}" target="_blank" rel="noopener">${esc(INFO.sourceUrl.replace(/^https:\/\//, ''))}</a>` : 'Shared under the licence below';
  dialog({
    title: 'About Klad', cancel: '', confirm: 'Close',
    body: `<div class="about">${lockup}
      <div class="meaning">
        <p><b lang="nl">klad</b> <span class="say">· Nederlands · say “klaht”</span></p>
        <p>A rough draft: the first version you scribble down, before it becomes neat. In Nederlands a <i lang="nl">kladblok</i> is a scratch pad.</p>
        <p>It can also mean a blot or smudge, like a drop of ink on the page.</p>
      </div>
      <dl>
        <dt>Version</dt><dd>${esc(INFO.appVersion || '—')}</dd>
        <dt>Deployment</dt><dd>${versionHTML(INFO.version)}</dd>
        <dt>Signed in as</dt><dd>${esc(INFO.user || '—')}</dd>
        <dt>Notes saved to</dt><dd>Google Drive › ${esc(INFO.rootName || 'Notes')}</dd>
        <dt>Source code</dt><dd>${src}</dd>
        <dt>Licence</dt><dd>GNU General Public License v3</dd>
      </dl></div>`
  });
}

/* ---------- import from Samsung Notes ---------- */

function pickSamsungFiles() {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  // No file-type filter: phones don't know the .sdocx type and would grey the files out.
  input.addEventListener('change', () => { if (input.files.length) importSamsung([...input.files]); });
  input.click();
}

async function importSamsung(files) {
  show('loading');
  const msg = t => { $('#loading p').textContent = t; };
  const done = [], failed = [];
  const totals = { text: 0, images: 0, other: 0 };
  let samsung;
  try {
    msg('Getting the Samsung Notes reader ready… (first time only)');
    samsung = await import('./samsung.js');
  } catch (e) { toast(errorText(e)); return showLibrary(); }

  for (let f = 0; f < files.length; f++) {
    const file = files[f];
    const label = files.length > 1 ? ` (${f + 1} of ${files.length})` : '';
    try {
      msg(`Reading “${file.name}”${label}…`);
      const conv = await samsung.convert(file);
      for (const k of Object.keys(totals)) totals[k] += conv.report[k];
      const nb = await store.createNotebook(conv.name, 'narrow', SPINES[(done.length + 1) % SPINES.length]);
      const ids = [];
      for (let i = 0; i < conv.pages.length; i++) {
        msg(`Saving “${conv.name}”${label}: page ${i + 1} of ${conv.pages.length}…`);
        const made = await store.apiCall(`/api/notebooks/${nb.id}/pages?name=${encodeURIComponent(`Page ${i + 1}.svg`)}`, {
          method: 'POST', headers: { 'content-type': 'image/svg+xml' }, body: ink.toSVG(conv.pages[i], 'narrow')
        });
        ids.push(made.id);
      }
      await store.apiCall(`/api/notebooks/${nb.id}/manifest`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ manifest: { ...nb.manifest, pages: ids }, manifestId: nb.manifestId })
      });
      done.push(`${conv.name} (${ids.length} page${ids.length === 1 ? '' : 's'})`);
    } catch (e) {
      console.error(e);
      failed.push(`${file.name}: ${errorText(e)}`);
    }
  }
  msg('Loading…');
  await showLibrary();
  const left = [];
  if (totals.text) left.push(`${totals.text} typed text box${totals.text === 1 ? '' : 'es'}`);
  if (totals.images) left.push(`${totals.images} image${totals.images === 1 ? '' : 's'}`);
  if (totals.other) left.push(`${totals.other} other item${totals.other === 1 ? '' : 's'}`);
  await dialog({
    title: failed.length && !done.length ? 'Import didn’t work' : 'Imported from Samsung Notes',
    cancel: '', confirm: 'OK',
    body: (done.length ? `<p>New notebook${done.length === 1 ? '' : 's'}:</p><ul>${done.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '') +
      (left.length ? `<p>Only handwriting and shapes come across from Samsung Notes, so these were left out: ${esc(left.join(', '))}.</p>` : '') +
      (failed.length ? `<p>Couldn’t import:</p><ul>${failed.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '')
  });
}

/* ---------- notebook & pages ---------- */

async function loadNotebook(id) {
  S.nb = await store.openNotebook(id);
  S.order = store.pageOrder(S.nb);
  if (!S.order.length && !board()) {
    const r = await store.addPage(S.nb.id);
    S.nb = r.nb;
    S.order = store.pageOrder(S.nb);
  }
  settings.lastNb = id;
  saveSettings();
}

// Opens a notebook at one page, in the editor.
async function openNotebook(id, index) {
  show('editor');
  $('#nb-name').textContent = '';
  $('#page-name').textContent = 'Opening…';
  try { await loadNotebook(id); } catch (e) { toast(errorText(e)); return showLibrary(); }
  $('#nb-name').textContent = S.nb.name;
  S.zoom = 1;
  await goToPage(Math.max(0, Math.min(index || 0, S.order.length - 1)));
}

/* ---------- page overview ---------- */

// Opens a notebook as a grid of page thumbnails.
async function openPages(id) {
  S.page = null;
  show('pages');
  $('#pages-name').textContent = 'Opening…';
  $('#pg-grid').innerHTML = '';
  try { await loadNotebook(id); } catch (e) { toast(errorText(e)); return showLibrary(); }
  showPages();
}

function showPages() {
  show('pages');
  settings.lastPage = -1; // reopen the app on the overview
  saveSettings();
  thumbCache.clear();
  renderPages();
}

function pageTitle(id, i) {
  const f = S.nb.files.find(x => x.id === id);
  return f ? f.name.replace(/\.svg$/i, '') : `Page ${i + 1}`;
}
function sectionName(id) {
  const s = (S.nb.sections || []).find(x => x.id === id);
  return s ? s.name : 'Section';
}
const collapsed = () => (settings.collapsed ||= {});

let gridToken = 0;
function renderPages() {
  if (!S.nb || drag) return;
  const token = ++gridToken;
  $('#pages').classList.toggle('board', board());
  $('#pages-kind').textContent = board() ? 'Board' : 'Notebook';
  $('#pages-name').textContent = board() ? 'Post-its' : S.nb.name;
  const st = store.structure(S.nb);
  S.order = st.pages;
  const card = id => {
    const i = S.order.indexOf(id), name = pageTitle(id, i);
    return `<div class="pg" data-id="${esc(id)}">
      <button type="button" class="pg-open" data-page="${i}" aria-label="Open ${esc(name)}"><canvas class="pg-thumb"></canvas></button>
      <span class="pg-name">${esc(name)}</span>
      <button type="button" class="icon-btn nb-more" data-pgmore="${i}" aria-label="Options for ${esc(name)}" aria-haspopup="menu" data-icon="more"></button>
    </div>`;
  };
  const grid = $('#pg-grid');
  grid.innerHTML = st.items.map(id => {
    if (!st.sections[id]) return card(id);
    const pages = st.sections[id], shut = !!collapsed()[id], name = sectionName(id);
    return `<section class="sec${shut ? ' shut' : ''}" data-sec="${esc(id)}">
      <div class="sec-head">
        <button type="button" class="sec-toggle" data-sectoggle aria-expanded="${!shut}" aria-label="${shut ? 'Show' : 'Hide'} pages in ${esc(name)}" data-icon="forward"></button>
        <span class="sec-name">${esc(name)}</span>
        <span class="sec-count">${pages.length} page${pages.length === 1 ? '' : 's'}</span>
        <button type="button" class="icon-btn" data-secmore aria-label="Options for section ${esc(name)}" aria-haspopup="menu" data-icon="more"></button>
      </div>
      <div class="pg-grid sec-list" data-list="${esc(id)}" data-empty="Drag pages here, or use ⋯ › Add page">${pages.map(card).join('')}</div>
    </section>`;
  }).join('');
  fillIcons(grid);
  const cards = [...grid.querySelectorAll('.pg')].filter(c => !c.closest('.sec.shut'));
  let next = 0;
  const run = async () => {
    while (next < cards.length && token === gridToken) {
      const c = cards[next++];
      await drawThumb(c, c.dataset.id, token);
    }
  };
  run(); run(); run(); // three pages at a time
}

const thumbCache = new Map(); // page id -> strokes last drawn, so re-renders after a drag are instant
async function drawThumb(card, id, token) {
  let t = thumbCache.get(id);
  if (!t) {
    let rec;
    try { rec = await store.loadPage(S.nb, id); } catch { return; }
    if (token !== gridToken || !card.isConnected) return;
    if (rec.name) card.querySelector('.pg-name').textContent = rec.name.replace(/\.svg$/i, '');
    t = { strokes: rec.strokes || [], note: board() ? rec.note || ink.NOTE_COLOURS[0][1] : null };
    thumbCache.set(id, t); // cleared whenever the overview is opened or a sync changes pages
  }
  const c = card.querySelector('canvas');
  const [pw, ph] = ink.size(t.note);
  const w = c.clientWidth || 160, dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(w * dpr * ph / pw);
  const ctx = c.getContext('2d');
  const k = c.width / pw;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const dark = t.note ? ink.noteDark(t.note) : S.dark;
  ink.drawPaper(ctx, spacing(), { dark, lines: true, note: t.note });
  ink.drawStrokes(ctx, t.strokes, { dark });
}

function openPageFromGrid(i) {
  show('editor');
  $('#nb-name').textContent = S.nb.name;
  S.zoom = 1;
  goToPage(i);
}

async function ensureAPage() {
  if (S.order.length || board()) return;
  const r = await store.addPage(S.nb.id);
  S.nb = r.nb;
  S.order = store.pageOrder(S.nb);
}

async function askName(title, value, confirm) {
  return dialog({
    title, confirm,
    body: `<label>Name<input type="text" name="name" maxlength="120" value="${esc(value)}" required></label>`,
    read: f => f.name.value.trim() || undefined
  });
}

async function addSection() {
  const name = await askName('New section', '', 'Create section');
  if (!name) return;
  try {
    const r = await store.createSection(S.nb.id, name);
    S.nb = r.nb;
    renderPages();
  } catch (e) { toast(e instanceof store.OfflineError ? 'Sections are folders in Google Drive, so making one needs a connection.' : errorText(e)); }
}

async function addPageIn(sectionId) {
  const r = await store.addPage(S.nb.id, null, sectionId || null);
  S.nb = r.nb;
  S.order = store.pageOrder(S.nb);
  if (sectionId) { delete collapsed()[sectionId]; saveSettings(); }
  openPageFromGrid(S.order.indexOf(r.id));
}

function noteMenu(more) {
  const id = S.order[+more.dataset.pgmore];
  const cur = (thumbCache.get(id) || {}).note || ink.NOTE_COLOURS[0][1];
  const card = more.closest('.pg');
  openMenu(more, notePanel(cur) + item('trash', 'Delete post-it', '', 'data-a="del"', 'danger'), m => {
    colour.wirePanel(m, cur, async (hex, final) => {
      // Shows on the thumbnail as you pick; saved when you let go.
      const t = thumbCache.get(id);
      if (t) { thumbCache.set(id, { ...t, note: hex }); drawThumb(card, id, gridToken); }
      if (!final) return;
      const rec = await store.loadPage(S.nb, id);
      rec.note = hex;
      await store.savePage(rec);
      settings.noteColour = hex; saveSettings();
    }, ink.NOTE_COLOURS);
    m.onclick = async ev => {
      if (!ev.target.closest('[data-a="del"]')) return;
      closeMenu();
      if (!(await dialog({ title: 'Delete this post-it?', body: '<p>Its file moves to your Google Drive bin.</p>', confirm: 'Delete', danger: true }))) return;
      S.nb = await store.deletePage(S.nb.id, id);
      S.order = store.pageOrder(S.nb);
      renderPages();
    };
  });
}
const notePanel = cur => `<div class="label">Colour</div>` + colour.panelHTML({ kind: 'note', presets: ink.NOTE_COLOURS, value: cur, round: true, cols: 6 });

async function newNote(after) {
  const note = colour.isHex(settings.noteColour) ? settings.noteColour : ink.NOTE_COLOURS[0][1];
  const r = await store.addPage(S.nb.id, after || null, null, { first: !after, note });
  S.nb = r.nb;
  S.order = store.pageOrder(S.nb);
  return r.id;
}

function pageMenu(more) {
  if (board()) return noteMenu(more);
  const i = +more.dataset.pgmore, id = S.order[i], name = pageTitle(id, i);
  const st = store.structure(S.nb);
  const here = st.where.get(id) || null;
  const targets = [...(here ? [[null, 'Not in a section']] : []), ...st.items.filter(x => st.sections[x] && x !== here).map(x => [x, sectionName(x)])];
  const html = targets.map(([sid, label], n) => item('folder', `Move to ${label}`, '', `data-a="move" data-n="${n}"`)).join('') +
    item('trash', 'Delete page', '', 'data-a="del"', 'danger');
  openMenu(more, html, m => {
    m.onclick = async ev => {
      const a = ev.target.closest('[data-a]');
      if (!a) return;
      closeMenu();
      if (a.dataset.a === 'move') {
        const [sid] = targets[+a.dataset.n];
        S.nb = await store.movePageTo(S.nb.id, id, sid);
        if (sid) { delete collapsed()[sid]; saveSettings(); }
        return renderPages();
      }
      const ok = await dialog({ title: `Delete “${name}”?`, body: '<p>The page file moves to your Google Drive bin.</p>', confirm: 'Delete page', danger: true });
      if (!ok) return;
      S.nb = await store.deletePage(S.nb.id, id);
      S.order = store.pageOrder(S.nb);
      await ensureAPage();
      renderPages();
    };
  });
}

function sectionMenu(btn) {
  const sid = btn.closest('[data-sec]').dataset.sec, name = sectionName(sid);
  const count = (store.structure(S.nb).sections[sid] || []).length;
  const html = item('addpage', 'Add page', '', 'data-a="add"') + item('edit', 'Rename section', '', 'data-a="rename"') +
    item('trash', 'Delete section', count ? 'Choose what happens to its pages' : '', 'data-a="del"', 'danger');
  openMenu(btn, html, m => {
    m.onclick = async ev => {
      const a = ev.target.closest('[data-a]');
      if (!a) return;
      closeMenu();
      try {
        if (a.dataset.a === 'add') return addPageIn(sid);
        if (a.dataset.a === 'rename') {
          const nn = await askName('Rename section', name, 'Rename');
          if (nn && nn !== name) { S.nb = await store.renameSection(S.nb.id, sid, nn); renderPages(); }
          return;
        }
        let keep = true;
        if (count) {
          keep = await dialog({
            title: `Delete “${name}”?`, confirm: 'Delete section', danger: true,
            body: `<p>The section’s folder moves to your Google Drive bin.</p>
              <label class="radio"><input type="radio" name="keep" value="1" checked> Keep its ${count} page${count === 1 ? '' : 's'} in the notebook</label>
              <label class="radio"><input type="radio" name="keep" value="0"> Delete the pages too</label>`,
            read: f => f.keep.value === '1'
          });
          if (keep === null) return;
        } else if (!(await dialog({ title: `Delete “${name}”?`, body: '<p>The empty section’s folder moves to your Google Drive bin.</p>', confirm: 'Delete section', danger: true }))) return;
        S.nb = await store.deleteSection(S.nb.id, sid, keep);
        delete collapsed()[sid];
        saveSettings();
        S.order = store.pageOrder(S.nb);
        await ensureAPage();
        renderPages();
      } catch (e) { toast(e instanceof store.OfflineError ? 'Sections are folders in Google Drive, so this needs a connection.' : errorText(e)); }
    };
  });
}

$('#pg-grid').addEventListener('click', e => {
  if (dragJustEnded) { e.preventDefault(); e.stopPropagation(); return; }
  const open = e.target.closest('[data-page]');
  if (open) return openPageFromGrid(+open.dataset.page);
  const more = e.target.closest('[data-pgmore]');
  if (more) return pageMenu(more);
  const smore = e.target.closest('[data-secmore]');
  if (smore) return sectionMenu(smore);
  const head = e.target.closest('.sec-head');
  if (head) {
    const sid = head.parentElement.dataset.sec;
    if (collapsed()[sid]) delete collapsed()[sid]; else collapsed()[sid] = true;
    saveSettings();
    renderPages();
  }
});

$('#pages-add').addEventListener('click', async e => {
  if (board()) {
    const id = await newNote();
    return openPageFromGrid(S.order.indexOf(id));
  }
  openMenu(e.currentTarget, item('addpage', 'New page', '', 'data-a="page"') + item('folder', 'New section', 'A folder in this notebook', 'data-a="section"'), m => {
    m.onclick = ev => {
      const a = ev.target.closest('[data-a]');
      if (!a) return;
      closeMenu();
      if (a.dataset.a === 'section') addSection(); else addPageIn(null);
    };
  });
});
$('#pages-back').addEventListener('click', () => showLibrary());

/* ---------- drag to reorder ---------- */
// Mouse: press and move. Pen and touch: press and hold, then move (a quick swipe still scrolls).

let drag = null;
let dragJustEnded = false;
let press = null;

function dragSource(target) {
  if (target.closest('[data-pgmore], [data-secmore], [data-sectoggle]')) return null;
  return target.closest('.pg') || target.closest('.sec-head');
}

$('#pg-grid').addEventListener('pointerdown', e => {
  if (drag || e.button > 0) return;
  const src = dragSource(e.target);
  if (!src) return;
  const el = src.classList.contains('sec-head') ? src.parentElement : src;
  press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, timer: null };
  if (e.pointerType !== 'mouse') {
    press.timer = setTimeout(() => { if (press) startDrag(press.x, press.y); }, 380);
  }
});
window.addEventListener('pointermove', e => {
  if (drag && e.pointerId === drag.pointer) { e.preventDefault(); moveDrag(e.clientX, e.clientY); return; }
  if (!press || e.pointerId !== press.id) return;
  const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (press.type === 'mouse') { if (d > 6) startDrag(e.clientX, e.clientY); }
  else if (d > 10) { clearTimeout(press.timer); press = null; } // it's a scroll
  else { press.x = e.clientX; press.y = e.clientY; }
}, { passive: false });
const endPress = e => {
  if (press && e.pointerId === press.id) { clearTimeout(press.timer); press = null; }
  if (drag && e.pointerId === drag.pointer) endDrag(e.type === 'pointercancel');
};
window.addEventListener('pointerup', endPress);
window.addEventListener('pointercancel', endPress);
// While dragging with a finger or pen, stop the page from scrolling instead.
document.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
$('#pg-grid').addEventListener('contextmenu', e => { if (press || drag) e.preventDefault(); });

function startDrag(x, y) {
  const { el, id } = press;
  clearTimeout(press.timer);
  press = null;
  closeMenu();
  const isSec = el.classList.contains('sec');
  const r = (isSec ? el.querySelector('.sec-head') : el).getBoundingClientRect();
  const ghost = (isSec ? el.querySelector('.sec-head') : el).cloneNode(true);
  ghost.classList.add('drag-ghost');
  ghost.style.width = r.width + 'px';
  if (!isSec) {
    const from = el.querySelector('canvas'), to = ghost.querySelector('canvas');
    to.width = from.width; to.height = from.height;
    to.getContext('2d').drawImage(from, 0, 0);
  }
  document.body.appendChild(ghost);
  el.classList.add('dragging');
  document.body.classList.add('is-dragging');
  drag = { el, isSec, ghost, pointer: id, dx: x - r.left, dy: y - r.top, x, y, scroll: null, opened: null };
  if (navigator.vibrate) navigator.vibrate(8);
  moveDrag(x, y);
  drag.scroll = setInterval(autoScroll, 16);
}

function autoScroll() {
  const sc = $('#pages .lib-main'), r = sc.getBoundingClientRect(), edge = 60;
  let v = 0;
  if (drag.y < r.top + edge) v = -Math.ceil((r.top + edge - drag.y) / 4);
  else if (drag.y > r.bottom - edge) v = Math.ceil((drag.y - (r.bottom - edge)) / 4);
  if (v) { sc.scrollTop += v; placeAt(drag.x, drag.y); }
}

function moveDrag(x, y) {
  drag.x = x; drag.y = y;
  drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px)`;
  placeAt(x, y);
}

// Moves the dragged element to where it would land, so the grid shows the result as you go.
function placeAt(x, y) {
  const { el, isSec } = drag;
  const grid = $('#pg-grid');
  const under = document.elementFromPoint(x, y);
  if (!under || !grid.contains(under) && under !== grid) {
    if (!under || !$('#pages .lib-main').contains(under)) return;
  }
  let list = grid;
  if (!isSec && under) {
    const head = under.closest('.sec-head');
    const sec = under.closest('.sec');
    if (head && sec !== el) {
      // Over a closed section's heading: open it so the page can go in.
      if (sec.classList.contains('shut')) { sec.classList.remove('shut'); drag.opened = sec; }
      list = sec.querySelector('.sec-list');
      if (el.parentElement !== list) list.prepend(el);
      return;
    }
    const inner = under.closest('.sec-list');
    if (inner) list = inner;
  }
  const kids = [...list.children].filter(c => c !== el);
  let before = null;
  for (const c of kids) {
    const r = c.getBoundingClientRect();
    const full = c.classList.contains('sec');
    if (y < r.top || (full ? y < r.top + Math.min(r.height / 2, 40) : (y <= r.bottom && x < r.left + r.width / 2))) { before = c; break; }
  }
  if (el.parentElement === list && (before ? el.nextElementSibling === before : el === list.lastElementChild)) return;
  list.insertBefore(el, before);
}

async function endDrag(cancelled) {
  const d = drag;
  clearInterval(d.scroll);
  d.ghost.remove();
  d.el.classList.remove('dragging');
  document.body.classList.remove('is-dragging');
  drag = null;
  dragJustEnded = true;
  setTimeout(() => { dragJustEnded = false; }, 50);
  if (cancelled) return renderPages();
  const grid = $('#pg-grid');
  const items = [], sections = {};
  for (const c of grid.children) {
    if (c.classList.contains('sec')) {
      items.push(c.dataset.sec);
      sections[c.dataset.sec] = [...c.querySelectorAll('.pg')].map(p => p.dataset.id);
    } else if (c.classList.contains('pg')) items.push(c.dataset.id);
  }
  if (d.opened) { delete collapsed()[d.opened.dataset.sec]; saveSettings(); }
  S.nb = await store.setOrder(S.nb.id, items, sections);
  S.order = store.pageOrder(S.nb);
  renderPages();
}

// Keep the overview up to date while pages sync in the background.
let gridRefresh;
function refreshGridSoon() {
  if (S.view !== 'pages') return;
  clearTimeout(gridRefresh);
  gridRefresh = setTimeout(() => { thumbCache.clear(); renderPages(); }, 400);
}

function pageLabel() {
  const total = S.order.length;
  $('#page-count').textContent = `${S.index + 1} / ${total}`;
  const rec = S.page;
  const name = rec && rec.name ? rec.name.replace(/\.svg$/i, '') : `Page ${S.index + 1}`;
  const sec = S.nb && S.order[S.index] ? store.structure(S.nb).where.get(S.order[S.index]) : null;
  $('#page-name').textContent = sec ? `${sectionName(sec)} · ${name}` : name;
  $('#prev').disabled = S.index <= 0;
  $('#next').disabled = S.index >= total - 1;
}

async function goToPage(i) {
  if (S.page) await flushSave();
  const token = ++S.loadToken;
  S.index = i;
  const id = S.order[i];
  pageLabel();
  let rec;
  try { rec = await store.loadPage(S.nb, id); } catch (e) { toast(errorText(e)); return; }
  if (token !== S.loadToken) return;
  if (!rec.name) {
    const f = S.nb.files.find(x => x.id === rec.id);
    rec.name = f ? f.name : `Page ${i + 1}.svg`;
  }
  S.page = rec;
  S.strokes = rec.strokes || [];
  S.undo = [];
  S.redo = [];
  S.selection = null;
  settings.lastPage = i;
  saveSettings();
  pageLabel();
  layout();
  renderOptions();
  updateUndo();
  if (rec.missing) toast('This page hasn’t been downloaded to this device yet. Connect to load it.');
  if (rec.unreadable) toast('This page file wasn’t made by Klad, so it can’t be edited here.');
}

$('#back').addEventListener('click', async () => { await flushSave(); store.syncNow(); S.page = null; showPages(); });
$('#prev').addEventListener('click', () => { if (S.index > 0) goToPage(S.index - 1); });
$('#next').addEventListener('click', () => { if (S.index < S.order.length - 1) goToPage(S.index + 1); });
$('#add-page').addEventListener('click', async () => {
  await flushSave();
  if (board()) { const id = await newNote(S.order[S.index]); return goToPage(S.order.indexOf(id)); }
  const r = await store.addPage(S.nb.id, S.order[S.index]);
  S.nb = r.nb;
  S.order = store.pageOrder(S.nb);
  goToPage(S.order.indexOf(r.id));
});

store.on('pageId', (oldId, newId, nb) => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  if (S.page && S.page.id === oldId) S.page.id = newId;
  S.order = store.pageOrder(nb);
  const i = S.order.indexOf(S.page ? S.page.id : '');
  if (i >= 0) S.index = i;
  pageLabel();
  refreshGridSoon();
});
store.on('notebook', nb => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  $('#nb-name').textContent = nb.name;
  S.order = store.pageOrder(nb);
  const i = S.order.indexOf(S.page ? S.page.id : '');
  if (i >= 0) S.index = i;
  else S.index = Math.min(S.index, S.order.length - 1);
  pageLabel();
  refreshGridSoon();
});
store.on('conflict', (origId, copyId, nb) => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  S.order = store.pageOrder(nb);
  if (S.page && S.page.id === origId) {
    clearTimeout(saveTimer);
    saveTimer = null;
    S.page = null;
    toast('This page was also changed on another device. Your version was kept as a separate page right after it.', 6000);
    goToPage(S.order.indexOf(origId));
  } else pageLabel();
  refreshGridSoon();
});
store.on('storage', () => {
  toast('This browser isn’t letting Klad save on the device, so notes go straight to Drive and won’t be available offline.', 8000);
});
store.on('notebookGone', id => {
  if (S.nb && S.nb.id === id && S.view === 'editor') { toast('This notebook was deleted.'); showLibrary(); }
});

/* ---------- saving ---------- */

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flushSave(true), 400);
}
// auto: the save timer (typing carries on). Otherwise you're leaving the page or exporting, so any
// text being typed is finished first.
async function flushSave(auto = false) {
  if (!auto) finishText();
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  if (S.page) {
    S.page.strokes = S.strokes;
    await store.savePage(S.page);
  }
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') { await flushSave(); store.syncNow(); }
});
window.addEventListener('pagehide', () => { flushSave(); });

/* ---------- canvas layout & rendering ---------- */

const scroller = $('#scroller');
const pageEl = $('#page');
const cPaper = $('#c-paper'), cInk = $('#c-ink'), cLive = $('#c-live');

function fitScale() {
  const w = scroller.clientWidth - (window.innerWidth <= 640 ? 16 : 32);
  let k = w / PW();
  // A post-it fits the screen both ways, so the whole note is in view without scrolling.
  if (noteOf()) k = Math.min(k, (scroller.clientHeight - (window.innerWidth <= 640 ? 120 : 72)) / PH());
  return Math.max(0.3, Math.min(k, 1.6));
}

function setCanvas(c, w, h) {
  let dpr = window.devicePixelRatio || 1;
  const max = 16e6; // iPad Safari's canvas size limit
  if (w * h * dpr * dpr > max) dpr = Math.sqrt(max / (w * h));
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = w + 'px';
  c.style.height = h + 'px';
  c._k = (c.width / w) * S.scale;
}
function ctxFor(c) {
  // Note: no "desynchronized" low-latency mode. On some Android phones it makes the top layer
  // opaque, which covers the whole page in black.
  const ctx = c.getContext('2d');
  ctx.setTransform(c._k, 0, 0, c._k, 0, 0);
  return ctx;
}

function cssSize() {
  const w = PW() * S.scale, h = PH() * S.scale;
  pageEl.style.width = w + 'px';
  pageEl.style.height = h + 'px';
  for (const c of [cPaper, cInk, cLive]) { c.style.width = w + 'px'; c.style.height = h + 'px'; }
  if (editing) styleEditor();
  return [w, h];
}

function layout() {
  S.scale = fitScale() * S.zoom;
  const [w, h] = cssSize();
  for (const c of [cPaper, cInk, cLive]) setCanvas(c, w, h);
  renderPaper();
  renderInk();
  drawLive();
}

function spacing() { return (S.nb && S.nb.manifest.lineSpacing) || 'narrow'; }

function renderPaper() {
  const ctx = ctxFor(cPaper);
  ink.drawPaper(ctx, spacing(), { dark: dk(), lines: true, note: noteOf() });
}
function renderInk(skip) {
  const ctx = ctxFor(cInk);
  ctx.clearRect(0, 0, PW(), PH());
  if (editing && editing.item) skip = new Set([...(skip || []), editing.item]); // shown in the typing box instead
  ink.drawStrokes(ctx, S.strokes, { dark: dk(), skip });
}

let liveQueued = false;
function requestLive() {
  if (liveQueued) return;
  liveQueued = true;
  requestAnimationFrame(() => { liveQueued = false; drawLive(); });
}

function drawLive() {
  const ctx = ctxFor(cLive);
  // While writing, only the area around the stroke is redrawn each frame (much less work on tablets).
  if (act && act.type === 'draw' && !S.selection) {
    if (act.box) ctx.clearRect(act.box.x - 2, act.box.y - 2, act.box.w + 4, act.box.h + 4);
    if (act.pts.length >= 3) {
      const s = { t: act.tool, c: act.colour, w: act.size, pr: act.pr ? 1 : 0, p: act.pts };
      ink.drawStroke(ctx, s, { dark: dk() });
      act.box = ink.strokeBox(s);
    }
    return;
  }
  ctx.clearRect(0, 0, PW(), PH());
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--highlight').trim() || '#DD7A0C';
  if (act && act.type === 'draw' && act.pts.length >= 3) {
    ink.drawStroke(ctx, { t: act.tool, c: act.colour, w: act.size, pr: act.pr ? 1 : 0, p: act.pts }, { dark: dk() });
  }
  if (act && act.type === 'text' && act.moved) ink.drawStroke(ctx, act.hit, { dark: dk(), dx: act.dx, dy: act.dy });
  if (act && act.type === 'lasso' && act.poly.length >= 4) {
    ctx.save();
    ctx.lineWidth = 1.5 / S.scale;
    ctx.setLineDash([6 / S.scale, 5 / S.scale]);
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent + '14';
    ctx.beginPath();
    ctx.moveTo(act.poly[0], act.poly[1]);
    for (let k = 2; k < act.poly.length; k += 2) ctx.lineTo(act.poly[k], act.poly[k + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (S.selection && S.selection.size) {
    const moving = act && act.type === 'move';
    const dx = moving ? act.dx : 0, dy = moving ? act.dy : 0;
    if (moving) for (const s of S.selection) ink.drawStroke(ctx, s, { dark: dk(), dx, dy });
    const b = ink.unionBox([...S.selection]);
    ctx.save();
    ctx.lineWidth = 1.5 / S.scale;
    ctx.setLineDash([6 / S.scale, 5 / S.scale]);
    ctx.strokeStyle = accent;
    ctx.strokeRect(b.x + dx - 4, b.y + dy - 4, b.w + 8, b.h + 8);
    ctx.restore();
  }
  if (act && act.type === 'erase' && act.x != null) {
    ctx.save();
    ctx.lineWidth = 1 / S.scale;
    ctx.strokeStyle = dk() ? '#ffffff99' : '#00000066';
    ctx.beginPath();
    ctx.arc(act.x, act.y, act.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
  S.dark = e.matches;
  if (S.view === 'editor') { renderPaper(); renderInk(); drawLive(); }
  if (S.view === 'pages') renderPages();
});
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (S.view === 'editor' && S.page) layout(); }, 120);
});

/* ---------- editing ---------- */

function commit(next, before = S.strokes) {
  S.undo.push(before);
  if (S.undo.length > 200) S.undo.shift();
  S.redo = [];
  S.strokes = next;
  const added = next.length === before.length + 1 && next[next.length - 1];
  if (added && added.t !== 'hl' && next.slice(0, -1).every((s, i) => s === before[i])) {
    ink.drawStroke(ctxFor(cInk), added, { dark: dk() }); // just add it; no need to redraw the page
  } else renderInk();
  updateUndo();
  scheduleSave();
}
function updateUndo() {
  $('#undo').disabled = !S.undo.length;
  $('#redo').disabled = !S.redo.length;
}
function undo() {
  if (!S.undo.length) return;
  S.redo.push(S.strokes);
  S.strokes = S.undo.pop();
  afterHistory();
}
function redo() {
  if (!S.redo.length) return;
  S.undo.push(S.strokes);
  S.strokes = S.redo.pop();
  afterHistory();
}
function afterHistory() {
  if (S.selection) {
    const still = [...S.selection].filter(s => S.strokes.includes(s));
    S.selection = still.length ? new Set(still) : null;
  }
  renderInk();
  drawLive();
  renderOptions();
  updateUndo();
  scheduleSave();
}
$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);
document.addEventListener('keydown', e => {
  if (S.view !== 'editor' || $('#dlg').open) return;
  if (e.target.closest && e.target.closest('textarea, input')) return; // typing: the box handles its own keys
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && S.selection) { e.preventDefault(); deleteSelection(); }
});

function clearSelection() {
  if (!S.selection) return;
  S.selection = null;
  drawLive();
  renderOptions();
}
function deleteSelection() {
  if (!S.selection) return;
  const sel = S.selection;
  S.selection = null;
  commit(S.strokes.filter(s => !sel.has(s)));
  drawLive();
  renderOptions();
}
function recolourSelection(hex) {
  if (!S.selection) return;
  const map = new Map();
  for (const s of S.selection) if (s.t === 'pen' || s.t === 'text') map.set(s, { ...s, c: hex });
  if (!map.size) return;
  const next = S.strokes.map(s => map.get(s) || s);
  S.selection = new Set([...S.selection].map(s => map.get(s) || s));
  commit(next);
  drawLive();
}

/* ---------- toolbar ---------- */

/* ---------- typed text ---------- */
// The Text tool: tap the page to type, tap typed text to edit it, drag it to move it.

const textColour = () => colourOf('tx');

// Line height: on lined pages, the ruled spacing (every second rule for big text), so each line
// sits on a rule. On post-its, which have no lines, it just follows the font size.
function lineFor(s) {
  if (noteOf()) return s * 1.35;
  const gap = ink.SPACING[spacing()] || ink.SPACING.narrow;
  return gap * Math.ceil((s * 1.15) / gap);
}

function openTextEditor(item, x, y) {
  finishText();
  clearSelection();
  let e;
  if (item) e = { item, x: item.x, y: item.y, w: item.w, s: item.s, l: item.l || item.s * 1.35, c: item.c, f: item.f || fonts.DEFAULT_FONT };
  else {
    const s = ink.TEXT_SIZES[settings.txSize], l = lineFor(s);
    const right = PW() - (noteOf() ? 24 : 32);
    x = Math.max(8, Math.min(x, right - 120));
    if (!noteOf()) {
      // Sit the first line on the rule under where you tapped.
      const gap = ink.SPACING[spacing()] || ink.SPACING.narrow;
      const row = Math.floor((y - ink.TOP) / gap);
      y = ink.TOP + (row + 1) * gap - l / 2 - 0.35 * s;
    } else y -= l / 2;
    e = { item: null, x, y, w: right - x, s, l, c: textColour(), f: settings.font };
  }
  const ta = document.createElement('textarea');
  ta.id = 'text-edit';
  ta.value = item ? item.text : '';
  ta.setAttribute('aria-label', 'Typed text');
  ta.autocapitalize = 'sentences';
  e.ta = ta;
  editing = e;
  pageEl.appendChild(ta);
  styleEditor();
  ta.addEventListener('input', autosize);
  ta.addEventListener('blur', () => finishText());
  ta.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); ta.blur(); } });
  ta.focus({ preventScroll: true });
  if (item) { ta.setSelectionRange(ta.value.length, ta.value.length); renderInk(); }
  fonts.loadFont(e.f).then(() => { if (editing === e) styleEditor(); }).catch(err => toast(err.message));
  renderOptions();
}

function styleEditor() {
  const e = editing, k = S.scale;
  Object.assign(e.ta.style, {
    left: e.x * k + 'px', top: e.y * k + 'px', width: e.w * k + 'px',
    fontSize: e.s * k + 'px', lineHeight: e.l * k + 'px', fontFamily: fonts.cssFamily(e.f),
    color: ink.displayColour(e.c, dk())
  });
  autosize();
}
function autosize() {
  if (!editing) return;
  const ta = editing.ta;
  ta.style.height = 'auto';
  ta.style.height = Math.max(ta.scrollHeight, editing.l * S.scale) + 'px';
}

function finishText() {
  if (!editing) return;
  const e = editing;
  editing = null;
  e.ta.remove();
  const text = e.ta.value.replace(/\s+$/, '');
  const made = { t: 'text', c: e.c, f: e.f, s: e.s, l: e.l, x: e.x, y: e.y, w: e.w, text };
  let next = S.strokes;
  if (e.item) {
    const i = S.strokes.indexOf(e.item);
    if (i >= 0) {
      next = S.strokes.slice();
      if (text) next[i] = made; else next.splice(i, 1);
      const same = text === e.item.text && ['c', 'f', 's'].every(k => made[k] === e.item[k]);
      if (same) next = S.strokes;
    }
  } else if (text) next = [...S.strokes, made];
  if (next !== S.strokes) commit(next); else renderInk();
  renderOptions();
}

// Colour, size and font changes apply to the text being typed (and to new text).
function restyleEditing() {
  if (!editing) return;
  editing.c = textColour();
  // A new size keeps the first line on the same rule.
  const base = editing.y + editing.l / 2 + 0.35 * editing.s;
  editing.s = ink.TEXT_SIZES[settings.txSize];
  editing.l = lineFor(editing.s);
  editing.y = base - editing.l / 2 - 0.35 * editing.s;
  editing.f = settings.font;
  styleEditor();
  editing.ta.focus({ preventScroll: true });
}

async function chooseFont(name) {
  name = name.trim().replace(/\s+/g, ' ');
  if (!fonts.validFamily(name)) { toast('Font names use letters, numbers and spaces only.'); return; }
  toast(`Loading ${name}…`, 15000);
  try { await fonts.loadFont(name); } catch (err) { toast(err.message); return; }
  $('#toast').hidden = true;
  settings.font = name;
  settings.recentFonts = [name, ...(settings.recentFonts || []).filter(f => f !== name)].slice(0, 6);
  saveSettings();
  if (editing) { editing.f = name; styleEditor(); }
  renderOptions();
}

function fontMenu(btn) {
  const list = [...new Set([settings.font, ...(settings.recentFonts || []), ...fonts.SUGGESTED])];
  openMenu(btn,
    '<div class="label">Font · any Google Font</div>' +
    list.map(f => radioItem(esc(f), f === settings.font, `data-pick="${esc(f)}" style="font-family:${esc(fonts.isReady(f) ? fonts.cssFamily(f) : 'inherit')}"`)).join('') +
    '<div class="sep"></div>' + item('font', 'Other Google Font…', 'Type its name from fonts.google.com', 'data-a="other"'),
    m => {
      m.onclick = async ev => {
        const pick = ev.target.closest('[data-pick]');
        if (pick) { closeMenu(); return chooseFont(pick.dataset.pick); }
        if (!ev.target.closest('[data-a="other"]')) return;
        closeMenu();
        const name = await dialog({
          title: 'Use a Google Font', confirm: 'Use font',
          body: '<p>Type the name of any font on <a href="https://fonts.google.com" target="_blank" rel="noopener">fonts.google.com</a>, such as Nunito or Indie Flower.</p><label>Font name<input type="text" name="name" maxlength="60" required autocomplete="off" autocapitalize="words"></label>',
          read: f => f.name.value
        });
        if (name) chooseFont(name);
      };
    });
}

// Each tool's colour is a preset's number, or a custom colour's hex code.
const COLOUR_KEY = { pen: 'penColour', hl: 'hlColour', tx: 'txColour' };
const presetsFor = tool => (tool === 'hl' ? HL_COLOURS : PEN_COLOURS);
function colourOf(tool) {
  const v = settings[COLOUR_KEY[tool]], list = presetsFor(tool);
  return colour.isHex(v) ? v : (list[v] || list[0])[1];
}
function setColour(tool, hex) {
  const i = presetsFor(tool).findIndex(([, c]) => c.toLowerCase() === hex.toLowerCase());
  settings[COLOUR_KEY[tool]] = i >= 0 ? i : hex;
  saveSettings();
}
function currentColour(tool = settings.tool) {
  return colourOf(tool === 'hl' ? 'hl' : 'pen');
}
function currentSize(tool = settings.tool) {
  return tool === 'hl' ? HL_SIZES[settings.hlSize] : PEN_SIZES[settings.penSize];
}

function renderTools() {
  for (const b of $$('.tool')) b.setAttribute('aria-pressed', String(b.dataset.tool === settings.tool));
  $('.tool[data-tool="pen"] .tool-dot').style.background = colourOf('pen');
  $('.tool[data-tool="hl"] .tool-dot').style.background = colourOf('hl');
}

// Preset swatches, the custom colour in use (if any), and a rainbow button for any colour.
function swatchesHTML(list, current, attr) {
  const custom = colour.isHex(current) ? current : null;
  const sw = (name, hex, a, on) => `<button type="button" role="radio" class="swatch" aria-label="${name}" aria-checked="${on}" ${a}><span class="ring"><span class="fill" style="background:${hex}"></span></span></button>`;
  return `<div class="group" role="radiogroup" aria-label="Colour">${list.map(([name, hex], i) => sw(name, hex, `${attr}="${i}"`, i === current)).join('')}` +
    (custom ? sw(`Custom colour ${custom}`, custom, `${attr}-hex="${custom}"`, true) : '') +
    `<button type="button" class="swatch any" aria-label="Any colour" aria-haspopup="menu" ${attr}-any><span class="ring"><span class="fill"></span></span></button></div>`;
}

function colourMenu(btn, tool) {
  const kind = tool === 'hl' ? 'hl' : 'ink';
  const value = tool === 'sel' ? colourOf('pen') : colourOf(tool);
  const presets = tool === 'hl' ? HL_COLOURS : PEN_COLOURS;
  openMenu(btn, `<div class="label">${tool === 'sel' ? 'Recolour selection' : 'Colour'}</div>` + colour.panelHTML({ kind, presets, value, round: true, cols: 6 }), m => {
    m.querySelector('.cp-more').hidden = false;
    m.querySelector('[data-cp-any]').setAttribute('aria-expanded', 'true');
    colour.wirePanel(m, value, (hex, final) => {
      if (tool === 'sel') { if (final) { closeMenu(); recolourSelection(hex); } return; }
      setColour(tool, hex);
      renderTools();
      restyleEditing();
      if (final) { closeMenu(); renderOptions(); }
    }, presets);
  });
}

function renderOptions() {
  renderTools();
  const o = $('#options');
  const t = settings.tool;
  if (t === 'pen' || t === 'hl') {
    const list = t === 'hl' ? HL_COLOURS : PEN_COLOURS;
    const ci = t === 'hl' ? settings.hlColour : settings.penColour;
    const si = t === 'hl' ? settings.hlSize : settings.penSize;
    const dots = t === 'hl' ? [8, 12, 18] : [4, 7, 11];
    const hex = colourOf(t);
    o.innerHTML = swatchesHTML(list, ci, 'data-colour') + '<div class="divider"></div>' +
      `<div class="group" role="radiogroup" aria-label="Thickness">${dots.map((px, i) =>
        `<button type="button" role="radio" class="size" aria-label="${SIZE_NAMES[i]}" aria-checked="${i === si}" data-size="${i}"><span class="dot" style="width:${px}px;height:${px}px;background:${hex}"></span></button>`).join('')}</div>`;
  } else if (t === 'tx') {
    const sizes = ['Small', 'Medium', 'Large'];
    o.innerHTML = swatchesHTML(PEN_COLOURS, settings.txColour, 'data-colour') + '<div class="divider"></div>' +
      `<div class="group" role="radiogroup" aria-label="Text size">${sizes.map((n, i) =>
        `<button type="button" role="radio" class="size tsize" aria-label="${n} text" aria-checked="${i === settings.txSize}" data-txsize="${i}"><span style="font-size:${[13, 17, 22][i]}px">A</span></button>`).join('')}</div>` +
      `<div class="divider"></div><button type="button" class="btn font-btn" data-font aria-haspopup="menu" style="font-family:${esc(fonts.cssFamily(settings.font))}">${esc(settings.font)}</button>` +
      `<span class="hint">${editing ? 'Tap away from the box when you’re done.' : 'Tap the page to type. Tap text to edit it, or drag it to move it.'}</span>`;
  } else if (t === 'er') {
    o.innerHTML = `<div class="seg" role="radiogroup" aria-label="Eraser mode">
        <button type="button" role="radio" aria-checked="${settings.eraser === 'stroke'}" data-eraser="stroke">Whole stroke</button>
        <button type="button" role="radio" aria-checked="${settings.eraser === 'part'}" data-eraser="part">Partial</button>
      </div>
      <button type="button" class="btn danger" data-clear>Clear page</button>`;
  } else if (S.selection && S.selection.size) {
    o.innerHTML = swatchesHTML(PEN_COLOURS, -1, 'data-recolour') +
      `<button type="button" class="btn danger" data-delsel><span data-icon="trash"></span>Delete</button>
       <span class="hint">Drag inside the box to move.</span>`;
    fillIcons(o);
  } else {
    o.innerHTML = '<span class="hint">Draw around ink to select it, then move, recolour or delete.</span>';
  }
}

$('.tools').addEventListener('click', e => {
  const b = e.target.closest('.tool');
  if (!b) return;
  finishText();
  settings.tool = b.dataset.tool;
  saveSettings();
  if (settings.tool !== 'la') clearSelection();
  renderOptions();
});

$('#options').addEventListener('pointerdown', e => { if (editing && e.target.closest('button')) e.preventDefault(); });
$('#options').addEventListener('click', async e => {
  const c = e.target.closest('[data-colour]');
  if (c) { settings[COLOUR_KEY[settings.tool] || 'penColour'] = +c.dataset.colour; saveSettings(); renderOptions(); restyleEditing(); return; }
  const ch = e.target.closest('[data-colour-hex]');
  if (ch) { setColour(settings.tool, ch.dataset.colourHex); renderOptions(); restyleEditing(); return; }
  const ca = e.target.closest('[data-colour-any]');
  if (ca) { colourMenu(ca, settings.tool); return; }
  const ra = e.target.closest('[data-recolour-any]');
  if (ra) { colourMenu(ra, 'sel'); return; }
  const ts = e.target.closest('[data-txsize]');
  if (ts) { settings.txSize = +ts.dataset.txsize; saveSettings(); renderOptions(); restyleEditing(); return; }
  const fb = e.target.closest('[data-font]');
  if (fb) { fontMenu(fb); return; }
  const z = e.target.closest('[data-size]');
  if (z) { settings[settings.tool === 'hl' ? 'hlSize' : 'penSize'] = +z.dataset.size; saveSettings(); renderOptions(); return; }
  const er = e.target.closest('[data-eraser]');
  if (er) { settings.eraser = er.dataset.eraser; saveSettings(); renderOptions(); return; }
  const rc = e.target.closest('[data-recolour]');
  if (rc) { recolourSelection(PEN_COLOURS[+rc.dataset.recolour][1]); return; }
  if (e.target.closest('[data-delsel]')) { deleteSelection(); return; }
  if (e.target.closest('[data-clear]')) {
    if (!S.strokes.length) return;
    const ok = await dialog({ title: 'Clear this page?', body: '<p>All ink on this page will be removed. You can undo this.</p>', confirm: 'Clear page', danger: true });
    if (ok) { S.selection = null; commit([]); drawLive(); }
  }
});

/* ---------- pointer input ----------
   Pen (Apple Pencil, S Pen, Windows pens) draws. Mouse draws too unless turned off.
   Fingers scroll and pinch-zoom, and are ignored while the pen is in use (palm rejection). */

let act = null;
let smoothPr = 0.5;
const touches = new Map();
let pinch = null;
let lastPen = 0;

function toPage(e) {
  const r = cLive.getBoundingClientRect();
  return [(e.clientX - r.left) / S.scale, (e.clientY - r.top) / S.scale];
}

scroller.addEventListener('pointerdown', e => {
  if (e.target.closest && e.target.closest('#text-edit')) return; // the typing box handles its own taps
  if (e.pointerType === 'touch') {
    if (act || performance.now() - lastPen < 700) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now() });
    try { scroller.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (touches.size === 2) startPinch();
    return;
  }
  if (e.target !== cLive || !S.page || S.page.unreadable) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'mouse' && !settings.mouseDraws && settings.tool !== 'tx') return;
  if (act) return;
  e.preventDefault();
  if (editing) {
    // Tapping away from the typing box finishes typing. With the Text tool that's all the tap does.
    finishText();
    if (settings.tool === 'tx') return;
  }
  closeMenu();
  touches.clear();
  pinch = null;
  try { cLive.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  if (e.pointerType === 'pen') lastPen = performance.now();

  // Eraser end of a pen, or the side button of an S Pen / Surface pen, erases.
  const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) || e.button === 2 || (e.buttons & 2));
  const tool = penEraser ? 'er' : settings.tool;
  const [x, y] = toPage(e);
  const pressure = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
  smoothPr = pressure;

  if (tool === 'tx') {
    act = { type: 'text', id: e.pointerId, sx: x, sy: y, dx: 0, dy: 0, moved: false, hit: ink.hitText(S.strokes, x, y) };
    return;
  }
  if (tool === 'pen' || tool === 'hl') {
    act = { type: 'draw', id: e.pointerId, tool, colour: currentColour(tool), size: currentSize(tool), pr: e.pointerType === 'pen', pts: [x, y, pressure] };
    if (S.selection) { S.selection = null; renderOptions(); }
    requestLive();
  } else if (tool === 'er') {
    act = { type: 'erase', id: e.pointerId, before: S.strokes, r: settings.eraser === 'part' ? 9 : 6, x, y };
    eraseAt(x, y);
  } else if (tool === 'la') {
    if (S.selection && S.selection.size) {
      const b = ink.unionBox([...S.selection]);
      if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8) {
        act = { type: 'move', id: e.pointerId, sx: x, sy: y, dx: 0, dy: 0 };
        renderInk(S.selection);
        requestLive();
        return;
      }
      S.selection = null;
      renderOptions();
    }
    act = { type: 'lasso', id: e.pointerId, poly: [x, y] };
    requestLive();
  }
});

function eraseAt(x, y) {
  act.x = x; act.y = y;
  const next = settings.eraser === 'part' ? ink.erasePartial(S.strokes, x, y, act.r) : ink.eraseWhole(S.strokes, x, y, act.r);
  if (next !== S.strokes) { S.strokes = next; renderInk(); }
  requestLive();
}

scroller.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return touchMove(e);
  if (!act || e.pointerId !== act.id) return;
  if (e.pointerType === 'pen') lastPen = performance.now();
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of (events.length ? events : [e])) {
    const [x, y] = toPage(ev);
    if (act.type === 'draw') {
      const n = act.pts.length;
      if (Math.abs(act.pts[n - 3] - x) + Math.abs(act.pts[n - 2] - y) < 0.3) continue;
      // Pen pressure readings jitter; a light filter stops the line width from wobbling.
      const raw = ev.pointerType === 'pen' ? (ev.pressure || 0.5) : 0.5;
      smoothPr += (raw - smoothPr) * 0.35;
      act.pts.push(x, y, smoothPr);
    } else if (act.type === 'erase') eraseAt(x, y);
    else if (act.type === 'lasso') act.poly.push(x, y);
    else if (act.type === 'move') { act.dx = x - act.sx; act.dy = y - act.sy; }
    else if (act.type === 'text') {
      act.dx = x - act.sx; act.dy = y - act.sy;
      if (act.hit && !act.moved && Math.hypot(act.dx, act.dy) > 4) { act.moved = true; renderInk(new Set([act.hit])); }
    }
  }
  requestLive();
});

// Writing on the last couple of lines of the last page adds a fresh page after it,
// so there's always somewhere to carry on.
let addingPage = false;
async function maybeAddPage(stroke) {
  if (addingPage || !S.nb || !S.page || board()) return;
  // Only on the last page of the notebook, or of the section the page is in.
  const where = store.structure(S.nb).where, next = S.order[S.index + 1];
  if (next && where.get(next) === where.get(S.page.id)) return;
  const gap = ink.SPACING[spacing()] || ink.SPACING.narrow;
  let lowest = 0;
  for (let k = 1; k < stroke.p.length; k += 3) lowest = Math.max(lowest, stroke.p[k]);
  if (lowest < ink.BOTTOM - 2 * gap) return;
  addingPage = true;
  try {
    const r = await store.addPage(S.nb.id, S.page.id);
    S.nb = r.nb;
    S.order = store.pageOrder(S.nb);
    S.index = Math.max(0, S.order.indexOf(S.page.id));
    pageLabel();
    toast('New page added after this one. Tap › when you’re ready to carry on.');
  } catch (e) {
    console.error(e);
  } finally { addingPage = false; }
}

function endAction(e) {
  if (e.pointerType === 'touch') return touchEnd(e);
  if (!act || e.pointerId !== act.id) return;
  if (e.pointerType === 'pen') lastPen = performance.now();
  const a = act;
  act = null;
  if (a.type === 'draw') {
    if (a.pts.length >= 3) {
      const s = { t: a.tool === 'hl' ? 'hl' : 'pen', c: a.colour, w: a.size, p: a.pts };
      if (a.pr) s.pr = 1;
      commit([...S.strokes, s]);
      maybeAddPage(s);
    }
  } else if (a.type === 'erase') {
    if (S.strokes !== a.before) commit(S.strokes, a.before);
  } else if (a.type === 'lasso') {
    const sel = ink.lassoSelect(S.strokes, a.poly);
    S.selection = sel.length ? new Set(sel) : null;
    renderOptions();
  } else if (a.type === 'text') {
    if (a.moved) commit(S.strokes.map(s => (s === a.hit ? ink.translated(s, a.dx, a.dy) : s)));
    else if (e.type !== 'pointercancel') openTextEditor(a.hit, a.sx, a.sy);
  } else if (a.type === 'move') {
    if (Math.abs(a.dx) + Math.abs(a.dy) > 0.5) {
      const map = new Map();
      for (const s of S.selection) map.set(s, ink.translated(s, a.dx, a.dy));
      const next = S.strokes.map(s => map.get(s) || s);
      S.selection = new Set(map.values());
      commit(next);
    } else renderInk();
  }
  drawLive();
}
scroller.addEventListener('pointerup', endAction);
scroller.addEventListener('pointercancel', endAction);

// Finger scrolling and pinch-zoom (the page itself blocks the browser's own gestures).
const t0of = t => t.t0 || 0;
function startPinch() {
  const [a, b] = [...touches.values()];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const r = pageEl.getBoundingClientRect();
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: S.zoom, cx: (mid.x - r.left) / S.scale, cy: (mid.y - r.top) / S.scale };
}
function touchMove(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  const px = t.x, py = t.y;
  t.x = e.clientX; t.y = e.clientY;
  if (touches.size === 1 && !pinch) {
    scroller.scrollLeft -= t.x - px;
    scroller.scrollTop -= t.y - py;
  } else if (touches.size === 2 && pinch) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    S.zoom = Math.max(0.5, Math.min(4, pinch.zoom * d / pinch.d));
    S.scale = fitScale() * S.zoom;
    cssSize();
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const r = pageEl.getBoundingClientRect();
    scroller.scrollLeft += r.left + pinch.cx * S.scale - mid.x;
    scroller.scrollTop += r.top + pinch.cy * S.scale - mid.y;
  }
}
function touchEnd(e) {
  if (!touches.has(e.pointerId)) return;
  const t = touches.get(e.pointerId);
  touches.delete(e.pointerId);
  // With the Text tool, a finger tap places or edits text too.
  if (settings.tool === 'tx' && !pinch && !touches.size && e.type === 'pointerup' && S.page && !S.page.unreadable &&
      Math.hypot(t.x - t.sx, t.y - t.sy) < 10 && performance.now() - t0of(t) < 400) {
    if (editing) finishText();
    else { const [x, y] = toPage(e); openTextEditor(ink.hitText(S.strokes, x, y), x, y); }
    return;
  }
  if (pinch && touches.size < 2) {
    pinch = null;
    touches.clear();
    const sl = scroller.scrollLeft, st = scroller.scrollTop;
    layout(); // redraw sharp at the new zoom
    scroller.scrollLeft = sl;
    scroller.scrollTop = st;
  }
}
scroller.addEventListener('click', () => { if (editing && document.activeElement !== editing.ta) editing.ta.focus({ preventScroll: true }); });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => { if (e.target.closest('#scroller')) e.preventDefault(); });
// Stops the Apple Pencil from scrolling the page or starting text selection in Safari.
cLive.addEventListener('touchstart', e => { if ([...e.touches].some(t => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });
cLive.addEventListener('touchmove', e => { if ([...e.touches].some(t => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });

fonts.onFontsChange(() => {
  if (S.view === 'editor' && S.page) { renderInk(); drawLive(); if (editing) styleEditor(); }
  else if (S.view === 'pages') renderPages();
});

// Before an export, load the fonts its typed text uses (outlines too, for PDFs).
async function prepareFonts(strokeLists, outlines) {
  const fams = new Set();
  for (const list of strokeLists) for (const s of list) if (s.t === 'text') fams.add(s.f || fonts.DEFAULT_FONT);
  for (const f of fams) {
    try { await (outlines ? fonts.outlineFont(f) : fonts.loadFont(f)); } catch { /* falls back to Helvetica */ }
  }
}

/* ---------- more menu ---------- */

$('#ed-more').addEventListener('click', e => {
  const sp = spacing();
  openMenu(e.currentTarget,
    (board()
      ? notePanel(noteOf())
      : '<div class="label">Line spacing for this notebook</div>' +
        radioItem('Narrow · 7 mm', sp === 'narrow', 'data-a="sp" data-v="narrow"') +
        radioItem('Wide · 8.7 mm', sp === 'wide', 'data-a="sp" data-v="wide"')) +
    '<div class="sep"></div>' +
    toggleItem('Draw with mouse', settings.mouseDraws, 'data-a="mouse"') +
    item('fit', 'Fit page to width', '', 'data-a="fit"') +
    '<div class="sep"></div>' +
    item('trash', board() ? 'Delete this post-it' : 'Delete this page', '', 'data-a="delpage"', 'danger'),
    m => {
      if (board()) colour.wirePanel(m, noteOf(), (hex, final) => {
        if (!S.page) return;
        S.page.note = hex;
        renderPaper();
        renderInk();
        if (final) { settings.noteColour = hex; saveSettings(); scheduleSave(); }
      }, ink.NOTE_COLOURS);
      m.onclick = async ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        const what = a.dataset.a;
        if (what === 'sp') {
          S.nb = await store.setLineSpacing(S.nb.id, a.dataset.v);
          m.querySelectorAll('[data-a="sp"]').forEach(b => b.setAttribute('aria-checked', String(b === a)));
          renderPaper();
          scheduleSave(); // the page file stores its lines too
        } else if (what === 'mouse') {
          settings.mouseDraws = !settings.mouseDraws;
          saveSettings();
          a.setAttribute('aria-checked', String(settings.mouseDraws));
        } else if (what === 'fit') {
          closeMenu();
          S.zoom = 1;
          layout();
          scroller.scrollTo(0, 0);
        } else if (what === 'delpage') {
          closeMenu();
          const ok = board()
            ? await dialog({ title: 'Delete this post-it?', body: '<p>Its file moves to your Google Drive bin.</p>', confirm: 'Delete', danger: true })
            : await dialog({ title: 'Delete this page?', body: '<p>The page file moves to your Google Drive bin.</p>', confirm: 'Delete page', danger: true });
          if (!ok) return;
          clearTimeout(saveTimer);
          saveTimer = null;
          const id = S.page.id;
          S.page = null;
          S.nb = await store.deletePage(S.nb.id, id);
          S.order = store.pageOrder(S.nb);
          if (board()) return showPages();
          if (!S.order.length) {
            const r = await store.addPage(S.nb.id);
            S.nb = r.nb;
            S.order = store.pageOrder(S.nb);
          }
          goToPage(Math.min(S.index, S.order.length - 1));
        }
      };
    });
});

/* ---------- export & share ---------- */

function fileBase() {
  const nb = (S.nb && S.nb.name) || 'Notes';
  const pg = S.page && S.page.name ? S.page.name.replace(/\.svg$/i, '') : `Page ${S.index + 1}`;
  return `${nb} - ${pg}`.replace(/[\\/:*?"<>|]/g, '-');
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const isTouchDevice = () => navigator.maxTouchPoints > 0 && !/Windows/.test(navigator.userAgent);

async function shareFile(file) {
  try {
    await navigator.share({ files: [file], title: file.name });
    return true;
  } catch (e) {
    if (e.name === 'AbortError') return true;
    if (e.name === 'NotAllowedError') {
      // Preparing the file took too long for the browser; a second tap shares it.
      const ok = await dialog({ title: 'Ready to share', body: `<p>${esc(file.name)}</p>`, confirm: 'Share' });
      if (ok) {
        try { await navigator.share({ files: [file], title: file.name }); return true; } catch (e2) { if (e2.name === 'AbortError') return true; }
      }
      return true;
    }
    return false;
  }
}

async function deliverPDF(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (isTouchDevice() && navigator.canShare && navigator.canShare({ files: [file] })) {
    if (await shareFile(file)) return;
  }
  download(blob, name);
}

async function exportPagePDF() {
  await flushSave();
  await prepareFonts([S.strokes], true);
  const blob = ink.buildPDF([{ strokes: S.strokes, spacing: spacing(), note: noteOf() }], settings.lines);
  await deliverPDF(blob, fileBase() + '.pdf');
}

async function exportNotebookPDF() {
  await flushSave();
  toast('Preparing PDF…', 20000);
  const pages = [];
  try {
    for (const id of S.order) {
      const rec = id === S.page.id ? { strokes: S.strokes, note: S.page.note } : await store.loadPage(S.nb, id);
      if (rec.missing) throw new Error('Some pages aren’t on this device yet. Connect to the internet and try again.');
      pages.push({ strokes: rec.strokes || [], spacing: spacing(), note: board() ? rec.note || ink.NOTE_COLOURS[0][1] : null });
    }
  } catch (e) { toast(errorText(e)); return; }
  await prepareFonts(pages.map(p => p.strokes), true);
  $('#toast').hidden = true;
  const name = `${board() ? 'Post-its' : S.nb.name}`.replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
  await deliverPDF(ink.buildPDF(pages, settings.lines), name);
}

async function shareImage() {
  await flushSave();
  await prepareFonts([S.strokes], false);
  const blob = await ink.renderPNG(S.strokes, spacing(), settings.lines, 2, noteOf());
  const name = fileBase() + '.png';
  const file = new File([blob], name, { type: 'image/png' });
  if (isTouchDevice() && navigator.canShare && navigator.canShare({ files: [file] })) {
    if (await shareFile(file)) return;
  }
  // Windows and other desktops: copy to the clipboard so it can be pasted into Keep.
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast('Image copied. Paste it into Google Keep or anywhere else.');
    return;
  } catch { /* fall through */ }
  download(blob, name);
  toast('Image saved to your downloads.');
}

$('#share').addEventListener('click', e => {
  openMenu(e.currentTarget,
    (board()
      ? item('image', 'Share as image', isTouchDevice() ? 'PNG of this post-it, via the share sheet' : 'PNG of this post-it, copied to the clipboard', 'data-a="img"') +
        item('file', 'Export post-it as PDF', '', 'data-a="pdf"') +
        item('book', 'Export all post-its as PDF', `${S.order.length} post-it${S.order.length === 1 ? '' : 's'}`, 'data-a="pdfall"')
      : item('file', 'Export page as PDF', `${(S.page && S.page.name || '').replace(/\.svg$/i, '')} · A4`, 'data-a="pdf"') +
        item('book', 'Export notebook as PDF', `All ${S.order.length} page${S.order.length === 1 ? '' : 's'} of ${S.nb.name}`, 'data-a="pdfall"') +
        item('image', 'Share as image', isTouchDevice() ? 'PNG of this page, via the share sheet' : 'PNG of this page, copied to the clipboard', 'data-a="img"') +
        '<div class="sep"></div>' +
        toggleItem('Include ruled lines', settings.lines, 'data-a="lines"')),
    m => {
      m.onclick = ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        const what = a.dataset.a;
        if (what === 'lines') {
          settings.lines = !settings.lines;
          saveSettings();
          a.setAttribute('aria-checked', String(settings.lines));
          return;
        }
        closeMenu();
        const run = what === 'pdf' ? exportPagePDF : what === 'pdfall' ? exportNotebookPDF : shareImage;
        run().catch(err => toast(errorText(err)));
      };
    });
});

/* ---------- connect screen ---------- */

function showConnect() { show('connect'); }
$('#connect').addEventListener('click', e => {
  if (e.target.closest('[data-connect]')) location.href = '/auth/google/start';
});

/* ---------- start ---------- */

function handleFatal(e) {
  if (e instanceof store.NotConnectedError) return showConnect();
  if (e instanceof store.AuthError) { renderStatus('auth'); toast('Your sign-in has expired. Reload to sign in again.', 8000); return; }
  toast(errorText(e));
}

// The person signed in through Access: their own offline storage, and don't reopen another
// person's notebook.
function useAccount(user) {
  store.setAccount(user);
  if (user && settings.user !== user) {
    settings.user = user;
    settings.lastNb = null;
    settings.lastPage = 0;
    saveSettings();
  }
}

async function boot() {
  fillIcons();
  store.on('status', renderStatus);
  renderStatus('saved');
  renderOptions();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  const qs = new URLSearchParams(location.search);
  const connectedNow = qs.get('connected');
  if (connectedNow) history.replaceState(null, '', '/');

  let online = true;
  try {
    const st = await store.checkStatus();
    INFO = st;
    useAccount(st.user);
    try { localStorage.setItem('klad-info', JSON.stringify(st)); } catch { /* ignore */ }
    renderStatus('saved');
    if (!st.connected) return showConnect();
    if (connectedNow) toast('Google Drive connected.');
  } catch (e) {
    try { INFO = { ...INFO, ...JSON.parse(localStorage.getItem('klad-info') || '{}') }; } catch { /* ignore */ }
    useAccount(INFO.user); // offline: whoever used Klad here last
    if (e instanceof store.OfflineError) { online = false; renderStatus('offline'); }
    else if (e instanceof store.AuthError) { renderStatus('auth'); }
    else { toast(errorText(e)); }
  }

  if (settings.lastNb && settings.lastPage === -1) await openPages(settings.lastNb);
  else if (settings.lastNb) await openNotebook(settings.lastNb, settings.lastPage);
  else await showLibrary();
  if (online) store.syncNow();
}

boot();
