// Klad — Cloudflare Worker
// Serves the app and a small API that stores notebooks in Google Drive.
// Every /api and /auth request must carry a valid Cloudflare Access token. Each person (by the email
// on their Access login) connects their own Google Drive; their sign-in is kept in their own
// Durable Object (UserVault, below), so people never see each other's notes.

import { DurableObject } from 'cloudflare:workers';
// The version number lives in package.json (see VERSIONING.md).
import pkg from '../package.json' with { type: 'json' };

const MANIFEST = '_notebook.json';
const LABEL = { google: 'Google Drive' };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (!path.startsWith('/api/') && !path.startsWith('/auth/')) return env.ASSETS.fetch(request);

    let identity;
    try {
      identity = await verifyAccess(request, env);
    } catch (e) {
      console.warn(`403 ${request.method} ${path}: Cloudflare Access check failed: ${e.message || e}`);
      return json({ error: 'Not authorised by Cloudflare Access', detail: String(e.message || e) }, 403);
    }

    try {
      const m = path.match(/^\/auth\/google\/(start|callback|disconnect)$/);
      if (m) {
        const p = 'google', action = m[1];
        if (!configured(env, p)) throw new HttpError(400, 'Google Drive isn\'t set up on this Worker');
        // `return await`, so any error is caught below and reported, not left to Cloudflare's error page.
        if (action === 'start') return await startAuth(p, url, env);
        if (action === 'callback') return await finishAuth(p, request, url, env, identity.user);
        if (action === 'disconnect' && request.method === 'POST') {
          await vault(env, identity.user).signOut();
          forget(identity.user);
          return json({ ok: true });
        }
      }
      return await api(request, url, env, identity);
    } catch (e) {
      if (e instanceof HttpError) {
        // Shows up in `npx wrangler tail`, so problems are easy to spot.
        console.warn(`${e.status} ${request.method} ${path}: ${e.message}${e.extra && e.extra.detail ? ' | ' + e.extra.detail : ''}`);
        return json({ error: e.message, ...e.extra }, e.status);
      }
      console.error(e);
      return json({ error: 'Server error', detail: String(e.message || e) }, 500);
    }
  }
};

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
}

/* ---------------- Cloudflare Access ---------------- */

let certCache = { at: 0, keys: [] };

async function verifyAccess(request, env) {
  if (env.ALLOW_WITHOUT_ACCESS === 'true') return { email: 'local-dev', user: 'local-dev' };
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) throw new Error('ACCESS_TEAM_DOMAIN and ACCESS_AUD are not set');

  const token = request.headers.get('Cf-Access-Jwt-Assertion') || cookie(request, 'CF_Authorization');
  if (!token) throw new Error('missing token');
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw new Error('malformed token');
  const header = JSON.parse(b64urlText(h));
  const payload = JSON.parse(b64urlText(p));

  const team = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (Date.now() - certCache.at > 3600_000 || !certCache.keys.find(k => k.kid === header.kid)) {
    const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!res.ok) throw new Error('could not fetch Access certs');
    certCache = { at: Date.now(), keys: (await res.json()).keys || [] };
  }
  const jwk = certCache.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error('unknown signing key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('bad signature');

  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) throw new Error('wrong audience');
  if (payload.iss !== `https://${team}`) throw new Error('wrong issuer');
  if (payload.exp * 1000 < Date.now()) throw new Error('token expired');
  // Each person's notes belong to their Access identity: the email, or for service tokens the client id.
  const user = String(payload.email || payload.common_name || payload.sub || '').trim().toLowerCase();
  if (!user) throw new Error('no identity in token');
  return { email: payload.email || user, user };
}

function cookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  const m = raw.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function b64urlBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64urlText(s) { return new TextDecoder().decode(b64urlBytes(s)); }


/* ---------------- Google sign-in (one-time, stored refresh token) ---------------- */

function configured(env) { return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET); }

function oauth(p, env) {
  return {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    clientId: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET,
    scope: 'https://www.googleapis.com/auth/drive.file',
    // No include_granted_scopes: if this Google client ID was ever used for another app, Klad's sign-in
    // would otherwise pick up that app's permissions too. Klad only ever needs drive.file.
    extra: { access_type: 'offline', prompt: 'consent' }
  };
}

function redirectUri(p, url, env) {
  const origin = env.PUBLIC_ORIGIN ? env.PUBLIC_ORIGIN.replace(/\/$/, '') : url.origin;
  return `${origin}/auth/${p}/callback`;
}

function startAuth(p, url, env) {
  const o = oauth(p, env);
  const state = crypto.randomUUID();
  const q = new URLSearchParams({ client_id: o.clientId, redirect_uri: redirectUri(p, url, env), response_type: 'code', scope: o.scope, state, ...o.extra });
  return new Response(null, {
    status: 302,
    headers: {
      location: `${o.authUrl}?${q}`,
      'set-cookie': `klad_state=${state}; Path=/auth/${p}; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
    }
  });
}

async function finishAuth(p, request, url, env, user) {
  const state = url.searchParams.get('state');
  if (!state || state !== cookie(request, 'klad_state')) return new Response('Sign-in expired. Go back and try again.', { status: 400 });
  const code = url.searchParams.get('code');
  if (!code) return new Response(`${LABEL[p]} did not return a sign-in code: ` + (url.searchParams.get('error_description') || url.searchParams.get('error') || 'unknown'), { status: 400 });
  const o = oauth(p, env);
  const res = await fetch(o.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: o.clientId, client_secret: o.secret, redirect_uri: redirectUri(p, url, env), grant_type: 'authorization_code' })
  });
  const tok = await res.json();
  if (!res.ok || !tok.refresh_token) {
    return new Response(`${LABEL[p]} sign-in failed: ` + (tok.error_description || tok.error || 'no refresh token returned'), { status: 400 });
  }
  await vault(env, user).signIn(tok.refresh_token, tok.access_token, tok.expires_in);
  forget(user);
  return new Response(null, {
    status: 302,
    headers: { location: `/?connected=${p}`, 'set-cookie': `klad_state=; Path=/auth/${p}; Max-Age=0; Secure; HttpOnly` }
  });
}

/* ---------------- Each person's sign-in: a Durable Object ----------------
   One UserVault per person, named after their Access identity. It keeps their Google refresh token
   and their Notes folder id, and hands out short-lived access tokens, refreshing them with Google
   at most once at a time. The Worker remembers each access token in memory while it's valid, so
   the vault is only asked about once an hour per person (or when a fresh Worker starts). */

export class UserVault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.access = null;    // { token, exp }
    this.refreshing = null;
  }

  // (Not named connect/fetch: those names belong to Cloudflare's own Durable Object stub.)
  async signIn(refresh, accessToken, expiresIn) {
    await this.ctx.storage.put({ refresh, connectedAt: Date.now() });
    await this.ctx.storage.delete('root');
    this.access = accessToken ? { token: accessToken, exp: Date.now() + (Number(expiresIn || 3600) - 120) * 1000 } : null;
  }

  async signOut() {
    await this.ctx.storage.deleteAll();
    this.access = null;
  }

  async connected() { return !!(await this.ctx.storage.get('refresh')); }

  // { token, exp } or { error: 'not_connected' }. force: the last token was refused by Google.
  async token(force = false) {
    if (!force && this.access && this.access.exp > Date.now()) return this.access;
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      const refresh = await this.ctx.storage.get('refresh');
      if (!refresh) return { error: 'not_connected' };
      const o = oauth('google', this.env);
      const res = await fetch(o.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: o.clientId, client_secret: o.secret, refresh_token: refresh, grant_type: 'refresh_token' })
      });
      const tok = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Google cancelled the sign-in (revoked, password change, or 6 months unused): connect again.
        if (tok.error === 'invalid_grant') { await this.ctx.storage.delete('refresh'); this.access = null; }
        return { error: 'not_connected' };
      }
      this.access = { token: tok.access_token, exp: Date.now() + (Number(tok.expires_in || 3600) - 120) * 1000 };
      return this.access;
    })().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  async getRoot() { return (await this.ctx.storage.get('root')) || null; }
  async setRoot(id) { await this.ctx.storage.put('root', id); }
}

const vault = (env, user) => env.VAULT.get(env.VAULT.idFromName(user));

// Per person, while this Worker instance lives.
const memTokens = new Map(); // user -> { token, exp }
const memRoots = new Map();  // user -> Notes folder id
function forget(user) { memTokens.delete(user); memRoots.delete(user); }

async function isConnected(env, user) { return configured(env) && vault(env, user).connected(); }

async function accessToken(env, user, force = false) {
  const mem = memTokens.get(user);
  if (!force && mem && mem.exp > Date.now()) return mem.token;
  const t = await vault(env, user).token(force);
  if (t.error) {
    memTokens.delete(user);
    throw new HttpError(401, `${LABEL.google} isn’t connected`, { code: 'not_connected', provider: 'google' });
  }
  memTokens.set(user, t);
  return t.token;
}

async function authedFetch(env, user, url, opts = {}) {
  const go = token => fetch(url, { ...opts, headers: { authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  let res = await go(await accessToken(env, user));
  // A token Google no longer accepts: get a fresh one and try once more (safe: the body is a string).
  if (res.status === 401 && (opts.body == null || typeof opts.body === 'string')) res = await go(await accessToken(env, user, true));
  return res;
}

async function failed(res, label) {
  const text = await res.text();
  return new HttpError(res.status === 404 ? 404 : 502, `${label} error ${res.status}`, { detail: text.slice(0, 500) });
}

/* ---------------- Google Drive ---------------- */

const GDRIVE = 'https://www.googleapis.com/drive/v3';
const GUPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const GFOLDER = 'application/vnd.google-apps.folder';
// Page versions use the content checksum. Drive's own "version" number also goes up when Google
// changes things behind the scenes (previews, indexing), which looked like edits from another device.
const FILE_VER = 'md5Checksum,headRevisionId';
const ver = f => f.md5Checksum || f.headRevisionId || String(f.version || '');
const gq = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

class GoogleDrive {
  constructor(env, user) { this.env = env; this.user = user; this.p = 'google'; }

  async req(path, opts = {}, base = GDRIVE) {
    const res = await authedFetch(this.env, this.user, base + path, opts);
    if (!res.ok) throw await failed(res, 'Google Drive');
    return res;
  }
  async j(path, opts, base) { return (await this.req(path, opts, base)).json(); }
  jsonBody(method, body) { return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }; }

  async list(q, fields) {
    const out = [];
    let pageToken;
    do {
      const r = await this.j('/files?' + new URLSearchParams({ q, fields: `nextPageToken, files(${fields})`, pageSize: '500', ...(pageToken ? { pageToken } : {}) }));
      out.push(...(r.files || []));
      pageToken = r.nextPageToken;
    } while (pageToken);
    return out;
  }

  // The top-level "Notes" folder is found by searching Drive (oldest one wins). If more than one
  // ever gets created, for example by two first requests at once, their notebooks are moved into
  // the oldest and the empty copies go to the bin.
  async root() {
    if (memRoots.has(this.user)) return memRoots.get(this.user);
    const env = this.env;
    const name = env.ROOT_FOLDER_NAME || 'Notes';
    const found = (await this.list(`name = ${gq(name)} and mimeType = '${GFOLDER}' and 'root' in parents and trashed = false`, 'id,createdTime'))
      .sort((a, b) => String(a.createdTime).localeCompare(String(b.createdTime)));
    let id = null;
    if (found.length) {
      id = found[0].id;
      if (found.length > 1) await this.mergeRoots(id, found.slice(1).map(f => f.id));
    } else {
      // Drive search can lag a few seconds behind a newly made folder: check the one we made last.
      const hint = await vault(env, this.user).getRoot();
      if (hint) {
        try { const m = await this.j(`/files/${hint}?fields=id,trashed`); if (!m.trashed) id = m.id; } catch { /* gone */ }
      }
      if (!id) {
        id = (await this.j('/files?fields=id', this.jsonBody('POST', { name, mimeType: GFOLDER, parents: ['root'] }))).id;
        await vault(env, this.user).setRoot(id);
      }
    }
    memRoots.set(this.user, id);
    return id;
  }

  async mergeRoots(keep, extras) {
    let moved = 0;
    for (const dup of extras) {
      const kids = await this.list(`${gq(dup)} in parents and trashed = false`, 'id');
      for (const k of kids) {
        if (moved++ >= 25) return; // a few per request; the rest move on the next one
        await this.j(`/files/${k.id}?addParents=${encodeURIComponent(keep)}&removeParents=${encodeURIComponent(dup)}&fields=id`, this.jsonBody('PATCH', {}));
      }
      await this.trash(dup);
    }
  }


  async listNotebooks() {
    const root = await this.root();
    const files = await this.list(`${gq(root)} in parents and mimeType = '${GFOLDER}' and trashed = false`, 'id,name,createdTime,modifiedTime,appProperties');
    return files.map(f => {
      const ap = f.appProperties || {};
      return { id: f.id, name: f.name, pages: Number(ap.pages || 0), created: f.createdTime || '', updated: ap.updated || f.modifiedTime, spine: ap.spine || '', ...(ap.kind ? { kind: ap.kind } : {}) };
    });
  }

  async createNotebook(name, manifest) {
    const root = await this.root();
    const folder = await this.j('/files?fields=id,name', this.jsonBody('POST', {
      name, mimeType: GFOLDER, parents: [root],
      appProperties: { pages: String(manifest.pages.length), updated: new Date().toISOString(), spine: manifest.spine || '', ...(manifest.kind ? { kind: manifest.kind } : {}) }
    }));
    const manifestId = await this.writeFile(folder.id, MANIFEST, JSON.stringify(manifest, null, 1), 'application/json');
    return { id: folder.id, name: folder.name, manifestId: manifestId.id };
  }

  async folderMeta(id) {
    const m = await this.j(`/files/${id}?fields=id,name,trashed`);
    if (m.trashed) throw new HttpError(404, 'Notebook was deleted');
    return { id: m.id, name: m.name };
  }

  // A notebook's pages, plus its sections (subfolders, one level deep) and their pages.
  async getNotebook(id) {
    const meta = await this.folderMeta(id);
    const files = await this.list(`${gq(id)} in parents and trashed = false`, `id,name,mimeType,${FILE_VER}`);
    const mf = files.find(f => f.name === MANIFEST);
    let manifest = { v: 1, lineSpacing: 'narrow', pages: [] };
    if (mf) { try { manifest = await (await this.req(`/files/${mf.id}?alt=media`)).json(); } catch { /* keep default */ } }
    const isPage = f => f.name !== MANIFEST && f.mimeType === 'image/svg+xml';
    const sections = files.filter(f => f.mimeType === GFOLDER).map(f => ({ id: f.id, name: f.name }));
    const pages = files.filter(isPage).map(f => ({ id: f.id, name: f.name, version: ver(f), section: null }));
    // All sections' pages in a few searches rather than one per section.
    for (let i = 0; i < sections.length; i += 30) {
      const batch = sections.slice(i, i + 30);
      const q = `(${batch.map(s => `${gq(s.id)} in parents`).join(' or ')}) and mimeType = 'image/svg+xml' and trashed = false`;
      for (const f of await this.list(q, `id,name,mimeType,parents,${FILE_VER}`)) {
        const sec = batch.find(s => (f.parents || []).includes(s.id));
        if (sec) pages.push({ id: f.id, name: f.name, version: ver(f), section: sec.id });
      }
    }
    return { id: meta.id, name: meta.name, manifest, manifestId: mf ? mf.id : null, files: pages, sections };
  }

  async sectionIn(nbId, sid) {
    const m = await this.j(`/files/${sid}?fields=id,name,parents,mimeType,trashed`);
    if (m.trashed || m.mimeType !== GFOLDER || !(m.parents || []).includes(nbId)) throw new HttpError(404, 'Section not found');
    return m;
  }

  async createSection(nbId, name) {
    await this.folderMeta(nbId);
    return this.j('/files?fields=id,name', this.jsonBody('POST', { name, mimeType: GFOLDER, parents: [nbId] }));
  }

  // Moves a page into a section of its notebook, or back to the notebook itself (section null).
  async movePage(id, nbId, sid) {
    const meta = await this.pageMeta(id);
    const target = sid ? (await this.sectionIn(nbId, sid)).id : nbId;
    if (meta.parent !== target) {
      await this.j(`/files/${id}?addParents=${encodeURIComponent(target)}&removeParents=${encodeURIComponent(meta.parent)}&fields=id`, this.jsonBody('PATCH', {}));
    }
    return { section: sid || null };
  }

  // Deletes a section. With keep, its pages first move up to the notebook (a batch per request).
  async deleteSection(sid, nbId) {
    if (nbId) {
      await this.sectionIn(nbId, sid);
      const kids = await this.list(`${gq(sid)} in parents and trashed = false`, 'id');
      for (const k of kids.slice(0, 40)) {
        await this.j(`/files/${k.id}?addParents=${encodeURIComponent(nbId)}&removeParents=${encodeURIComponent(sid)}&fields=id`, this.jsonBody('PATCH', {}));
      }
      if (kids.length > 40) return { more: true };
    }
    await this.trash(sid);
    return { ok: true };
  }

  async rename(id, { name, spine }) {
    const patch = {};
    if (name) patch.name = name;
    if (spine) patch.appProperties = { spine };
    await this.j(`/files/${id}?fields=id`, this.jsonBody('PATCH', patch));
  }

  async trash(id) {
    try { await this.j(`/files/${id}?fields=id`, this.jsonBody('PATCH', { trashed: true })); } catch (e) { if (e.status !== 404) throw e; }
  }

  async writeFile(parent, name, body, mime) {
    const made = await this.j('/files?fields=id', this.jsonBody('POST', { name, parents: [parent], mimeType: mime }));
    return this.upload(made.id, body, mime);
  }
  async upload(id, body, mime) {
    const f = await this.j(`/files/${encodeURIComponent(id)}?uploadType=media&fields=id,name,${FILE_VER}`, { method: 'PATCH', headers: { 'content-type': mime }, body }, GUPLOAD);
    return { id: f.id, name: f.name, version: ver(f) };
  }

  async putManifest(nbId, manifest, manifestId) {
    const text = JSON.stringify(manifest, null, 1);
    if (!manifestId) {
      const found = await this.list(`${gq(nbId)} in parents and name = ${gq(MANIFEST)} and trashed = false`, 'id');
      manifestId = found.length ? found[0].id : null;
    }
    if (manifestId) await this.upload(manifestId, text, 'application/json');
    else manifestId = (await this.writeFile(nbId, MANIFEST, text, 'application/json')).id;
    await this.j(`/files/${nbId}?fields=id`, this.jsonBody('PATCH', {
      appProperties: { pages: String((manifest.pages || []).length), updated: new Date().toISOString() } // the cover colour is set only on its own (PATCH)
    }));
    return manifestId;
  }

  async createPage(nbId, name, body, sid) {
    const parent = sid ? (await this.sectionIn(nbId, sid)).id : nbId;
    return { ...(await this.writeFile(parent, name, body, 'image/svg+xml')), section: sid || null };
  }

  async pageMeta(id) {
    const m = await this.j(`/files/${id}?fields=trashed,name,parents,${FILE_VER}`);
    if (m.trashed) throw new HttpError(404, 'Page was deleted');
    return { version: ver(m), name: m.name, parent: (m.parents || [])[0] };
  }

  async getPage(id) {
    const meta = await this.pageMeta(id);
    const res = await this.req(`/files/${id}?alt=media`);
    return { body: res.body, version: meta.version };
  }

  async putPage(id, body, base) {
    const meta = await this.pageMeta(id);
    // Devices that saved with an older Klad hold plain version numbers: skip the check once for those.
    if (base && !/^\d+$/.test(base) && base !== meta.version) throw new HttpError(409, 'Page changed on another device', { version: meta.version });
    const f = await this.upload(id, body, 'image/svg+xml');
    return { version: f.version, name: meta.name, parent: meta.parent };
  }
}

/* ---------------- API ---------------- */

function checkId(id) {
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(id)) throw new HttpError(400, 'Bad id');
  return id;
}

// A Google Font's file, for typed text. Google sends TrueType files to simple clients, which the
// app can both show and draw into PDFs. Kept in Cloudflare's cache, so Google is asked rarely.
async function googleFont(family) {
  if (!/^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/.test(family) || /  | $/.test(family)) throw new HttpError(400, 'Bad font name');
  const cache = caches.default;
  const key = new Request('https://klad-fonts.internal/' + encodeURIComponent(family));
  const hit = await cache.match(key);
  if (hit) return hit;
  const cssRes = await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}`, { headers: { 'user-agent': 'Mozilla/4.0' } });
  if (cssRes.status === 400 || cssRes.status === 404) throw new HttpError(404, 'No Google Font by that name');
  if (!cssRes.ok) throw new HttpError(502, 'Google Fonts didn’t answer');
  const css = await cssRes.text();
  const src = /url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/.exec(css);
  if (!src) throw new HttpError(404, 'No Google Font by that name');
  const fontRes = await fetch(src[1]);
  if (!fontRes.ok) throw new HttpError(502, 'Couldn’t fetch the font');
  const res = new Response(fontRes.body, {
    headers: { 'content-type': fontRes.headers.get('content-type') || 'font/ttf', 'cache-control': 'private, max-age=2592000' }
  });
  await cache.put(key, new Response(res.clone().body, { headers: { 'content-type': res.headers.get('content-type'), 'cache-control': 'public, max-age=2592000' } }));
  return res;
}

async function api(request, url, env, identity) {
  const m = request.method;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

  if (url.pathname === '/api/status') {
    return json({
      user: identity.email,
      connected: await isConnected(env, identity.user),
      available: configured(env),
      rootName: env.ROOT_FOLDER_NAME || 'Notes',
      // Optional (wrangler.jsonc vars): where Klad's source code is published, shown in About Klad.
      sourceUrl: /^https:\/\/[^\s"<>]+$/.test(env.SOURCE_URL || '') ? env.SOURCE_URL : '',
      // The deployed version, from Cloudflare's version metadata binding (id as listed under Deployments).
      appVersion: pkg.version,
      version: env.CF_VERSION_METADATA ? { id: env.CF_VERSION_METADATA.id || '', created: env.CF_VERSION_METADATA.timestamp || '' } : null
    });
  }

  if (url.pathname === '/api/font' && m === 'GET') return googleFont(url.searchParams.get('family') || '');

  const P = new GoogleDrive(env, identity.user);

  // /api/notebooks
  if (parts[1] === 'notebooks' && parts.length === 2) {
    if (m === 'GET') return json(await P.listNotebooks());
    if (m === 'POST') {
      const body = await request.json();
      if (body.kind === 'postits') {
        // The post-it board is a folder like a notebook, marked so it isn't listed as one. Only one is made.
        const found = (await P.listNotebooks()).find(n => n.kind === 'postits');
        if (found) return json({ id: found.id, name: found.name });
        const made = await P.createNotebook('Post-its', { v: 2, kind: 'postits', items: [], sections: {}, pages: [] });
        return json({ id: made.id, name: made.name });
      }
      const name = String(body.name || 'Untitled').slice(0, 120);
      const spine = /^#[0-9A-Fa-f]{6}$/.test(body.spine || '') ? body.spine : '#34394F';
      const manifest = { v: 1, lineSpacing: body.lineSpacing === 'wide' ? 'wide' : 'narrow', spine, pages: [] };
      const made = await P.createNotebook(name, manifest);
      return json({ id: made.id, name: made.name, manifest, manifestId: made.manifestId, files: [] });
    }
  }

  // /api/notebooks/:id[/manifest|/pages]
  if (parts[1] === 'notebooks' && parts.length >= 3) {
    const id = checkId(parts[2]);
    const sub = parts[3];

    if (!sub && m === 'GET') return json(await P.getNotebook(id));
    if (!sub && m === 'PATCH') {
      const body = await request.json();
      const patch = {};
      if (body.name) patch.name = String(body.name).slice(0, 120);
      if (/^#[0-9A-Fa-f]{6}$/.test(body.spine || '')) patch.spine = body.spine;
      await P.rename(id, patch);
      return json({ ok: true });
    }
    if (!sub && m === 'DELETE') {
      await P.trash(id);
      return json({ ok: true });
    }
    if (sub === 'manifest' && m === 'PUT') {
      const body = await request.json();
      const manifest = body.manifest || {};
      if (JSON.stringify(manifest).length > 200_000) throw new HttpError(413, 'Manifest too large');
      const manifestId = await P.putManifest(id, manifest, body.manifestId ? checkId(body.manifestId) : null);
      return json({ manifestId });
    }
    if (sub === 'pages' && m === 'POST') {
      const name = (url.searchParams.get('name') || 'Page.svg').replace(/[\\/:*?"<>|]/g, '-').slice(0, 150);
      const svg = await request.arrayBuffer();
      if (svg.byteLength > 20_000_000) throw new HttpError(413, 'Page too large');
      const sid = url.searchParams.get('section');
      const f = await P.createPage(id, name, svg, sid ? checkId(sid) : null);
      return json({ id: f.id, name: f.name, version: f.version, section: f.section });
    }
    if (sub === 'sections' && m === 'POST') {
      const body = await request.json();
      const f = await P.createSection(id, String(body.name || 'Section').slice(0, 120));
      return json({ id: f.id, name: f.name });
    }
  }

  // /api/sections/:id
  if (parts[1] === 'sections' && parts.length === 3) {
    const id = checkId(parts[2]);
    if (m === 'PATCH') {
      const body = await request.json();
      if (!body.name) throw new HttpError(400, 'Name needed');
      await P.rename(id, { name: String(body.name).slice(0, 120) });
      return json({ ok: true });
    }
    if (m === 'DELETE') {
      const nb = url.searchParams.get('keep') ? checkId(url.searchParams.get('notebook') || '') : null;
      return json(await P.deleteSection(id, nb));
    }
  }

  // /api/pages/:id
  if (parts[1] === 'pages' && parts.length === 3) {
    const id = checkId(parts[2]);
    if (m === 'GET') {
      const page = await P.getPage(id);
      return new Response(page.body, { headers: { 'content-type': 'image/svg+xml', 'x-version': page.version, 'cache-control': 'no-store' } });
    }
    if (m === 'PUT') {
      const svg = await request.arrayBuffer();
      if (svg.byteLength > 20_000_000) throw new HttpError(413, 'Page too large');
      const r = await P.putPage(id, svg, request.headers.get('x-base-version'));
      return json({ version: r.version });
    }
    if (m === 'PATCH') {
      const body = await request.json();
      const sid = body.section ? checkId(body.section) : null;
      return json(await P.movePage(id, checkId(body.notebook || ''), sid));
    }
    if (m === 'DELETE') {
      await P.trash(id);
      return json({ ok: true });
    }
  }

  throw new HttpError(404, 'Not found');
}
