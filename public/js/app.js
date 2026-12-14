import * as ink from './ink.js';
import * as store from './store.js';
import * as fonts from './fonts.js';
import * as colour from './colour.js';
import { pageFileName } from './structure.js';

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
  join: sv('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="9" rx="1"/><path d="M6.5 15v2a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2"/><path d="M12 19v3"/>'),
  edit: sv('<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>'),
  fit: sv('<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>'),
  check: sv('<path d="M20 6 9 17l-5-5"/>'),
  import: sv('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  info: sv('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  palette: sv('<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c.93 0 1.5-.75 1.5-1.6 0-.42-.16-.8-.42-1.1-.27-.3-.43-.68-.43-1.1 0-.88.72-1.6 1.6-1.6H16a6 6 0 0 0 6-6C22 6 17.5 2 12 2Z"/>'),
  folder: sv('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'),
  copy: sv('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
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
const defaults = { tool: 'pen', penColour: 0, hlColour: 0, penSize: 1, hlSize: 1, txColour: 0, txSize: 0, font: fonts.DEFAULT_FONT, recentFonts: [], eraser: 'stroke', mouseDraws: true, twoFingerScroll: false, lines: true, lastNb: null, lastPage: 0 };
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

let selecting = null; // overview: ids of the notes picked to join, or null when not selecting

// Post-its: the board is a notebook whose pages are square notes in a colour.
const board = () => store.isBoard(S.nb);
const noteOf = () => (board() ? (S.page && S.page.note) || ink.NOTE_COLOURS[0][1] : null);
// Notes keep their own colour in dark mode; dark ink shows white on a dark note.
const dk = () => (noteOf() ? ink.noteDark(noteOf()) : S.dark);
// A notebook's notes are one or more A4 page files, shown one under the other (S.note: see
// store.noteInfo). Strokes are kept in note coordinates while editing: page p starts at p * PAGE_H.
// A stroke belongs to the page it starts on. A post-it is one square.
const layoutNow = () => (board() || !S.note ? null : { view: S.note.view, margin: S.note.margin, pages: S.note.pages.length });
const ownerOf = st => Math.max(0, Math.min(ink.MAX_PAGES - 1, Math.floor((st.t === 'text' ? st.y + 1 : st.p[1]) / ink.PAGE_H)));
// Pages the note needs: its files, and any page written on past them.
function notePages() {
  if (!S.note || board()) return 1;
  let n = Math.max(S.note.pages.length, ink.contentPages(S.strokes));
  for (const st of S.strokes) n = Math.max(n, ownerOf(st) + 1);
  return Math.min(n, ink.MAX_PAGES);
}
// Pages shown: an endless note has a blank page after its writing to carry on into.
function shownPages() {
  const l = layoutNow();
  if (!l) return 1;
  const n = notePages();
  return l.view === 'endless' ? Math.min(ink.MAX_PAGES, n + 1) : n;
}
const flatGeo = h => ({ view: 'endless', pages: 1, gap: 0, height: h, top: () => 0, pageAt: () => 0, toDisp: y => y, toNote: y => y });
S.geo = flatGeo(ink.PAGE_H);
function updateGeo() {
  const l = layoutNow();
  S.geo = l ? ink.geometry(l.view, shownPages()) : flatGeo(ink.size(noteOf())[1]);
}
const PW = () => ink.size(noteOf())[0], PH = () => S.geo.height;
const pagesText = n => `${n} page${n === 1 ? '' : 's'}`;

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
  if (e instanceof store.NotConnectedError) return `${storeName()} needs to be reconnected.`;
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
// Where this person's notes are kept, in words.
const PROVIDER_NAME = { google: 'Google Drive', onedrive: 'OneDrive' };
const storeName = (p = INFO.provider) => PROVIDER_NAME[p] || 'Google Drive';
const binName = () => (INFO.provider === 'onedrive' ? 'OneDrive recycle bin' : 'Google Drive bin');
const STATUS = {
  saved: ['ok', 'cloud', 'Saved'],
  pending: ['', 'sync', 'Saving…'],
  syncing: ['', 'sync', 'Saving…'],
  offline: ['warn', 'cloudoff', 'Offline · saved on this device'],
  auth: ['bad', 'alert', 'Sign in again'],
  disconnected: ['bad', 'alert', 'Reconnect'],
  error: ['bad', 'alert', 'Sync problem · retry']
};
function renderStatus(s) {
  let [kind, icon, label] = STATUS[s] || STATUS.saved;
  if (s === 'saved') label = `Saved to ${storeName()}`;
  if (s === 'disconnected') label = `Reconnect ${storeName()}`;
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
    else if (s === 'disconnected') location.href = `/auth/${INFO.provider || 'google'}/start`;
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
  $('#where').textContent = `Each notebook is a folder in ${storeName()} › ${INFO.rootName || 'Notes'}, with one file per page.`;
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
            body: `<p>The notebook folder moves to your ${binName()}, where you can restore it for ${INFO.provider === 'onedrive' ? 'a while (30 days for personal accounts)' : '30 days'}.</p>`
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
    item('import', 'Import notes', 'Samsung Notes (.sdocx) or Klad pages (.svg)', 'data-a="samsung"') +
    item('sync', 'Sync now', '', 'data-a="sync"') +
    item('link', `Reconnect ${storeName()}`, 'Use this if saving keeps failing', 'data-a="reconnect"') +
    storageItems() +
    '<div class="sep"></div>' + item('info', 'About Klad', '', 'data-a="about"'),
    m => {
      m.onclick = ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        closeMenu();
        if (a.dataset.a === 'sync') store.syncNow();
        else if (a.dataset.a === 'samsung') pickSamsungFiles();
        else if (a.dataset.a === 'about') showAbout();
        else if (a.dataset.a === 'copy') startCopy(a.dataset.to);
        else if (a.dataset.a === 'switch') switchStorage(a.dataset.to);
        else location.href = `/auth/${INFO.provider || 'google'}/start`;
      };
    });
});

/* ---------- Google Drive and OneDrive ---------- */

// Library ⋯ menu: copy everything to the other service, and switch to it.
function storageItems() {
  const ps = INFO.providers || {};
  const other = INFO.provider === 'onedrive' ? 'google' : 'onedrive';
  if (!ps[other] || !ps[other].available) return '';
  return '<div class="sep"></div>' +
    item('copy', `Copy everything to ${storeName(other)}`, `Your notes stay in ${storeName()} too`, `data-a="copy" data-to="${other}"`) +
    (ps[other].connected ? item('link', `Switch to ${storeName(other)}`, 'Use the notes kept there', `data-a="switch" data-to="${other}"`) : '');
}

async function startCopy(to) {
  const ps = INFO.providers || {};
  if (!ps[to] || !ps[to].connected) {
    const ok = await dialog({
      title: `Copy to ${storeName(to)}`,
      body: `<p>First, connect your ${esc(storeName(to))}. You’ll come back here to start copying.</p>`,
      confirm: `Connect ${storeName(to)}`
    });
    if (ok) location.href = `/auth/${to}/start`;
    return;
  }
  const ok = await dialog({
    title: `Copy everything to ${storeName(to)}?`,
    body: `<p>Every notebook, section, note and post-it is copied from ${esc(storeName())} to ${esc(storeName(to))}. Nothing is removed from ${esc(storeName())}.</p>
      <p>If it stops part-way, run it again and it carries on where it stopped.</p>`,
    confirm: 'Copy'
  });
  if (!ok) return;
  show('loading');
  const msg = t => { $('#loading p').textContent = t; };
  let n;
  try { n = await store.copyAll(to, msg); } catch (e) { toast(errorText(e), 8000); return showLibrary(); }
  await showLibrary();
  const sw = await dialog({
    title: `Copied to ${storeName(to)}`,
    body: `<p>${n} notebook${n === 1 ? '' : 's'} copied. Switch Klad to ${esc(storeName(to))} now? Notes you write after switching are saved there, and ${esc(storeName())} keeps the copy you have now.</p>`,
    confirm: `Switch to ${storeName(to)}`, cancel: 'Not now'
  });
  if (sw) switchStorage(to);
}

async function switchStorage(to) {
  try {
    await flushSave();
    await store.syncNow();
    if (await store.hasUnsynced()) { toast('Some notes haven’t been saved online yet. Try again when you’re connected.'); return; }
    await store.useStorage(to);
  } catch (e) { toast(errorText(e)); return; }
  settings.lastNb = null;
  settings.lastPage = 0;
  saveSettings();
  location.replace('/');
}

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
        <dt>Notes saved to</dt><dd>${esc(storeName())} › ${esc(INFO.rootName || 'Notes')}</dd>
        <dt>Source code</dt><dd>${src}</dd>
        <dt>Licence</dt><dd>GNU General Public License v3</dd>
      </dl></div>`
  });
}

/* ---------- importing: Samsung Notes (.sdocx) and Klad pages (.svg) ---------- */

// target: { nbId } to import straight into that notebook (from its Add menu). Otherwise Klad asks
// where the notes should go once it has read the files.
function pickSamsungFiles(target = null) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  // No file-type filter: phones don't know the .sdocx type and would grey the files out.
  input.addEventListener('change', () => { if (input.files.length) importFiles([...input.files], target); });
  input.click();
}

const pageSVG = (page, margin = false) => ink.toSVG(page, 'narrow', null, { view: 'pages', margin, pages: 1, fixed: true });

// A Klad page file (from Klad's own folder, a template, or an older Klad's tall note): its strokes,
// split into A4 pages by where each one starts.
async function readKladSVG(file) {
  const r = ink.fromSVG(await file.text());
  if (r.unreadable || !/<metadata id="(?:klad|ink-notes)-data">/.test(await file.slice(0, 4e6).text()))
    throw new Error(`“${file.name}” isn’t a Klad page. Only SVG files saved by Klad can be imported.`);
  const pages = [];
  for (const st of r.strokes) {
    const y = st.t === 'text' ? st.y + 1 : st.p[1];
    const p = Math.max(0, Math.min(ink.MAX_PAGES - 1, Math.floor(y / ink.PAGE_H)));
    (pages[p] ||= []).push(p ? ink.translated(st, 0, -p * ink.PAGE_H) : st);
  }
  const n = Math.max(1, pages.length, r.layout && r.layout.view === 'pages' ? r.layout.pages : 1);
  return {
    name: file.name.replace(/\.svg$/i, '').replace(/ · \d+$/, ''),
    pages: Array.from({ length: n }, (_, i) => pages[i] || []),
    layout: r.note ? { view: 'pages', margin: false } : { view: r.layout.view, margin: r.layout.margin },
    report: { text: 0, images: 0, other: 0 }
  };
}

async function importFiles(files, target = null) {
  const back = () => (target ? openPages(target.nbId) : showLibrary());
  show('loading');
  const msg = t => { $('#loading p').textContent = t; };
  const failed = [];
  const totals = { text: 0, images: 0, other: 0 };
  let samsung = null;
  // What a file is comes from its first bytes, not its name: tablets and cloud pickers often hand
  // over files without the .svg ending or a type (a Samsung Notes file is a zip, starting "PK").
  const kinds = new Map();
  for (const f of files) {
    const head = await f.slice(0, 1024).text().catch(() => '');
    kinds.set(f, /^PK/.test(head) ? 'sdocx' : /<svg[\s>]/i.test(head) || /^\s*<\?xml/i.test(head) || /\.svg$/i.test(f.name) ? 'svg' : 'other');
  }
  const isSVG = f => kinds.get(f) === 'svg';
  if (files.some(f => kinds.get(f) === 'sdocx')) {
    try {
      msg('Getting the Samsung Notes reader ready… (first time only)');
      samsung = await import('./samsung.js');
    } catch (e) { toast(errorText(e)); return back(); }
  }

  // Read them all first, so the question about where they go can list them.
  const notes = [];
  for (let f = 0; f < files.length; f++) {
    const file = files[f];
    try {
      msg(`Reading “${file.name}”${files.length > 1 ? ` (${f + 1} of ${files.length})` : ''}…`);
      if (kinds.get(file) === 'other') throw new Error(`“${file.name}” isn’t a Klad page (.svg) or a Samsung Notes file (.sdocx).`);
      const conv = isSVG(file) ? await readKladSVG(file) : await samsung.convert(file);
      for (const k of Object.keys(totals)) totals[k] += conv.report[k];
      notes.push(conv);
    } catch (e) {
      console.error(e);
      failed.push(`${file.name}: ${errorText(e)}`);
    }
  }

  let dest = target ? { mode: 'existing', nbId: target.nbId, nbName: target.nbName, section: target.section || null } : null;
  if (!dest && notes.length) {
    await showLibrary();
    dest = await askImportPlace(notes);
    if (!dest) return;
  }

  const done = [];
  let openAfter = null;
  if (notes.length) {
    show('loading');
    try {
      let nbId = dest.nbId, nbName = dest.nbName;
      if (dest.newSection) {
        msg(`Making the section “${dest.newSection}”…`);
        const r = await store.createSection(nbId, dest.newSection);
        dest.section = r.id;
        nbName = `${nbName} › ${dest.newSection}`;
      }
      if (dest.mode === 'new') {
        const nb = await store.createNotebook(dest.name, 'narrow', SPINES[Math.floor(Math.random() * SPINES.length)]);
        nbId = nb.id; nbName = nb.name;
      }
      for (let k = 0; k < notes.length; k++) {
        const conv = notes[k];
        const label = notes.length > 1 ? ` (${k + 1} of ${notes.length})` : '';
        msg(`Saving “${conv.name}”${label}…`);
        try {
          let into = nbId, where = nbName;
          if (dest.mode === 'each') {
            const nb = await store.createNotebook(conv.name, 'narrow', SPINES[(k + 1) % SPINES.length]);
            into = nb.id; where = nb.name;
          }
          const lay = conv.layout || { view: 'endless', margin: false };
          const t = await store.importNote(into, { title: conv.name, svgs: conv.pages.map(pg => pageSVG(pg, lay.margin)), section: dest.mode === 'existing' ? dest.section : null, view: lay.view, margin: lay.margin });
          done.push({ title: t, pages: conv.pages.length, where });
        } catch (e) {
          console.error(e);
          failed.push(`${conv.name}: ${errorText(e)}`);
        }
      }
      if (dest.mode !== 'each' && done.length) openAfter = nbId;
      store.syncNow();
    } catch (e) { failed.push(errorText(e)); }
  }

  if (openAfter) await openPages(openAfter); else await back();
  const left = [];
  if (totals.text) left.push(`${totals.text} typed text box${totals.text === 1 ? '' : 'es'}`);
  if (totals.images) left.push(`${totals.images} image${totals.images === 1 ? '' : 's'}`);
  if (totals.other) left.push(`${totals.other} other item${totals.other === 1 ? '' : 's'}`);
  const into = dest && dest.mode !== 'each' && done.length ? ` into ${done[0].where}` : '';
  await dialog({
    title: failed.length && !done.length ? 'Import didn’t work' : `Imported${into}`,
    cancel: '', confirm: 'OK',
    body: (done.length ? `<ul>${done.map(d => `<li>${esc(d.title)} (${pagesText(d.pages)})${dest.mode === 'each' ? ' · new notebook' : ''}</li>`).join('')}</ul>` : '') +
      (left.length ? `<p>Only handwriting and shapes come across from Samsung Notes, so these were left out: ${esc(left.join(', '))}.</p>` : '') +
      (failed.length ? `<p>Couldn’t import:</p><ul>${failed.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '')
  });
}

// Where imported notes go: a new notebook (the default), one you have (and a section in it), or a
// new notebook for each. Returns { mode, name | nbId, nbName, section } or undefined.
const NEW_SEC = '+new';
// "Samsung Notes" for Samsung files, the note's own name for one Klad page, else "Imported notes".
const importDefaultName = notes => (notes.every(n => !n.layout) ? 'Samsung Notes' : notes.length === 1 ? notes[0].name : 'Imported notes');
async function askImportPlace(notes) {
  let books = [];
  try { books = (await store.listNotebooks()).list.filter(n => n.kind !== 'postits'); } catch { /* offline: new notebook only */ }
  const n = notes.length;
  const opt = (v, label, sub, on = false, off = false) => `<label class="imp-opt${off ? ' off' : ''}"><input type="radio" name="mode" value="${v}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>
    <span><b>${label}</b><small>${sub}</small></span></label>`;
  return dialog({
    title: `Import ${n} note${n === 1 ? '' : 's'}`,
    confirm: 'Import',
    body: `<ul class="imp-files">${notes.map(c => `<li><b>${esc(c.name)}</b> · ${pagesText(c.pages.length)}</li>`).join('')}</ul>
      <div class="label">Put ${n === 1 ? 'it' : 'them'} in</div>
      <div class="imp-opts">
        ${opt('new', 'A new notebook', n === 1 ? 'As a note in a notebook of its own' : `All ${n} go in one notebook, each as a note`, true)}
        ${opt('existing', 'A notebook I already have', books.length ? `Add ${n === 1 ? 'it as a note' : 'them as notes'} to a notebook, or one of its sections` : 'You don’t have any notebooks yet', false, !books.length)}
        ${n > 1 ? opt('each', 'A new notebook for each', `${n} notebooks, one note in each`) : ''}
      </div>
      <label data-for="new">Notebook name<input type="text" name="name" maxlength="120" value="${esc(importDefaultName(notes))}"></label>
      <div class="imp-pick" data-for="existing" hidden>
        <label>Notebook<select name="nb">${books.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select></label>
        <label>Section<select name="sec"><option value="">Not in a section</option></select></label>
      </div>
      <label data-for="newsec" hidden>New section name<input type="text" name="secname" maxlength="120" value="${esc(importDefaultName(notes))}"></label>
      <p class="hint" data-explain></p>`,
    setup: f => {
      const explain = {
        new: 'Each one becomes a note with the same title, one file per page.',
        existing: `${n === 1 ? 'It goes at the end as an endless note' : 'They go at the end, each as an endless note'} with the same title. A title the notebook already has gets a number, like “Lecture notes 2”.`,
        each: 'Each notebook is named after the note in it.'
      };
      const sync = () => {
        const m = f.mode.value;
        f.querySelectorAll('[data-for]').forEach(el => { el.hidden = el.dataset.for === 'newsec' ? !(m === 'existing' && f.sec.value === NEW_SEC) : el.dataset.for !== m; });
        f.querySelector('[data-explain]').textContent = explain[m];
      };
      const loadSections = async () => {
        const sel = f.sec;
        sel.innerHTML = '<option value="">Not in a section</option>';
        if (!f.nb.value) return;
        try {
          for (const s of await store.notebookSections(f.nb.value)) sel.add(new Option(s.name, s.id));
          sel.add(new Option('New section…', NEW_SEC));
        } catch { /* offline: top level only (sections are folders, made online) */ }
        sync();
      };
      f.addEventListener('change', e => {
        if (e.target.name === 'mode') sync();
        if (e.target.name === 'nb') loadSections();
        if (e.target.name === 'sec') { sync(); if (f.sec.value === NEW_SEC) f.secname.select(); }
      });
      sync();
      if (books.length) loadSections();
    },
    read: f => {
      const m = f.mode.value;
      if (m === 'new') return { mode: 'new', name: f.name.value.trim() || importDefaultName(notes) };
      if (m === 'existing') {
        const fresh = f.sec.value === NEW_SEC;
        return { mode: 'existing', nbId: f.nb.value, nbName: f.nb.selectedOptions[0].textContent, section: fresh ? null : f.sec.value || null, newSection: fresh ? f.secname.value.trim() || importDefaultName(notes) : null };
      }
      return { mode: 'each' };
    }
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
  stopSelect();
  settings.lastPage = -1; // reopen the app on the overview
  saveSettings();
  thumbCache.clear();
  renderPages();
}

function pageTitle(id, i) {
  if (board()) {
    const f = S.nb.files.find(x => x.id === id);
    return f ? f.name.replace(/\.svg$/i, '') : `Note ${i + 1}`;
  }
  return store.noteInfo(S.nb, id).title;
}
// Title (pages), straight from the notebook's manifest.
function cardLabelHTML(id) {
  const n = store.noteInfo(S.nb, id);
  return `<span class="pg-title">${esc(n.title)}</span><span class="pg-count"> (${n.pages.length})</span>`;
}
function sectionName(id) {
  const s = (S.nb.sections || []).find(x => x.id === id);
  return s ? s.name : 'Section';
}
const collapsed = () => (settings.collapsed ||= {});

let gridToken = 0;
function renderPages() {
  if (!S.nb || drag) return;
  if (press) { refreshGridSoon(); return; } // a finger is holding a card (about to drag): redraw after
  const token = ++gridToken;
  $('#pages').classList.toggle('board', board());
  $('#pages-kind').textContent = board() ? 'Board' : 'Notebook';
  $('#pages-name').textContent = board() ? 'Post-its' : S.nb.name;
  $('#pages-select').hidden = board();
  const st = store.structure(S.nb);
  S.order = st.pages;
  const card = id => {
    const i = S.order.indexOf(id), name = pageTitle(id, i);
    const info = board() ? null : store.noteInfo(S.nb, id);
    const cls = info ? `${info.view === 'endless' ? ' endless' : ''}${info.pages.length > 1 ? ' multi' : ''}${info.pages.length > 2 ? ' stack3' : ''}` : '';
    return `<div class="pg${cls}${selecting && selecting.has(id) ? ' picked' : ''}" data-id="${esc(id)}">
      <button type="button" class="pg-open" data-page="${i}" aria-label="Open ${esc(name)}"><canvas class="pg-thumb"></canvas><span class="pg-tag">Endless</span><span class="pg-check" aria-hidden="true"></span></button>
      <span class="pg-name">${info ? cardLabelHTML(id) : esc(name)}</span>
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
        <span class="sec-count">${pages.length} note${pages.length === 1 ? '' : 's'}</span>
        <button type="button" class="icon-btn" data-secmore aria-label="Options for section ${esc(name)}" aria-haspopup="menu" data-icon="more"></button>
      </div>
      <div class="pg-grid sec-list" data-list="${esc(id)}" data-empty="Drag notes here, or use ⋯ › Add note">${pages.map(card).join('')}</div>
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
    const info = board() ? null : store.noteInfo(S.nb, id);
    try { rec = await store.loadPage(S.nb, info ? info.pages[0] : id); } catch { return; }
    if (token !== gridToken || !card.isConnected) return;
    t = { strokes: rec.strokes || [], note: board() ? rec.note || ink.NOTE_COLOURS[0][1] : null, margin: info ? info.margin : true };
    thumbCache.set(id, t); // cleared whenever the overview is opened or a sync changes pages
  }
  const c = card.querySelector('canvas');
  const [pw, ph] = ink.size(t.note); // a note's first page
  const w = c.clientWidth || 160, dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(w * dpr * ph / pw);
  const ctx = c.getContext('2d');
  const k = c.width / pw;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const dark = t.note ? ink.noteDark(t.note) : S.dark;
  ink.drawPaper(ctx, spacing(), { dark, lines: true, note: t.note, margin: t.margin });
  ink.drawStrokes(ctx, t.strokes.filter(s => ink.strokeBox(s).y < ph), { dark });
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
  } catch (e) { toast(e instanceof store.OfflineError ? `Sections are folders in ${storeName()}, so making one needs a connection.` : errorText(e)); }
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
      if (!(await dialog({ title: 'Delete this post-it?', body: `<p>Its file moves to your ${binName()}.</p>`, confirm: 'Delete', danger: true }))) return;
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
  const html = item('edit', 'Rename', '', 'data-a="rename"') +
    item('join', 'Join with other notes…', '', 'data-a="join"') +
    targets.map(([sid, label], n) => item('folder', `Move to ${label}`, '', `data-a="move" data-n="${n}"`)).join('') +
    item('trash', 'Delete note', '', 'data-a="del"', 'danger');
  openMenu(more, html, m => {
    m.onclick = async ev => {
      const a = ev.target.closest('[data-a]');
      if (!a) return;
      closeMenu();
      if (a.dataset.a === 'rename') return renameNote(id, i);
      if (a.dataset.a === 'join') { startSelect(); return togglePick(document.querySelector(`.pg[data-id="${CSS.escape(id)}"]`)); }
      if (a.dataset.a === 'move') {
        const [sid] = targets[+a.dataset.n];
        S.nb = await store.movePageTo(S.nb.id, id, sid);
        if (sid) { delete collapsed()[sid]; saveSettings(); }
        return renderPages();
      }
      const ok = await dialog({ title: `Delete “${name}”?`, body: `<p>The note’s page files move to your ${binName()}.</p>`, confirm: 'Delete note', danger: true });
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
            body: `<p>The section’s folder moves to your ${binName()}.</p>
              <label class="radio"><input type="radio" name="keep" value="1" checked> Keep its ${count} page${count === 1 ? '' : 's'} in the notebook</label>
              <label class="radio"><input type="radio" name="keep" value="0"> Delete the pages too</label>`,
            read: f => f.keep.value === '1'
          });
          if (keep === null) return;
        } else if (!(await dialog({ title: `Delete “${name}”?`, body: `<p>The empty section’s folder moves to your ${binName()}.</p>`, confirm: 'Delete section', danger: true }))) return;
        S.nb = await store.deleteSection(S.nb.id, sid, keep);
        delete collapsed()[sid];
        saveSettings();
        S.order = store.pageOrder(S.nb);
        await ensureAPage();
        renderPages();
      } catch (e) { toast(e instanceof store.OfflineError ? `Sections are folders in ${storeName()}, so this needs a connection.` : errorText(e)); }
    };
  });
}

$('#pg-grid').addEventListener('click', e => {
  if (dragJustEnded) { e.preventDefault(); e.stopPropagation(); return; }
  const open = e.target.closest('[data-page]');
  if (open && selecting) return togglePick(open.closest('.pg'));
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
  openMenu(e.currentTarget, item('addpage', 'New note', '', 'data-a="page"') + item('folder', 'New section', 'A folder in this notebook', 'data-a="section"') +
    '<div class="sep"></div>' + item('import', 'Import notes', 'Samsung Notes (.sdocx) or Klad pages (.svg), into this notebook', 'data-a="samsung"'), m => {
    m.onclick = ev => {
      const a = ev.target.closest('[data-a]');
      if (!a) return;
      closeMenu();
      if (a.dataset.a === 'samsung') pickSamsungFiles({ nbId: S.nb.id, nbName: S.nb.name });
      else if (a.dataset.a === 'section') addSection(); else addPageIn(null);
    };
  });
});
$('#pages-back').addEventListener('click', () => { stopSelect(); showLibrary(); });

async function renameNote(id, i) {
  const v = await askName('Rename note', pageTitle(id, i), 'Rename');
  if (!v) return;
  S.nb = (await store.setNote(S.nb.id, id, { title: v })).nb;
  S.order = store.pageOrder(S.nb);
  thumbCache.clear();
  renderPages();
}

/* ---------- selecting & joining notes ---------- */

function startSelect() {
  if (board()) return;
  selecting = new Set();
  $('#pages').classList.add('selecting');
  $('#select-bar').hidden = false;
  updateSelectBar();
}
function stopSelect() {
  selecting = null;
  $('#pages').classList.remove('selecting');
  $('#select-bar').hidden = true;
  document.querySelectorAll('.pg.picked').forEach(c => c.classList.remove('picked'));
}
function togglePick(card) {
  if (!card || !selecting) return;
  const id = card.dataset.id;
  if (selecting.has(id)) selecting.delete(id); else selecting.add(id);
  card.classList.toggle('picked', selecting.has(id));
  updateSelectBar();
}
function updateSelectBar() {
  const n = selecting ? selecting.size : 0;
  $('#select-count').textContent = n ? `${n} note${n === 1 ? '' : 's'} selected` : 'Tap notes to select them';
  $('#select-join').disabled = n < 2;
  $('#select-join').textContent = n >= 2 ? `Join ${n}` : 'Join';
}
$('#pages-select').addEventListener('click', () => (selecting ? stopSelect() : startSelect()));
$('#select-cancel').addEventListener('click', stopSelect);
$('#select-join').addEventListener('click', () => joinDialog([...selecting]));

async function joinDialog(picked) {
  // Notebook order by default; the list can be reordered.
  let order = S.order.filter(id => picked.includes(id));
  const info = id => ({ pages: store.noteInfo(S.nb, id).pages.length });
  const rowsHTML = () => order.map((id, k) => `<li data-id="${esc(id)}"><span class="jn-num">${k + 1}</span>
      <span class="jn-name">${esc(pageTitle(id, S.order.indexOf(id)))}${info(id).pages ? ` <span class="muted">(${info(id).pages})</span>` : ''}</span>
      <button type="button" class="icon-btn" data-up aria-label="Move up" ${k ? '' : 'disabled'}>↑</button>
      <button type="button" class="icon-btn" data-down aria-label="Move down" ${k < order.length - 1 ? '' : 'disabled'}>↓</button></li>`).join('');
  const total = () => order.reduce((n, id) => n + (info(id).pages || 1), 0);
  const res = await dialog({
    title: `Join ${order.length} notes`,
    confirm: 'Join',
    body: `<label>Title<input type="text" name="title" maxlength="120" value="${esc(pageTitle(order[0], 0))}" required></label>
      <div class="label">Order</div><ol class="join-list">${rowsHTML()}</ol>
      <div class="label">View</div>
      <label class="radio-row"><input type="radio" name="view" value="endless" checked> Endless</label>
      <label class="radio-row"><input type="radio" name="view" value="pages"> A4 pages</label>
      <p class="hint" data-total>Each note starts on a new page: ${pagesText(total())} in all. The pages stay as they are; you can undo straight after.</p>`,
    setup: f => {
      const list = f.querySelector('.join-list');
      list.addEventListener('click', ev => {
        const b = ev.target.closest('[data-up], [data-down]');
        if (!b) return;
        ev.preventDefault();
        const k = order.indexOf(b.closest('li').dataset.id), to = k + (b.hasAttribute('data-up') ? -1 : 1);
        [order[k], order[to]] = [order[to], order[k]];
        list.innerHTML = rowsHTML();
      });
    },
    read: f => ({ title: f.title.value.trim(), view: f.view.value })
  });
  if (!res) return;
  stopSelect();
  toast('Joining…', 20000);
  try {
    await flushSave();
    const joined = await store.joinNotes(S.nb.id, order, res);
    S.nb = joined.nb;
    S.order = store.pageOrder(S.nb);
    thumbCache.clear();
    renderPages();
    toastAction(`Joined into “${res.title || pageTitle(order[0], 0)}”.`, 'Undo', async () => {
      S.nb = await store.undoJoin(S.nb.id, joined);
      S.order = store.pageOrder(S.nb);
      thumbCache.clear();
      renderPages();
    }, 10000);
  } catch (e) { toast(errorText(e)); }
}

// A toast with a button (Undo).
function toastAction(msg, label, fn, ms = 8000) {
  toast(msg, ms);
  const t = $('#toast'), b = document.createElement('button');
  b.type = 'button';
  b.className = 'toast-btn';
  b.textContent = label;
  b.onclick = () => { t.hidden = true; fn(); };
  t.append(' ', b);
}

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
  if (drag || e.button > 0 || selecting) return;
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
  const name = S.note ? S.note.title : `Note ${S.index + 1}`;
  const sec = S.nb && S.order[S.index] ? store.structure(S.nb).where.get(S.order[S.index]) : null;
  const count = S.note && !board() ? ` (${notePages()})` : '';
  $('#page-name').textContent = (sec ? `${sectionName(sec)} · ` : '') + name + count;
  $('#page-name').title = board() ? '' : 'Rename this note';
  $('#prev').disabled = S.index <= 0;
  $('#next').disabled = S.index >= total - 1;
}

// Opens note i: its page files load, the ones in view first, and the rest after.
async function goToPage(i) {
  if (S.note) await leaveNote();
  const token = ++S.loadToken;
  S.index = i;
  const id = S.order[i];
  S.note = store.noteInfo(S.nb, id);
  S.recs = S.note.pages.map(() => null);
  S.saved = [];
  S.strokes = [];
  S.undo = [];
  S.redo = [];
  S.selection = null;
  S.page = null;
  pageLabel();
  let first;
  try { first = await store.loadPage(S.nb, S.note.pages[0]); } catch (e) { toast(errorText(e)); return; }
  if (token !== S.loadToken) return;
  S.page = first;
  adoptPage(0, first);
  settings.lastPage = i;
  saveSettings();
  pageLabel();
  layout();
  renderOptions();
  updateUndo();
  if (first.missing) toast('This note hasn’t been downloaded to this device yet. Connect to load it.');
  if (first.unreadable) toast('This note’s file wasn’t made by Klad, so it can’t be edited here.');
  loadRest(token);
}

// A page's strokes join the note's (moved down to where the page is).
function adoptPage(p, rec) {
  S.recs[p] = rec;
  const off = p * ink.PAGE_H;
  const list = (rec.strokes || []).map(st => (off ? ink.translated(st, 0, off) : st));
  S.saved[p] = list;
  if (!list.length) return;
  S.strokes = [...S.strokes, ...list];
  // Undo and redo keep working across a page that arrived meanwhile.
  S.undo = S.undo.map(a => [...a, ...list]);
  S.redo = S.redo.map(a => [...a, ...list]);
}
const loaded = p => !S.recs || p >= S.recs.length || !!S.recs[p];
const allLoaded = () => !S.recs || S.recs.every(Boolean);

async function loadRest(token) {
  const order = S.recs.map((_, p) => p).filter(p => !S.recs[p]);
  // Pages near what's on screen first.
  const mid = S.geo.pageAt((win.y0 + win.y1) / 2);
  order.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  for (const p of order) {
    if (token !== S.loadToken) return;
    let rec;
    try { rec = await store.loadPage(S.nb, S.note.pages[p]); } catch (e) { console.warn(e); continue; }
    if (token !== S.loadToken || S.recs[p]) return;
    adoptPage(p, rec);
    checkGrowth();
    renderPaper();
    renderInk();
    pageLabel();
  }
}
async function loadAll() {
  for (let p = 0; p < S.recs.length; p++) {
    if (S.recs[p]) continue;
    const rec = await store.loadPage(S.nb, S.note.pages[p]);
    if (rec.missing) throw new Error('Some pages of this note aren’t on this device yet. Connect to the internet and try again.');
    if (!S.recs[p]) adoptPage(p, rec);
  }
}

// Leaving a note: save it, and drop blank pages at the end of an endless note.
async function leaveNote() {
  await flushSave();
  if (!S.note || board() || S.note.view !== 'endless' || !allLoaded()) return;
  const owned = splitByPage();
  const reach = ink.contentPages(S.strokes);
  for (let p = S.note.pages.length - 1; p > 0 && p >= reach && !(owned[p] || []).length; p--) {
    S.nb = await store.removeNotePage(S.nb.id, S.note.id, S.note.pages[p]);
    S.note.pages.pop();
    S.recs.pop();
  }
}

function splitByPage() {
  const out = [];
  for (const st of S.strokes) (out[ownerOf(st)] ||= []).push(st);
  return out;
}

// A note of one page on its own gets a new id when it first gets a title, layout or second page.
function adoptNoteId(id) {
  if (!S.note || id === S.note.id) return;
  const i = S.order.indexOf(S.note.id);
  S.note.id = id;
  S.order = store.pageOrder(S.nb);
  S.index = Math.max(0, S.order.indexOf(id));
  if (i < 0) pageLabel();
}

$('#page-name').addEventListener('click', async () => {
  if (!S.note || board() || (S.page && S.page.unreadable)) return;
  const v = await askName('Rename note', S.note.title, 'Rename');
  if (!v || !S.note) return;
  const r = await store.setNote(S.nb.id, S.note.id, { title: v });
  S.nb = r.nb;
  adoptNoteId(r.noteId);
  S.note.title = store.noteInfo(S.nb, r.noteId).title;
  pageLabel();
  refreshGridSoon();
});

$('#back').addEventListener('click', async () => { await leaveNote(); store.syncNow(); S.page = null; S.note = null; showPages(); });
$('#prev').addEventListener('click', () => { if (S.index > 0) goToPage(S.index - 1); });
$('#next').addEventListener('click', () => { if (S.index < S.order.length - 1) goToPage(S.index + 1); });
$('#add-page').addEventListener('click', async () => {
  await leaveNote();
  if (board()) { const id = await newNote(S.order[S.index]); return goToPage(S.order.indexOf(id)); }
  const r = await store.addPage(S.nb.id, S.order[S.index]);
  S.nb = r.nb;
  S.order = store.pageOrder(S.nb);
  S.note = null;
  goToPage(S.order.indexOf(r.id));
});

store.on('pageId', (oldId, newId, nb) => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  if (S.note) {
    S.note.pages = S.note.pages.map(p => (p === oldId ? newId : p));
    if (S.note.id === oldId) S.note.id = newId;
  }
  S.order = store.pageOrder(nb);
  const i = S.order.indexOf(S.note ? S.note.id : '');
  if (i >= 0) S.index = i;
  pageLabel();
  refreshGridSoon();
});
store.on('notebook', nb => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  $('#nb-name').textContent = nb.name;
  S.order = store.pageOrder(nb);
  const i = S.order.indexOf(S.note ? S.note.id : '');
  if (i >= 0) S.index = i;
  else S.index = Math.min(S.index, S.order.length - 1);
  pageLabel();
  refreshGridSoon();
});
store.on('conflict', (origId, copyId, nb) => {
  if (!S.nb || nb.id !== S.nb.id) return;
  S.nb = nb;
  S.order = store.pageOrder(nb);
  if (S.note && S.note.pages.includes(origId)) {
    clearTimeout(saveTimer);
    saveTimer = null;
    const id = S.note.id;
    S.note = null;
    S.page = null;
    toast('A page of this note was also changed on another device. Your version was kept as a separate note right after it.', 6000);
    goToPage(Math.max(0, S.order.indexOf(id)));
  } else pageLabel();
  refreshGridSoon();
});
store.on('storage', () => {
  toast(`This browser isn’t letting Klad save on the device, so notes go straight to ${storeName()} and won’t be available offline.`, 8000);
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
// auto: the save timer (typing carries on). Otherwise you're leaving the note or exporting, so any
// text being typed is finished first.
// Each page file is saved only if its strokes changed. Writing past the last page adds pages.
let saving = Promise.resolve();
function flushSave(auto = false) {
  if (!auto) finishText();
  if (!saveTimer) return saving;
  clearTimeout(saveTimer);
  saveTimer = null;
  saving = saving.then(saveNote).catch(e => { console.error(e); toast(errorText(e)); });
  return saving;
}
async function saveNote() {
  if (!S.note || !S.recs || !S.recs[0]) return;
  const note = S.note;
  const owned = splitByPage();
  const need = board() ? 1 : notePages();
  while (note.pages.length < need) {
    const r = await store.addNotePage(S.nb.id, note.id);
    S.nb = r.nb;
    if (S.note === note) adoptNoteId(r.noteId); else note.id = r.noteId;
    note.pages.push(r.pageId);
    S.recs.push(await store.loadPage(S.nb, r.pageId));
    S.saved.push([]);
  }
  const same = (a = [], b = []) => a.length === b.length && a.every((x, k) => x === b[k]);
  for (let p = 0; p < note.pages.length; p++) {
    const rec = S.recs[p];
    if (!rec) continue; // not loaded: nothing on it changed
    const mine = board() ? S.strokes : owned[p] || [];
    if (same(mine, S.saved[p]) && !rec.restyled) continue;
    const off = p * ink.PAGE_H;
    rec.strokes = off ? mine.map(st => ink.translated(st, 0, -off)) : mine;
    delete rec.restyled;
    S.saved[p] = mine;
    await store.savePage(rec);
  }
  if (S.note === note) pageLabel();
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
  if (noteOf()) k = Math.min(k, (scroller.clientHeight - (window.innerWidth <= 640 ? 120 : 72)) / ink.NOTE);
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
  ctx.setTransform(c._k, 0, 0, c._k, 0, -win.y0 * c._k);
  return ctx;
}

// A long note is far taller than a canvas can be, so the canvases cover only the part of the note
// around what's on screen (in note-display units), and are redrawn as you scroll.
const win = { y0: 0, y1: ink.PAGE_H };
function wantWindow() {
  const H = PH(), viewH = scroller.clientHeight / S.scale;
  if (H <= viewH * 2.5) return [0, H];
  const top = (scroller.getBoundingClientRect().top - pageEl.getBoundingClientRect().top) / S.scale;
  const over = viewH * 0.75;
  return [Math.max(0, top - over), Math.min(H, top + viewH + over)];
}

function cssSize() {
  const w = PW() * S.scale, h = PH() * S.scale;
  pageEl.style.width = w + 'px';
  pageEl.style.height = h + 'px';
  // Separate A4 sheets show the background between them.
  const sheets = S.geo.gap > 0;
  pageEl.classList.toggle('sheets', sheets);
  pageEl.style.backgroundImage = sheets
    ? `repeating-linear-gradient(to bottom, var(--paper) 0, var(--paper) ${ink.PAGE_H * S.scale}px, transparent ${ink.PAGE_H * S.scale}px, transparent ${(ink.PAGE_H + S.geo.gap) * S.scale}px)`
    : '';
  for (const c of [cPaper, cInk, cLive]) {
    c.style.width = w + 'px';
    c.style.top = win.y0 * S.scale + 'px';
    c.style.height = (win.y1 - win.y0) * S.scale + 'px';
  }
  if (editing) styleEditor();
  return [w, h];
}

function layout() {
  S.scale = fitScale() * S.zoom;
  updateGeo();
  [win.y0, win.y1] = wantWindow();
  const [w] = cssSize();
  for (const c of [cPaper, cInk, cLive]) setCanvas(c, w, (win.y1 - win.y0) * S.scale);
  renderPaper();
  renderInk();
  drawLive();
}

// Scrolling a long note: redraw around the new position before the edge of the drawn part shows.
let winQueued = false;
scroller.addEventListener('scroll', () => {
  if (winQueued || S.view !== 'editor' || !S.page) return;
  winQueued = true;
  requestAnimationFrame(() => {
    winQueued = false;
    if (act || pinch) return;
    const viewH = scroller.clientHeight / S.scale, slack = viewH * 0.3;
    const top = (scroller.getBoundingClientRect().top - pageEl.getBoundingClientRect().top) / S.scale;
    const nearTop = win.y0 > 0 && top < win.y0 + slack;
    const nearEnd = win.y1 < PH() && top + viewH > win.y1 - slack;
    if (nearTop || nearEnd) layoutWindow();
  });
}, { passive: true });
function layoutWindow() {
  [win.y0, win.y1] = wantWindow();
  const [w] = cssSize();
  for (const c of [cPaper, cInk, cLive]) setCanvas(c, w, (win.y1 - win.y0) * S.scale);
  renderPaper();
  renderInk();
  drawLive();
}

// The note grew (or shrank) as you wrote: resize, keeping your place.
function checkGrowth() {
  if (board() || !S.page) return;
  const n = shownPages();
  if (n === S.geo.pages) return;
  const sl = scroller.scrollLeft, st = scroller.scrollTop;
  updateGeo();
  pageEl.style.height = PH() * S.scale + 'px';
  scroller.scrollLeft = sl;
  scroller.scrollTop = st;
  layoutWindow();
  pageLabel();
}

function spacing() { return (S.nb && S.nb.manifest.lineSpacing) || 'narrow'; }

function renderPaper() {
  const ctx = ctxFor(cPaper);
  ctx.clearRect(0, win.y0, PW(), win.y1 - win.y0);
  const l = layoutNow();
  ink.drawPaper(ctx, spacing(), { dark: dk(), lines: true, note: noteOf(), margin: l ? l.margin : true, g: l ? S.geo : null, from: win.y0, to: win.y1 });
}
function renderInk(skip) {
  const ctx = ctxFor(cInk);
  ctx.clearRect(0, win.y0, PW(), win.y1 - win.y0);
  if (editing && editing.item) skip = new Set([...(skip || []), editing.item]); // shown in the typing box instead
  if (S.geo.gap) { ink.drawNoteInk(ctx, S.strokes, S.geo, { dark: dk(), skip, from: win.y0, to: win.y1 }); return; }
  const near = S.strokes.length > 200 ? S.strokes.filter(s => { const b = ink.strokeBox(s); return b.y < win.y1 && b.y + b.h > win.y0; }) : S.strokes;
  ink.drawStrokes(ctx, near, { dark: dk(), skip });
}
// In the A4 pages view, things on page p are drawn moved down by the gaps above it.
const offFor = p => (S.geo.gap ? S.geo.top(p) - p * ink.PAGE_H : 0);
const pageOfY = y => Math.max(0, Math.min(S.geo.pages - 1, Math.floor(y / ink.PAGE_H)));

let liveQueued = false;
function requestLive() {
  if (liveQueued) return;
  liveQueued = true;
  requestAnimationFrame(() => { liveQueued = false; drawLive(); });
}

function drawLive() {
  const ctx = ctxFor(cLive);
  if (S.geo.gap) {
    ctx.clearRect(0, win.y0, PW(), win.y1 - win.y0);
    const p = act && act.page != null ? act.page : S.selection && S.selection.size ? pageOfY(ink.unionBox([...S.selection]).y) : 0;
    ctx.translate(0, offFor(p));
    if (act) act.box = null;
  }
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
  if (!S.geo.gap) ctx.clearRect(0, win.y0, PW(), win.y1 - win.y0);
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
  if (added && added.t !== 'hl' && !S.geo.gap && next.slice(0, -1).every((s, i) => s === before[i])) {
    ink.drawStroke(ctxFor(cInk), added, { dark: dk() }); // just add it; no need to redraw the page
  } else renderInk();
  updateUndo();
  scheduleSave();
  checkGrowth();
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
  checkGrowth();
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
      // Sit the first line on the rule under where you tapped (rules start again on each page).
      const gap = ink.SPACING[spacing()] || ink.SPACING.narrow;
      const top = pageOfY(y) * ink.PAGE_H;
      const row = Math.max(-1, Math.floor((y - top - ink.TOP) / gap));
      y = top + ink.TOP + (row + 1) * gap - l / 2 - 0.35 * s;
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
    left: e.x * k + 'px', top: S.geo.toDisp(e.y) * k + 'px', width: e.w * k + 'px',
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
      <button type="button" class="btn danger" data-clear>Clear note</button>`;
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
    const ok = await dialog({ title: 'Clear this note?', body: '<p>All ink on this note will be removed. You can undo this.</p>', confirm: 'Clear note', danger: true });
    if (ok) { S.selection = null; commit([]); drawLive(); }
  }
});

/* ---------- pointer input ----------
   Pen (Apple Pencil, S Pen, Windows pens) draws. Mouse draws too unless turned off.
   Fingers scroll and pinch-zoom. Palm rejection: a touch is ignored while the pen is on the screen,
   hovering just above it (S Pen and newer Apple Pencils report this), or lifted less than a second
   ago; a contact the size of a palm is ignored once a pen has been used; and if the pen comes down
   just after a touch began, that touch was the side of the hand, so the scrolling it did is undone.
   "Scroll with two fingers" (⋯ menu) stops a single touch doing anything at all. */

let act = null;
let smoothPr = 0.5;
const touches = new Map();
let pinch = null;
let lastPen = 0;
let penUsed = false;
const PALM_MS = 1000;
const penNear = () => performance.now() - lastPen < PALM_MS;
// A fingertip is up to about 40 px across (10 mm); a palm or the side of a hand is much bigger.
const palmSized = e => penUsed && Math.max(e.width || 0, e.height || 0) > 60;

// Pointer → note coordinates. In the A4 pages view a stroke stays on the sheet it started on.
function toPage(e, page = act ? act.page : null) {
  const r = pageEl.getBoundingClientRect();
  const yd = (e.clientY - r.top) / S.scale;
  return [(e.clientX - r.left) / S.scale, S.geo.toNote(yd, page), S.geo.pageAt(yd)];
}

scroller.addEventListener('pointerdown', e => {
  if (e.target.closest && e.target.closest('#text-edit')) return; // the typing box handles its own taps
  if (e.pointerType === 'touch') {
    if (act || penNear() || palmSized(e)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), sl: scroller.scrollLeft, st: scroller.scrollTop });
    try { scroller.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (touches.size === 2) startPinch();
    return;
  }
  if (!pageEl.contains(e.target) || !S.page || S.page.unreadable) return;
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
  if (e.pointerType === 'pen') {
    // A touch that began just before the pen came down was the hand resting: put back any scrolling it did.
    if (!pinch) for (const t of touches.values()) if (performance.now() - t.t0 < 800) { scroller.scrollLeft = t.sl; scroller.scrollTop = t.st; break; }
    lastPen = performance.now();
    penUsed = true;
  }
  touches.clear();
  pinch = null;
  try { scroller.setPointerCapture(e.pointerId); } catch { /* ignore */ }

  // Eraser end of a pen, or the side button of an S Pen / Surface pen, erases.
  const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) || e.button === 2 || (e.buttons & 2));
  const tool = penEraser ? 'er' : settings.tool;
  const [x, y, page] = toPage(e, null);
  if (!loaded(ownerOf({ t: 'text', y }))) { toast('This page is still loading.'); return; }
  const pressure = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
  smoothPr = pressure;

  if (tool === 'tx') {
    act = { type: 'text', id: e.pointerId, sx: x, sy: y, dx: 0, dy: 0, moved: false, hit: ink.hitText(S.strokes, x, y), page };
    return;
  }
  if (tool === 'pen' || tool === 'hl') {
    act = { type: 'draw', id: e.pointerId, tool, colour: currentColour(tool), size: currentSize(tool), pr: e.pointerType === 'pen', pts: [x, y, pressure], page };
    if (S.selection) { S.selection = null; renderOptions(); }
    requestLive();
  } else if (tool === 'er') {
    act = { type: 'erase', id: e.pointerId, before: S.strokes, r: settings.eraser === 'part' ? 9 : 6, x, y, page };
    eraseAt(x, y);
  } else if (tool === 'la') {
    if (S.selection && S.selection.size) {
      const b = ink.unionBox([...S.selection]);
      if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8) {
        act = { type: 'move', id: e.pointerId, sx: x, sy: y, dx: 0, dy: 0, page };
        renderInk(S.selection);
        requestLive();
        return;
      }
      S.selection = null;
      renderOptions();
    }
    act = { type: 'lasso', id: e.pointerId, poly: [x, y], page };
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
  if (e.pointerType === 'pen') { lastPen = performance.now(); penUsed = true; } // hovering counts too
  if (!act || e.pointerId !== act.id) return;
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

// In the A4 pages view, writing on the last couple of lines of the last page adds a page to the note,
// so there's always somewhere to carry on. (An endless note always has a blank page at the end.)
function maybeAddPage(stroke) {
  const l = layoutNow();
  if (!l || l.view !== 'pages' || S.geo.pages >= ink.MAX_PAGES) return;
  const gap = ink.SPACING[spacing()] || ink.SPACING.narrow;
  const last = S.geo.pages - 1, b = ink.strokeBox(stroke);
  if (b.y + b.h < last * ink.PAGE_H + ink.BOTTOM - 2 * gap) return;
  addNotePage().then(() => toast(`Page ${S.note.pages.length} added to this note.`));
}
async function addNotePage() {
  await flushSave();
  const r = await store.addNotePage(S.nb.id, S.note.id);
  S.nb = r.nb;
  adoptNoteId(r.noteId);
  S.note.pages.push(r.pageId);
  S.recs.push(await store.loadPage(S.nb, r.pageId));
  S.saved.push([]);
  checkGrowth();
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
    if (settings.twoFingerScroll) return;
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
    else { const [x, y] = toPage(e, null); openTextEditor(ink.hitText(S.strokes, x, y), x, y); }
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
pageEl.addEventListener('touchstart', e => { if ([...e.touches].some(t => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });
pageEl.addEventListener('touchmove', e => { if ([...e.touches].some(t => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });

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
      : (() => {
          const l = layoutNow(), n = notePages();
          const lastEmpty = l.view === 'pages' && l.pages > 1 && allLoaded() && !(splitByPage()[l.pages - 1] || []).length;
          return '<div class="label">This note</div>' +
            radioItem('Endless', l.view === 'endless', 'data-a="view" data-v="endless"') +
            radioItem('A4 pages', l.view === 'pages', 'data-a="view" data-v="pages"') +
            toggleItem('Margin line', l.margin, 'data-a="margin"') +
            (l.view === 'pages' ? item('addpage', 'Add a page', `Page ${S.geo.pages + 1} of this note`, 'data-a="pgadd"') : '') +
            (lastEmpty ? item('trash', 'Remove last page', `Page ${S.geo.pages} is empty`, 'data-a="pgdel"') : '') +
            `<div class="hint">${esc(pagesText(n))} when printed or exported</div>`;
        })() +
        '<div class="sep"></div><div class="label">Line spacing for this notebook</div>' +
        radioItem('Narrow · 7 mm', sp === 'narrow', 'data-a="sp" data-v="narrow"') +
        radioItem('Wide · 8.7 mm', sp === 'wide', 'data-a="sp" data-v="wide"')) +
    '<div class="sep"></div>' +
    toggleItem('Draw with mouse', settings.mouseDraws, 'data-a="mouse"') +
    toggleItem('Scroll with two fingers', settings.twoFingerScroll, 'data-a="twofinger"') +
    item('fit', 'Fit page to width', '', 'data-a="fit"') +
    '<div class="sep"></div>' +
    item('trash', board() ? 'Delete this post-it' : 'Delete this note', '', 'data-a="delpage"', 'danger'),
    m => {
      if (board()) colour.wirePanel(m, noteOf(), (hex, final) => {
        if (!S.page) return;
        S.page.note = hex;
        renderPaper();
        renderInk();
        if (final) { settings.noteColour = hex; saveSettings(); S.page.restyled = true; scheduleSave(); }
      }, ink.NOTE_COLOURS);
      m.onclick = async ev => {
        const a = ev.target.closest('[data-a]');
        if (!a) return;
        const what = a.dataset.a;
        if (what === 'view' || what === 'margin' || what === 'pgadd' || what === 'pgdel') {
          closeMenu();
          await flushSave();
          if (what === 'pgadd') {
            await addNotePage();
            pageLabel();
            scroller.scrollTo({ top: pageEl.offsetTop + S.geo.top(S.geo.pages - 1) * S.scale - 16, behavior: 'smooth' });
            return;
          }
          if (what === 'pgdel') {
            const last = S.note.pages.length - 1;
            if (last < 1 || (splitByPage()[last] || []).length) return;
            S.nb = await store.removeNotePage(S.nb.id, S.note.id, S.note.pages[last]);
            S.note.pages.pop(); S.recs.pop(); S.saved.pop();
          } else {
            const l = layoutNow();
            if (what === 'view' && a.dataset.v === l.view) return;
            const patch = what === 'view' ? { view: a.dataset.v } : { margin: !l.margin };
            const r = await store.setNote(S.nb.id, S.note.id, patch);
            S.nb = r.nb;
            adoptNoteId(r.noteId);
            Object.assign(S.note, patch);
            // The margin line is drawn in each page file too.
            if (what === 'margin') { for (const rec of S.recs) if (rec) rec.restyled = true; scheduleSave(); }
          }
          const keep = scroller.scrollTop / Math.max(1, scroller.scrollHeight);
          layout();
          scroller.scrollTop = keep * scroller.scrollHeight;
          pageLabel();
          return;
        }
        if (what === 'sp') {
          S.nb = await store.setLineSpacing(S.nb.id, a.dataset.v);
          m.querySelectorAll('[data-a="sp"]').forEach(b => b.setAttribute('aria-checked', String(b === a)));
          renderPaper();
          scheduleSave(); // the page file stores its lines too
        } else if (what === 'mouse') {
          settings.mouseDraws = !settings.mouseDraws;
          saveSettings();
          a.setAttribute('aria-checked', String(settings.mouseDraws));
        } else if (what === 'twofinger') {
          settings.twoFingerScroll = !settings.twoFingerScroll;
          saveSettings();
          a.setAttribute('aria-checked', String(settings.twoFingerScroll));
        } else if (what === 'fit') {
          closeMenu();
          S.zoom = 1;
          layout();
          scroller.scrollTo(0, 0);
        } else if (what === 'delpage') {
          closeMenu();
          const ok = board()
            ? await dialog({ title: 'Delete this post-it?', body: `<p>Its file moves to your ${binName()}.</p>`, confirm: 'Delete', danger: true })
            : await dialog({ title: `Delete “${esc(S.note.title)}”?`, body: `<p>The note (${esc(pagesText(notePages()))}) moves to your ${binName()}.</p>`, confirm: 'Delete note', danger: true });
          if (!ok) return;
          clearTimeout(saveTimer);
          saveTimer = null;
          const id = S.note.id;
          S.page = null;
          S.note = null;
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
  const pg = S.note ? S.note.title : `Note ${S.index + 1}`;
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

// A note's pages for a PDF: each page file as an A4 page. (Writing that runs over a page's bottom
// edge is cut off there, as on paper.)
// Writing that runs over onto the next page shows on both, cut at the page edge.
function notePDF(recs, margin) {
  return recs.map((rec, p) => {
    const over = p ? (recs[p - 1].strokes || []).filter(st => { const b = ink.strokeBox(st); return b.y + b.h > ink.PAGE_H; }).map(st => ink.translated(st, 0, -ink.PAGE_H)) : [];
    return { strokes: [...over, ...(rec.strokes || [])], spacing: spacing(), margin };
  });
}

async function exportPagePDF() {
  await flushSave();
  try { await loadAll(); await flushSave(); } catch (e) { toast(errorText(e)); return; }
  const pages = board() ? [{ strokes: S.strokes, spacing: spacing(), note: noteOf() }] : notePDF(S.recs, S.note.margin);
  await prepareFonts(pages.map(p => p.strokes), true);
  const blob = ink.buildPDF(pages, settings.lines);
  await deliverPDF(blob, fileBase() + '.pdf');
}

async function exportNotebookPDF() {
  await flushSave();
  toast('Preparing PDF…', 20000);
  const pages = [];
  try {
    for (const id of S.order) {
      const info = store.noteInfo(S.nb, id);
      const recs = [];
      for (const pid of info.pages) {
        const rec = await store.loadPage(S.nb, pid);
        if (rec.missing) throw new Error('Some notes aren’t on this device yet. Connect to the internet and try again.');
        recs.push(rec);
      }
      if (board()) pages.push({ strokes: recs[0].strokes || [], spacing: spacing(), note: recs[0].note || ink.NOTE_COLOURS[0][1] });
      else pages.push(...notePDF(recs, info.margin));
    }
  } catch (e) { toast(errorText(e)); return; }
  await prepareFonts(pages.map(p => p.strokes), true);
  $('#toast').hidden = true;
  const name = `${board() ? 'Post-its' : S.nb.name}`.replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
  await deliverPDF(ink.buildPDF(pages, settings.lines), name);
}

async function shareImage() {
  await flushSave();
  try { await loadAll(); } catch (e) { toast(errorText(e)); return; }
  await prepareFonts([S.strokes], false);
  const blob = await ink.renderPNG(S.strokes, spacing(), settings.lines, 2, noteOf(), board() ? null : { view: 'pages', margin: S.note.margin, pages: notePages(), fixed: true });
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
      : item('file', 'Export note as PDF', `${S.note.title} · ${pagesText(notePages())}, A4`, 'data-a="pdf"') +
        item('book', 'Export notebook as PDF', `All ${S.order.length} note${S.order.length === 1 ? '' : 's'} of ${S.nb.name}`, 'data-a="pdfall"') +
        item('image', 'Share as image', isTouchDevice() ? 'PNG of this note, via the share sheet' : 'PNG of this note, copied to the clipboard', 'data-a="img"') +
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

// Choose where notes go: each service this Worker is set up for.
function showConnect() {
  const ps = INFO.providers || { google: { available: true } };
  const avail = Object.keys(PROVIDER_NAME).filter(p => ps[p] && ps[p].available);
  const one = avail.length === 1;
  $('#connect h1').textContent = one ? `Connect ${storeName(avail[0])}` : 'Where should Klad keep your notes?';
  $('#connect-why').textContent = one
    ? `Klad saves each notebook as a folder in your ${storeName(avail[0])}, with one file per page. It can only see the files it creates.`
    : 'Klad saves each notebook as a folder, with one file per page. It can only see the files it creates. You can copy everything to the other one later.';
  $('#connect .connect-buttons').innerHTML = avail.map((p, i) => `<button type="button" class="btn${i ? '' : ' primary'}" data-connect="${p}">${esc(storeName(p))}</button>`).join('') +
    (avail.includes('onedrive') ? '<p class="hint">OneDrive: personal Microsoft accounts and work or school ones. Notes go in OneDrive › Apps › Klad.</p>' : '');
  show('connect');
}
$('#connect').addEventListener('click', e => {
  const b = e.target.closest('[data-connect]');
  if (b) location.href = `/auth/${b.dataset.connect}/start`;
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
  store.setAccount(user, INFO.provider);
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
    if (connectedNow && connectedNow === st.provider) toast(`${storeName()} connected.`);
    else if (connectedNow && st.providers && st.providers[connectedNow] && st.providers[connectedNow].connected) setTimeout(() => startCopy(connectedNow), 300);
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
