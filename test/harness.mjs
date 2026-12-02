// Test harness: runs the Worker in Node against an in-memory fake Google Drive and fake Cloudflare Access.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto as crypto, createHash } from 'node:crypto';
import worker from '../src/worker.js';

const PUBLIC = new URL('../public/', import.meta.url).pathname;
const TEAM = 'test.cloudflareaccess.com';
const AUD = 'aud123';

// ---- fake Access signing key ----
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1' };
const b64u = buf => Buffer.from(buf).toString('base64url');
export async function accessJwt(opts = {}) {
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
  const p = b64u(JSON.stringify({ aud: [opts.aud || AUD], iss: `https://${TEAM}`, email: opts.email || 'me@example.com', exp: Math.floor(Date.now() / 1000) + 3600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(sig)}`;
}

export const tokenCalls = { n: 0 };
export const revoked = new Set(); // Google accounts whose sign-in has been cancelled
// ---- fake Drive ----
export const drive = { files: new Map(), n: 0, calls: 0 };
function mk(meta) {
  const id = 'f' + (++drive.n) + 'xxxxx';
  const f = { id, name: meta.name, mimeType: meta.mimeType || 'application/octet-stream', parents: meta.parents || [], trashed: false, appProperties: meta.appProperties || {}, version: '1', content: '', modifiedTime: new Date().toISOString(), createdTime: new Date(Date.now() + drive.n).toISOString() };
  drive.files.set(id, f);
  return f;
}
const bump = f => { f.version = String(+f.version + 1); f.modifiedTime = new Date().toISOString(); };
function pick(f, fields) {
  if (!fields) return { id: f.id, name: f.name };
  const inner = fields.includes('files(') ? fields.match(/files\(([^)]*)\)/)[1] : fields;
  const o = {};
  for (const k of inner.split(',').map(s => s.trim())) if (k in f) o[k] = k === 'trashed' ? trashedDeep(f) : f[k];
  return o;
}
function trashedDeep(f) {
  for (let x = f, n = 0; x && n < 10; x = drive.files.get(x.parents[0]), n++) if (x.trashed) return true;
  return false;
}
function matches(f, q) {
  if (/trashed = false/.test(q) && trashedDeep(f)) return false;
  let m;
  const ps = [...q.matchAll(/'([^']+)' in parents/g)].map(x => x[1]);
  if (ps.length && !ps.some(p => f.parents.includes(p))) return false;
  if ((m = /name = '([^']+)'/.exec(q)) && f.name !== m[1]) return false;
  if ((m = /mimeType = '([^']+)'/.exec(q)) && f.mimeType !== m[1]) return false;
  return true;
}
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

// Fake Google Fonts: local font files stand in ("Inter" is really Open Sans here).
import { readFileSync } from 'node:fs';
export const FONT_FILES = {
  Inter: '/usr/share/fonts/truetype/google-fonts/ofl/opensans/OpenSans[wdth,wght].ttf',
  Lora: '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
  Caveat: '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
};
export const fontStats = { css: 0, files: 0, uas: [] };
// Cloudflare's edge cache, in memory.
const edge = new Map();
globalThis.caches ||= { default: {
  match: async r => { const v = edge.get(r.url); return v ? new Response(v.body, { headers: v.headers }) : undefined; },
  put: async (r, res) => { edge.set(r.url, { body: await res.arrayBuffer(), headers: Object.fromEntries(res.headers) }); }
} };

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const req = new Request(input, init);
  const u = new URL(req.url);
  if (u.host === TEAM) return J({ keys: [jwk] });
  if (u.host === 'fonts.googleapis.com') {
    fontStats.css++; fontStats.uas.push(req.headers.get('user-agent'));
    const fam = (u.searchParams.get('family') || '').replace(/\+/g, ' ');
    if (!FONT_FILES[fam]) return new Response('Bad family', { status: 400 });
    return new Response(`@font-face {\n  font-family: '${fam}';\n  src: url(https://fonts.gstatic.com/s/${encodeURIComponent(fam)}/v1/abc.ttf) format('truetype');\n}\n`, { headers: { 'content-type': 'text/css' } });
  }
  if (u.host === 'fonts.gstatic.com') {
    fontStats.files++;
    const fam = decodeURIComponent(u.pathname.split('/')[2]);
    return new Response(readFileSync(FONT_FILES[fam]), { headers: { 'content-type': 'font/ttf' } });
  }
  if (u.host === 'oauth2.googleapis.com') {
    const b = new URLSearchParams(await req.text());
    tokenCalls.n++;
    if (b.get('grant_type') === 'authorization_code') {
      // Sign-in code "code-<acct>" is that Google account; anything else is account A.
      const m = /^code-(\w+)$/.exec(b.get('code') || '');
      return J(m ? { access_token: 'at-' + m[1], refresh_token: 'rt-' + m[1], expires_in: 3600 } : { access_token: 'at1', refresh_token: 'rt1', expires_in: 3600 });
    }
    if (b.get('refresh_token') === 'rt1') return J({ access_token: 'at2', expires_in: 3600 });
    const m = /^rt-(\w+)$/.exec(b.get('refresh_token') || '');
    if (m && !revoked.has(m[1])) return J({ access_token: 'at-' + m[1], expires_in: 3600 });
    return J({ error: 'invalid_grant' }, 400);
  }
  if (u.host === 'www.googleapis.com') {
    drive.calls++;
    // Each Google account sees only its own files.
    const auth = req.headers.get('authorization') || '';
    const acct = auth === 'Bearer at1' || auth === 'Bearer at2' ? 'A' : (/^Bearer at-(\w+)$/.exec(auth) || [])[1];
    if (!acct) return J({ error: 'auth' }, 401);
    const mine = f => (f.owner || 'A') === acct;
    const upload = u.pathname.startsWith('/upload/');
    const p = u.pathname.replace('/upload', '').replace('/drive/v3', '');
    const fields = u.searchParams.get('fields');
    if (p === '/files' && req.method === 'GET') {
      const q = u.searchParams.get('q');
      return J({ files: [...drive.files.values()].filter(f => mine(f) && matches(f, q)).map(f => pick(f, fields)) });
    }
    if (p === '/files' && req.method === 'POST') { const f = mk(await req.json()); f.owner = acct; return J(pick(f, fields)); }
    const id = p.split('/')[2];
    const f = drive.files.get(id);
    if (!f || !mine(f)) return J({ error: 'not found' }, 404);
    if (req.method === 'GET') {
      if (u.searchParams.get('alt') === 'media') return new Response(f.content);
      return J(pick(f, fields));
    }
    if (req.method === 'PATCH') {
      if (upload) {
        f.content = await req.text(); bump(f);
        f.md5Checksum = createHash('md5').update(f.content).digest('hex');
        f.headRevisionId = 'rev' + f.version;
        const out = pick(f, fields);
        // Like the real Drive: the version number keeps rising afterwards (previews, indexing).
        setTimeout(() => { f.version = String(+f.version + 1); }, 50);
        return J(out);
      }
      const b = await req.json();
      const addP = u.searchParams.get('addParents'), remP = u.searchParams.get('removeParents');
      if (addP || remP) f.parents = [...f.parents.filter(x => x !== remP), ...(addP ? [addP] : [])];
      if (b.name) f.name = b.name;
      if (b.trashed) f.trashed = true;
      if (b.appProperties) f.appProperties = { ...f.appProperties, ...b.appProperties };
      bump(f);
      return J(pick(f, fields));
    }
  }
  if (u.host === 'login.microsoftonline.com') {
    const b = new URLSearchParams(await req.text());
    msCalls.token++;
    msCalls.scopes.push(b.get('scope'));
    if (b.get('grant_type') === 'authorization_code') {
      const m = /^mscode-(\w+)$/.exec(b.get('code') || '');
      if (!m) return J({ error: 'invalid_grant' }, 400);
      return J({ access_token: 'ms-at-' + m[1], refresh_token: 'ms-rt-' + m[1] + '-1', expires_in: 3600 });
    }
    // Microsoft rotates refresh tokens: each refresh hands out the next one.
    const m = /^ms-rt-(\w+)-(\d+)$/.exec(b.get('refresh_token') || '');
    if (!m || msRevoked.has(m[1])) return J({ error: 'invalid_grant' }, 400);
    return J({ access_token: 'ms-at-' + m[1], refresh_token: `ms-rt-${m[1]}-${+m[2] + 1}`, expires_in: 3600 });
  }
  if (u.host === 'od-download.example') {
    const f = od.items.get(decodeURIComponent(u.pathname.slice(1)));
    return f ? new Response(f.content) : new Response('gone', { status: 404 });
  }
  if (u.host === 'graph.microsoft.com') return fakeGraph(req, u);
  return realFetch(input, init);
};

// ---- fake OneDrive (Microsoft Graph), app folder only ----
export const od = { items: new Map(), n: 0, calls: 0 };
export const msCalls = { token: 0, scopes: [] };
export const msRevoked = new Set();
function odMk(owner, parent, name, extra = {}) {
  const id = `D4648F06C91D9D3D!${++od.n}`;
  const now = new Date(Date.now() + od.n).toISOString();
  const f = { id, name, parent, owner, deleted: false, content: '', cTag: 'c1', eTag: 'e1', v: 1, createdDateTime: now, lastModifiedDateTime: now, ...extra };
  od.items.set(id, f);
  return f;
}
const odGone = f => { for (let x = f, n = 0; x && n < 10; x = od.items.get(x.parent), n++) if (x.deleted) return true; return false; };
const odOut = f => ({ id: f.id, name: f.name, ...(f.folder ? { folder: { childCount: 0 } } : { file: { mimeType: f.mime || 'application/octet-stream' } }), cTag: f.cTag, eTag: f.eTag, parentReference: { id: f.parent }, createdDateTime: f.createdDateTime, lastModifiedDateTime: f.lastModifiedDateTime });
const odBump = (f, content) => { f.v++; if (content !== undefined) { f.content = content; f.cTag = 'c' + f.v; } f.eTag = 'e' + f.v; f.lastModifiedDateTime = new Date().toISOString(); };
function odUnique(parent, name, owner) {
  const taken = n => [...od.items.values()].some(x => x.parent === parent && x.name === n && !odGone(x) && x.owner === owner);
  if (!taken(name)) return name;
  const m = /^(.*?)(\.[^.]*)?$/.exec(name);
  for (let i = 1; ; i++) { const n = `${m[1]} ${i}${m[2] || ''}`; if (!taken(n)) return n; }
}
async function fakeGraph(req, u) {
  od.calls++;
  const acct = (/^Bearer ms-at-(\w+)$/.exec(req.headers.get('authorization') || '') || [])[1];
  if (!acct) return J({ error: { code: 'InvalidAuthenticationToken' } }, 401);
  const p = decodeURIComponent(u.pathname.replace('/v1.0/me/drive', ''));
  const mine = f => f && f.owner === acct && !odGone(f);
  let approot = [...od.items.values()].find(f => f.owner === acct && f.approot);
  if (!approot) approot = odMk(acct, null, 'Klad', { folder: true, approot: true });
  if (p === '/special/approot') return J(odOut(approot));
  let m;
  // /items/{parent}:/{name}[:/content]
  if ((m = /^\/items\/([^/:]+):\/(.+?)(:\/content)?$/.exec(p))) {
    const parent = od.items.get(m[1]);
    if (!mine(parent)) return J({ error: { code: 'itemNotFound' } }, 404);
    const existing = [...od.items.values()].find(f => f.parent === parent.id && f.name === m[2] && mine(f));
    if (!m[3]) return existing ? J(odOut(existing)) : J({ error: { code: 'itemNotFound' } }, 404);
    if (req.method !== 'PUT') return J({ error: 'method' }, 405);
    const body = await req.text();
    const rename = u.searchParams.get('@microsoft.graph.conflictBehavior') === 'rename';
    if (existing && !rename) {
      const im = req.headers.get('if-match');
      if (im && im !== existing.eTag) return J({ error: { code: 'resourceModified' } }, 412);
      odBump(existing, body);
      return J(odOut(existing));
    }
    if (req.headers.get('if-match')) return J({ error: { code: 'resourceModified' } }, 412);
    const f = odMk(acct, parent.id, existing ? odUnique(parent.id, m[2], acct) : m[2], { mime: req.headers.get('content-type'), content: body });
    return J(odOut(f), 201);
  }
  if ((m = /^\/items\/([^/]+)(\/children|\/content)?$/.exec(p))) {
    const f = od.items.get(m[1]);
    if (!mine(f)) return J({ error: { code: 'itemNotFound' } }, 404);
    if (m[2] === '/children' && req.method === 'GET') return J({ value: [...od.items.values()].filter(x => x.parent === f.id && mine(x)).map(odOut) });
    if (m[2] === '/children' && req.method === 'POST') {
      const b = await req.json();
      const n = b['@microsoft.graph.conflictBehavior'] === 'rename' ? odUnique(f.id, b.name, acct) : b.name;
      return J(odOut(odMk(acct, f.id, n, b.folder ? { folder: true } : {})), 201);
    }
    if (m[2] === '/content' && req.method === 'GET') return new Response(null, { status: 302, headers: { location: 'https://od-download.example/' + encodeURIComponent(f.id) } });
    if (m[2] === '/content' && req.method === 'PUT') { odBump(f, await req.text()); return J(odOut(f)); }
    if (!m[2] && req.method === 'GET') return J(odOut(f));
    if (!m[2] && req.method === 'PATCH') {
      const b = await req.json();
      if (b.parentReference && b.parentReference.id) { const t = od.items.get(b.parentReference.id); if (!mine(t)) return J({ error: { code: 'itemNotFound' } }, 404); f.parent = t.id; }
      if (b.name) f.name = b.name;
      odBump(f);
      return J(odOut(f));
    }
    if (!m[2] && req.method === 'DELETE') { f.deleted = true; return new Response(null, { status: 204 }); }
  }
  return J({ error: 'not faked: ' + req.method + ' ' + p }, 400);
}

// ---- fake Durable Objects (one UserVault per person) & assets ----
const { UserVault } = await import('../src/worker.js');
class FakeStorage {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? structuredClone(this.m.get(k)) : undefined; }
  async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) this.m.set(a, b); } else this.m.set(k, v); }
  async delete(k) { return this.m.delete(k); }
  async deleteAll() { this.m.clear(); }
}
export const vaults = new Map(); // name -> UserVault
export const vaultCalls = { n: 0 };
export function vaultFor(name) {
  if (!vaults.has(name)) vaults.set(name, new UserVault({ storage: new FakeStorage() }, env));
  return vaults.get(name);
}
// Connects Google Drive for a person without the sign-in screens.
export async function connectUser(user = 'me@example.com', refresh = 'rt1') { await vaultFor(user).ctx.storage.put('refresh', refresh); }
// Connects OneDrive (Microsoft account `acct`) for a person; active: make it where their notes go.
export async function connectOneDrive(user = 'me@example.com', acct = 'M', active = false) {
  const st = vaultFor(user).ctx.storage;
  await st.put('refresh:onedrive', `ms-rt-${acct}-1`);
  if (active) await st.put('active', 'onedrive');
}
export const env = {
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', ROOT_FOLDER_NAME: 'Notes',
  MS_CLIENT_ID: 'ms-cid', MS_CLIENT_SECRET: 'ms-sec',
  CF_VERSION_METADATA: { id: '7f3c9a21-4b6e-4d0a-9c2f-1e8b5d3a6c40', tag: '', timestamp: '2026-11-29T08:41:12.000Z' },
  VAULT: {
    idFromName: name => name,
    // Like a real stub: every call goes through a promise, and is counted.
    // Like a real stub: every call goes through a promise and is counted, and the names Cloudflare's
    // stub keeps for itself (fetch, connect) don't reach the object's own methods.
    get: name => new Proxy({}, { get: (_, m) => {
      if (m === 'connect') return () => { throw new TypeError("Failed to execute 'connect' on 'Fetcher': parameter 2 is not of type 'SocketOptions'."); };
      if (m === 'fetch') return () => Promise.resolve(new Response('Durable Object has no fetch handler', { status: 500 }));
      return (...args) => { vaultCalls.n++; return Promise.resolve().then(() => vaultFor(name)[m](...args)); };
    } })
  },
  ASSETS: {
    async fetch(req) {
      let p = new URL(req.url).pathname;
      if (p === '/') p = '/index.html';
      const file = path.join(PUBLIC, p);
      if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('nf', { status: 404 });
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
      return new Response(fs.readFileSync(file), { headers: { 'content-type': types[path.extname(file)] || 'application/octet-stream' } });
    }
  }
};
export const pendingJobs = [];
export const ctx = { waitUntil: p => { pendingJobs.push(p.catch(e => console.error('waitUntil', e))); } };
export async function drain() { while (pendingJobs.length) await pendingJobs.shift(); }

export function serve(port, { withAccess = true } = {}) {
  return new Promise(res => {
    const s = http.createServer(async (nreq, nres) => {
      const chunks = [];
      for await (const c of nreq) chunks.push(c);
      const headers = new Headers();
      for (const [k, v] of Object.entries(nreq.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      // Tests only: a "test_user" cookie picks who Access says is signed in.
      const who = (/(?:^|;\s*)test_user=([^;]+)/.exec(headers.get('cookie') || '') || [])[1];
      if (withAccess) headers.set('cf-access-jwt-assertion', await accessJwt(who ? { email: decodeURIComponent(who) } : {}));
      if (nreq.url.startsWith('/test/connect?')) {
        const q = new URL(nreq.url, 'http://x').searchParams;
        if (q.get('onedrive')) await connectOneDrive(q.get('user') || 'me@example.com', q.get('onedrive'), q.get('active') === '1');
        else await connectUser(q.get('user'), q.get('refresh'));
        nres.writeHead(200); nres.end('ok'); return;
      }
      const body = ['GET', 'HEAD'].includes(nreq.method) ? undefined : Buffer.concat(chunks);
      const r = await worker.fetch(new Request(`http://localhost:${port}${nreq.url}`, { method: nreq.method, headers, body }), env, ctx);
      const h = {};
      r.headers.forEach((v, k) => { h[k] = v; });
      nres.writeHead(r.status, h);
      nres.end(Buffer.from(await r.arrayBuffer()));
    });
    s.listen(port, () => res(s));
  });
}
