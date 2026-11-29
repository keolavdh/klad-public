// Makes a public copy of Klad with your own settings replaced by placeholders.
//
//   node scripts/publish-public.mjs <public-copy-folder>
//
// The GitHub workflow .github/workflows/publish-public.yml runs this for every release, then pushes
// the folder to your public repository. You can also run it yourself to see what would be published.
//
// What counts as yours comes from wrangler.jsonc (your domain, Access team, Access AUD tag, Google
// client ID, any other settings), plus anything listed in scripts/public-copy.json. Every text file
// is copied with those replaced. Before anything is written the copy is checked, and publishing stops
// if any of your values, or anything that looks like a secret, is still in it.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync, statSync, lstatSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2];
if (!OUT) { console.error('Usage: node scripts/publish-public.mjs <public-copy-folder>'); process.exit(2); }

/* ---------- what's yours, and what replaces it ---------- */

// wrangler.jsonc allows comments and trailing commas; strip them (outside strings) to read it.
function readJsonc(text) {
  let out = '', inStr = false, i = 0;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (inStr) { out += c; if (c === '\\') { out += n; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = text.indexOf('*/', i + 2) + 2; continue; }
    out += c; i++;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

const wrangler = readJsonc(readFileSync(join(SRC, 'wrangler.jsonc'), 'utf8'));
const vars = wrangler.vars || {};
const swaps = new Map(); // your value -> placeholder
const add = (value, placeholder) => { if (typeof value === 'string' && value.trim() && value !== placeholder) swaps.set(value, placeholder); };

// Your domain: the Worker's address, and the domain it sits in (e.g. klad.you.com and you.com).
const hosts = new Set();
for (const r of wrangler.routes || []) hosts.add(String(r.pattern || r).replace(/\/.*$/, '').replace(/^\*\.?/, ''));
if (vars.PUBLIC_ORIGIN) { try { hosts.add(new URL(vars.PUBLIC_ORIGIN).host); } catch { /* not a URL */ } }
for (const h of hosts) {
  add(h, 'klad.example.com');
  const zone = h.split('.').slice(1).join('.');
  if (zone.includes('.')) add(zone, 'example.com');
}
add(vars.PUBLIC_ORIGIN, 'https://klad.example.com');
add(vars.ACCESS_TEAM_DOMAIN, 'yourteam.cloudflareaccess.com');
add(vars.ACCESS_AUD, 'PASTE_ACCESS_APPLICATION_AUD_TAG');
add(vars.GOOGLE_CLIENT_ID, 'PASTE_GOOGLE_CLIENT_ID.apps.googleusercontent.com');
add(wrangler.account_id, 'PASTE_CLOUDFLARE_ACCOUNT_ID');
for (const kv of wrangler.kv_namespaces || []) { add(kv.id, 'PASTE_KV_NAMESPACE_ID'); add(kv.preview_id, 'PASTE_KV_NAMESPACE_ID'); }
for (const db of wrangler.d1_databases || []) add(db.database_id, 'PASTE_D1_DATABASE_ID');
// Any other setting you add later is treated as yours too, unless it's known to be safe to share.
const SAFE_VARS = new Set(['ROOT_FOLDER_NAME', 'SOURCE_URL', 'ALLOW_WITHOUT_ACCESS']);
for (const [k, v] of Object.entries(vars)) if (!swaps.has(v) && !SAFE_VARS.has(k)) add(v, `PASTE_${k}`);

// Extra words of yours (names, other domains) and files to leave out: scripts/public-copy.json.
// That file lists private values, so it's never published itself.
const cfgPath = join(SRC, 'scripts', 'public-copy.json');
const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
for (const [k, v] of Object.entries(cfg.replace || {})) add(k, v);

const EXCLUDE = [
  /^\.git\//, /^node_modules(\/|$)/, /^\.wrangler(\/|$)/, /(^|\/)\.dev\.vars/, /(^|\/)\.env/,
  /^scripts\/public-copy\.json$/, /^\.github\/workflows\/publish-public\.ya?ml$/,
  ...(cfg.exclude || []).map(p => new RegExp(p))
];

/* ---------- which files ---------- */

// Only files Git tracks (so nothing ignored, like .dev.vars, can slip in). Outside Git: every file.
function listFiles() {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: SRC, encoding: 'utf8' }).split('\0').filter(Boolean);
  } catch {
    const all = [];
    const walk = d => { for (const n of readdirSync(join(SRC, d))) { const p = d ? `${d}/${n}` : n; if (statSync(join(SRC, p)).isDirectory()) { if (!/^(\.git|node_modules|\.wrangler)$/.test(n)) walk(p); } else all.push(p); } };
    walk('');
    return all;
  }
}
// Ordinary files only: no links (which could point outside the project) or folders.
const files = listFiles().filter(f => !EXCLUDE.some(rx => rx.test(f)) && existsSync(join(SRC, f)) && lstatSync(join(SRC, f)).isFile());

/* ---------- copy, with your values swapped ---------- */

const ordered = [...swaps.entries()].sort((a, b) => b[0].length - a[0].length); // longest first
const isText = buf => !buf.subarray(0, 8000).includes(0);
const out = new Map();
for (const f of files) {
  let buf = readFileSync(join(SRC, f));
  if (isText(buf)) {
    let s = buf.toString('utf8');
    for (const [from, to] of ordered) s = s.split(from).join(to);
    buf = Buffer.from(s, 'utf8');
  }
  out.set(f, buf);
}

/* ---------- check before writing anything ---------- */

const SECRET_PATTERNS = [
  [/GOCSPX-[A-Za-z0-9_-]{10,}/, 'a Google client secret'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\b1\/\/0[A-Za-z0-9_-]{20,}/, 'a Google refresh token'],
  [/\bya29\.[A-Za-z0-9_-]{20,}/, 'a Google access token'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
  [/\bCLOUDFLARE_API_TOKEN\s*[=:]\s*["']?[A-Za-z0-9_-]{30,}/, 'a Cloudflare API token']
];
const problems = [];
for (const [f, buf] of out) {
  if (!isText(buf)) {
    // Binary files can't be rewritten, so they must not contain your values at all.
    for (const [from] of swaps) if (buf.includes(Buffer.from(from))) problems.push(`${f}: a binary file containing "${from}" (leave it out in scripts/public-copy.json)`);
    continue;
  }
  const s = buf.toString('utf8');
  for (const [from] of swaps) if (s.includes(from)) problems.push(`${f}: still contains "${from}"`);
  for (const [rx, what] of SECRET_PATTERNS) if (rx.test(s)) problems.push(`${f}: looks like it contains ${what}`);
}
if (problems.length) {
  console.error('Not publishing. These need fixing first:\n  ' + problems.join('\n  '));
  process.exit(1);
}

/* ---------- write the copy ---------- */

// Empty the folder (keeping its .git), so files deleted here are deleted there too.
mkdirSync(OUT, { recursive: true });
for (const n of readdirSync(OUT)) if (n !== '.git') rmSync(join(OUT, n), { recursive: true, force: true });
for (const [f, buf] of out) {
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  writeFileSync(join(OUT, f), buf);
}
console.log(`Public copy ready in ${relative(process.cwd(), OUT) || '.'}: ${out.size} files, ${swaps.size} private value${swaps.size === 1 ? '' : 's'} replaced:`);
for (const [, to] of ordered) console.log(`  → ${to}`);
