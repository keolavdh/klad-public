// Klad — Cloudflare Worker
// Serves the app and a small API that stores notebooks in Google Drive or OneDrive.
// Every /api and /auth request must carry a valid Cloudflare Access token. Each person (by the email
// on their Access login) connects their own Google Drive or OneDrive (or both, to copy notes across);
// their sign-ins are kept in their own Durable Object (UserVault, below), so people never see each
// other's notes.

import { DurableObject } from 'cloudflare:workers';
// The version number lives in package.json (see VERSIONING.md).
import pkg from '../package.json' with { type: 'json' };

const MANIFEST = '_notebook.json';
const LABEL = { google: 'Google Drive', onedrive: 'OneDrive' };
const PROVIDERS = ['google', 'onedrive'];
const isProvider = p => PROVIDERS.includes(p);
const otherOf = p => (p === 'google' ? 'onedrive' : 'google');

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
      const m = path.match(/^\/auth\/(google|onedrive)\/(start|callback|disconnect)$/);
      if (m) {
        const p = m[1], action = m[2];
        if (!configured(env, p)) throw new HttpError(400, `${LABEL[p]} isn't set up on this Worker`);
        // `return await`, so any error is caught below and reported, not left to Cloudflare's error page.
        if (action === 'start') return await startAuth(p, url, env);
        if (action === 'callback') return await finishAuth(p, request, url, env, identity.user);
        if (action === 'disconnect' && request.method === 'POST') {
          await vault(env, identity.user).signOut(p);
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


/* ---------------- Google and Microsoft sign-in (one-time, stored refresh token) ---------------- */

function configured(env, p = 'google') {
  if (p === 'onedrive') return !!(env.MS_CLIENT_ID && env.MS_CLIENT_SECRET);
  return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function oauth(p, env) {
  if (p === 'onedrive') {
    // "common": personal Microsoft accounts and work or school ones. Files.ReadWrite.AppFolder only
    // reaches Klad's own folder in OneDrive (Apps › Klad).
    const tenant = env.MS_TENANT || 'common';
    return {
      authUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      clientId: env.MS_CLIENT_ID, secret: env.MS_CLIENT_SECRET,
      scope: 'Files.ReadWrite.AppFolder offline_access',
      extra: { prompt: 'select_account', response_mode: 'query' }
    };
  }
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
    body: new URLSearchParams({ code, client_id: o.clientId, client_secret: o.secret, redirect_uri: redirectUri(p, url, env), grant_type: 'authorization_code', ...(p === 'onedrive' ? { scope: o.scope } : {}) })
  });
  const tok = await res.json();
  if (!res.ok || !tok.refresh_token) {
    return new Response(`${LABEL[p]} sign-in failed: ` + (tok.error_description || tok.error || 'no refresh token returned'), { status: 400 });
  }
  await vault(env, user).signIn(p, tok.refresh_token, tok.access_token, tok.expires_in);
  forget(user);
  return new Response(null, {
    status: 302,
    headers: { location: `/?connected=${p}`, 'set-cookie': `klad_state=; Path=/auth/${p}; Max-Age=0; Secure; HttpOnly` }
  });
}

/* ---------------- Each person's sign-ins: a Durable Object ----------------
   One UserVault per person, named after their Access identity. For each service they've connected
   (Google Drive, OneDrive) it keeps the refresh token and their notes folder id, and hands out
   short-lived access tokens, refreshing them at most once at a time. It also remembers which service
   their notes live in ("active"). The Worker remembers each access token in memory while it's valid,
   so the vault is only asked about once an hour per person (or when a fresh Worker starts). */

// Google's keys keep the names they had before OneDrive was added.
const KEY = (p, k) => (p === 'google' ? k : `${k}:${p}`);

export class UserVault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.access = {};      // provider -> { token, exp }
    this.refreshing = {};  // provider -> promise
  }

  // (Not named connect/fetch: those names belong to Cloudflare's own Durable Object stub.)
  async signIn(p, refresh, accessToken, expiresIn) {
    await this.ctx.storage.put({ [KEY(p, 'refresh')]: refresh, [KEY(p, 'connectedAt')]: Date.now() });
    await this.ctx.storage.delete(KEY(p, 'root'));
    this.access[p] = accessToken ? { token: accessToken, exp: Date.now() + (Number(expiresIn || 3600) - 120) * 1000 } : null;
    // The first service connected is where notes go; connecting the other (to copy across) doesn't switch.
    const st = await this.status();
    await this.ctx.storage.put('active', st[st.active] ? st.active : p);
  }

  // Disconnects one service (or everything, with none given).
  async signOut(p) {
    if (!p) { await this.ctx.storage.deleteAll(); this.access = {}; return; }
    for (const k of ['refresh', 'connectedAt', 'root']) await this.ctx.storage.delete(KEY(p, k));
    this.access[p] = null;
    const st = await this.status();
    if (st.active === p && st[otherOf(p)]) await this.ctx.storage.put('active', otherOf(p));
  }

  // { google, onedrive: connected?, active: where notes live }
  async status() {
    const google = !!(await this.ctx.storage.get(KEY('google', 'refresh')));
    const onedrive = !!(await this.ctx.storage.get(KEY('onedrive', 'refresh')));
    const stored = await this.ctx.storage.get('active');
    const active = isProvider(stored) ? stored : onedrive && !google ? 'onedrive' : 'google';
    return { google, onedrive, active };
  }
  async connected() { const st = await this.status(); return st[st.active]; }
  async setActive(p) {
    if (!isProvider(p)) throw new Error('unknown service');
    if (!(await this.status())[p]) throw new Error('not connected');
    await this.ctx.storage.put('active', p);
  }

  // { token, exp } or { error: 'not_connected' }. force: the last token was refused.
  async token(p = 'google', force = false) {
    const a = this.access[p];
    if (!force && a && a.exp > Date.now()) return a;
    if (this.refreshing[p]) return this.refreshing[p];
    this.refreshing[p] = (async () => {
      const refresh = await this.ctx.storage.get(KEY(p, 'refresh'));
      if (!refresh) return { error: 'not_connected' };
      const o = oauth(p, this.env);
      const res = await fetch(o.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: o.clientId, client_secret: o.secret, refresh_token: refresh, grant_type: 'refresh_token', ...(p === 'onedrive' ? { scope: o.scope } : {}) })
      });
      const tok = await res.json().catch(() => ({}));
      if (!res.ok) {
        // The sign-in was cancelled (revoked, password change, or long unused): connect again.
        if (tok.error === 'invalid_grant') { await this.ctx.storage.delete(KEY(p, 'refresh')); this.access[p] = null; }
        return { error: 'not_connected' };
      }
      // Microsoft hands out a new refresh token each time; keep the newest.
      if (tok.refresh_token && tok.refresh_token !== refresh) await this.ctx.storage.put(KEY(p, 'refresh'), tok.refresh_token);
      this.access[p] = { token: tok.access_token, exp: Date.now() + (Number(tok.expires_in || 3600) - 120) * 1000 };
      return this.access[p];
    })().finally(() => { this.refreshing[p] = null; });
    return this.refreshing[p];
  }

  async getRoot(p = 'google') { return (await this.ctx.storage.get(KEY(p, 'root'))) || null; }
  async setRoot(p, id) { await this.ctx.storage.put(KEY(p, 'root'), id); }
}

const vault = (env, user) => env.VAULT.get(env.VAULT.idFromName(user));

// Per person (and service), while this Worker instance lives.
const memTokens = new Map(); // user|provider -> { token, exp }
const memRoots = new Map();  // user|provider -> notes folder id
const memActive = new Map(); // user -> service their notes are in
function forget(user) {
  for (const p of PROVIDERS) { memTokens.delete(user + '|' + p); memRoots.delete(user + '|' + p); }
  memActive.delete(user);
}

async function activeProvider(env, user) {
  if (memActive.has(user)) return memActive.get(user);
  const st = await vault(env, user).status();
  memActive.set(user, st.active);
  return st.active;
}

async function accessToken(env, user, p, force = false) {
  const k = user + '|' + p;
  const mem = memTokens.get(k);
  if (!force && mem && mem.exp > Date.now()) return mem.token;
  const t = await vault(env, user).token(p, force);
  if (t.error) {
    memTokens.delete(k);
    throw new HttpError(401, `${LABEL[p]} isn’t connected`, { code: 'not_connected', provider: p });
  }
  memTokens.set(k, t);
  return t.token;
}

async function authedFetch(env, user, p, url, opts = {}) {
  const go = token => fetch(url, { ...opts, headers: { authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  let res = await go(await accessToken(env, user, p));
  // A token no longer accepted: get a fresh one and try once more (safe: the body is a string or none).
  if (res.status === 401 && (opts.body == null || typeof opts.body === 'string')) res = await go(await accessToken(env, user, p, true));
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
    const res = await authedFetch(this.env, this.user, 'google', base + path, opts);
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
    const mk = this.user + '|google';
    if (memRoots.has(mk)) return memRoots.get(mk);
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
      const hint = await vault(env, this.user).getRoot('google');
      if (hint) {
        try { const m = await this.j(`/files/${hint}?fields=id,trashed`); if (!m.trashed) id = m.id; } catch { /* gone */ }
      }
      if (!id) {
        id = (await this.j('/files?fields=id', this.jsonBody('POST', { name, mimeType: GFOLDER, parents: ['root'] }))).id;
        await vault(env, this.user).setRoot('google', id);
      }
    }
    memRoots.set(mk, id);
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

  // name: the note's file name, when its title changed (renamed in the same save).
  async putPage(id, body, base, name = null) {
    const meta = await this.pageMeta(id);
    // Devices that saved with an older Klad hold plain version numbers: skip the check once for those.
    if (base && !/^\d+$/.test(base) && base !== meta.version) throw new HttpError(409, 'Page changed on another device', { version: meta.version });
    let f = await this.upload(id, body, 'image/svg+xml');
    if (name && name !== meta.name) {
      await this.j(`/files/${id}?fields=id`, this.jsonBody('PATCH', { name }));
      f = { ...f, name };
    }
    return { version: f.version, name: f.name || meta.name, parent: meta.parent };
  }
}

/* ---------------- OneDrive (Microsoft Graph) ----------------
   Everything lives in Klad's own app folder (OneDrive › Apps › Klad): each notebook a folder, each
   section a folder inside it, each page an SVG file, as in Google Drive. OneDrive has no place on a
   folder for small settings like Drive's appProperties, so the cover colour, kind and page count of
   each notebook are kept in one small file in the app folder, _klad.json. */

const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const INDEX = '_klad.json';
const SEL = 'id,name,folder,file,cTag,eTag,parentReference,createdDateTime,lastModifiedDateTime';
const odVer = f => f.cTag || f.eTag || '';
const odPath = name => encodeURIComponent(name).replace(/'/g, '%27');

class OneDrive {
  constructor(env, user) { this.env = env; this.user = user; this.p = 'onedrive'; }

  async req(path, opts = {}) {
    const res = await authedFetch(this.env, this.user, 'onedrive', path.startsWith('https://') ? path : GRAPH + path, opts);
    if (!res.ok && !(opts.redirect === 'manual' && res.status >= 300 && res.status < 400)) throw await failed(res, 'OneDrive');
    return res;
  }
  async j(path, opts) { return (await this.req(path, opts)).json(); }
  jsonBody(method, body, headers = {}) { return { method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }; }

  async children(id) {
    const out = [];
    let next = `/items/${id}/children?$select=${SEL}&$top=999`;
    while (next) {
      const r = await this.j(next);
      out.push(...(r.value || []));
      next = r['@odata.nextLink'] || null;
    }
    return out;
  }

  // File contents: Graph answers with a redirect to a short-lived download link, which needs no sign-in.
  async download(id) {
    const res = await this.req(`/items/${id}/content`, { redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const to = res.headers.get('location');
      const r = await fetch(to);
      if (!r.ok) throw await failed(r, 'OneDrive');
      return r;
    }
    return res;
  }

  async root() {
    const mk = this.user + '|onedrive';
    if (memRoots.has(mk)) return memRoots.get(mk);
    const r = await this.j('/special/approot?$select=id,name');
    memRoots.set(mk, r.id);
    return r.id;
  }

  async item(id) {
    try { return await this.j(`/items/${id}?$select=${SEL}`); } catch (e) {
      if (e.status === 404) throw new HttpError(404, 'Not found in OneDrive');
      throw e;
    }
  }

  // The notebooks' settings file: { notebooks: { id: { spine, kind, pages, updated } } }.
  async readIndex() {
    const root = await this.root();
    try {
      const meta = await this.j(`/items/${root}:/${INDEX}?$select=id,eTag`);
      const data = await (await this.download(meta.id)).json().catch(() => ({}));
      return { data: data && data.notebooks ? data : { notebooks: {} }, eTag: meta.eTag };
    } catch (e) {
      if (e.status === 404) return { data: { notebooks: {} }, eTag: null };
      throw e;
    }
  }
  async editIndex(nbId, patch) {
    const root = await this.root();
    for (let tries = 0; tries < 3; tries++) {
      const { data, eTag } = await this.readIndex();
      if (patch === null) delete data.notebooks[nbId];
      else data.notebooks[nbId] = { ...(data.notebooks[nbId] || {}), ...patch };
      const res = await authedFetch(this.env, this.user, 'onedrive', `${GRAPH}/items/${root}:/${INDEX}:/content`, {
        method: 'PUT', headers: { 'content-type': 'application/json', ...(eTag ? { 'if-match': eTag } : {}) }, body: JSON.stringify(data)
      });
      if (res.ok) return;
      if (res.status !== 412 && res.status !== 409) throw await failed(res, 'OneDrive');
    }
  }

  async listNotebooks() {
    const root = await this.root();
    const [kids, { data }] = await Promise.all([this.children(root), this.readIndex()]);
    return kids.filter(f => f.folder).map(f => {
      const ap = data.notebooks[f.id] || {};
      return { id: f.id, name: f.name, pages: Number(ap.pages || 0), created: f.createdDateTime || '', updated: ap.updated || f.lastModifiedDateTime, spine: ap.spine || '', ...(ap.kind ? { kind: ap.kind } : {}) };
    });
  }

  async createNotebook(name, manifest) {
    const root = await this.root();
    const folder = await this.j(`/items/${root}/children`, this.jsonBody('POST', { name, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }));
    const mf = await this.writeFile(folder.id, MANIFEST, JSON.stringify(manifest, null, 1), 'application/json');
    await this.editIndex(folder.id, { pages: (manifest.pages || []).length, updated: new Date().toISOString(), spine: manifest.spine || '', ...(manifest.kind ? { kind: manifest.kind } : {}) });
    return { id: folder.id, name: folder.name, manifestId: mf.id };
  }

  async folderMeta(id) {
    const m = await this.item(id);
    if (!m.folder) throw new HttpError(404, 'Notebook was deleted');
    return { id: m.id, name: m.name };
  }

  async getNotebook(id) {
    const meta = await this.folderMeta(id);
    const kids = await this.children(id);
    const mf = kids.find(f => f.name === MANIFEST);
    let manifest = { v: 1, lineSpacing: 'narrow', pages: [] };
    if (mf) { try { manifest = await (await this.download(mf.id)).json(); } catch { /* keep default */ } }
    const isPage = f => f.file && f.name !== MANIFEST && /\.svg$/i.test(f.name);
    const sections = kids.filter(f => f.folder).map(f => ({ id: f.id, name: f.name }));
    const pages = kids.filter(isPage).map(f => ({ id: f.id, name: f.name, version: odVer(f), section: null }));
    for (const sec of sections) {
      for (const f of await this.children(sec.id)) if (isPage(f)) pages.push({ id: f.id, name: f.name, version: odVer(f), section: sec.id });
    }
    return { id: meta.id, name: meta.name, manifest, manifestId: mf ? mf.id : null, files: pages, sections };
  }

  async sectionIn(nbId, sid) {
    const m = await this.item(sid).catch(() => null);
    if (!m || !m.folder || !m.parentReference || m.parentReference.id !== nbId) throw new HttpError(404, 'Section not found');
    return m;
  }

  async createSection(nbId, name) {
    await this.folderMeta(nbId);
    const f = await this.j(`/items/${nbId}/children`, this.jsonBody('POST', { name, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }));
    return { id: f.id, name: f.name };
  }

  async movePage(id, nbId, sid) {
    const meta = await this.pageMeta(id);
    const target = sid ? (await this.sectionIn(nbId, sid)).id : nbId;
    if (meta.parent !== target) await this.j(`/items/${id}`, this.jsonBody('PATCH', { parentReference: { id: target } }));
    return { section: sid || null };
  }

  async deleteSection(sid, nbId) {
    if (nbId) {
      await this.sectionIn(nbId, sid);
      const kids = await this.children(sid);
      for (const k of kids.slice(0, 40)) await this.j(`/items/${k.id}`, this.jsonBody('PATCH', { parentReference: { id: nbId } }));
      if (kids.length > 40) return { more: true };
    }
    await this.trash(sid);
    return { ok: true };
  }

  async rename(id, { name, spine }) {
    if (name) await this.j(`/items/${id}`, this.jsonBody('PATCH', { name, '@microsoft.graph.conflictBehavior': 'rename' }));
    if (spine) await this.editIndex(id, { spine });
  }

  // To the OneDrive recycle bin.
  async trash(id) {
    const res = await authedFetch(this.env, this.user, 'onedrive', `${GRAPH}/items/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw await failed(res, 'OneDrive');
    await this.editIndex(id, null).catch(() => {});
  }

  async writeFile(parent, name, body, mime) {
    const f = await this.j(`/items/${parent}:/${odPath(name)}:/content?@microsoft.graph.conflictBehavior=rename`, { method: 'PUT', headers: { 'content-type': mime }, body });
    return { id: f.id, name: f.name, version: odVer(f) };
  }

  async putManifest(nbId, manifest, manifestId) {
    const text = JSON.stringify(manifest, null, 1);
    let f;
    if (manifestId) {
      try { f = await this.j(`/items/${manifestId}/content`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text }); } catch (e) { if (e.status !== 404) throw e; }
    }
    if (!f) f = await this.j(`/items/${nbId}:/${MANIFEST}:/content`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text });
    await this.editIndex(nbId, { pages: (manifest.pages || []).length, updated: new Date().toISOString() });
    return f.id;
  }

  async createPage(nbId, name, body, sid) {
    const parent = sid ? (await this.sectionIn(nbId, sid)).id : nbId;
    return { ...(await this.writeFile(parent, name, body, 'image/svg+xml')), section: sid || null };
  }

  async pageMeta(id) {
    const m = await this.item(id);
    if (!m.file) throw new HttpError(404, 'Page was deleted');
    return { version: odVer(m), name: m.name, parent: m.parentReference && m.parentReference.id };
  }

  async getPage(id) {
    const meta = await this.pageMeta(id);
    const res = await this.download(id);
    return { body: res.body, version: meta.version };
  }

  async putPage(id, body, base, name = null) {
    const meta = await this.pageMeta(id);
    if (base && base !== meta.version) throw new HttpError(409, 'Page changed on another device', { version: meta.version });
    const f = await this.j(`/items/${id}/content`, { method: 'PUT', headers: { 'content-type': 'image/svg+xml' }, body });
    if (name && name !== meta.name) await this.j(`/items/${id}`, this.jsonBody('PATCH', { name }));
    return { version: odVer(f), name: name || meta.name, parent: meta.parent };
  }
}

/* ---------------- API ---------------- */

// A note's file name: its title, without characters Windows can't keep, ending .svg.
function cleanName(n) {
  let base = String(n).replace(/\.svg$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 146);
  return (base || 'Untitled') + '.svg';
}

// Google Drive ids are letters, digits, - and _; OneDrive's can also have ! and . in them.
function checkId(id) {
  if (!/^[A-Za-z0-9_.!-]{5,200}$/.test(id) || /^\.+$/.test(id)) throw new HttpError(400, 'Bad id');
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
    const any = PROVIDERS.some(p => configured(env, p));
    const st = any ? await vault(env, identity.user).status() : { google: false, onedrive: false, active: 'google' };
    // With only one service set up on this Worker, that's where notes go.
    let active = st.active;
    if (!configured(env, active) && configured(env, otherOf(active))) active = otherOf(active);
    memActive.set(identity.user, active);
    return json({
      user: identity.email,
      provider: active,
      connected: configured(env, active) && st[active],
      available: configured(env, active),
      providers: Object.fromEntries(PROVIDERS.map(p => [p, { available: configured(env, p), connected: configured(env, p) && st[p], label: LABEL[p] }])),
      rootName: active === 'onedrive' ? `Apps › ${env.MS_APP_FOLDER || 'Klad'}` : env.ROOT_FOLDER_NAME || 'Notes',
      // Optional (wrangler.jsonc vars): where Klad's source code is published, shown in About Klad.
      sourceUrl: /^https:\/\/[^\s"<>]+$/.test(env.SOURCE_URL || '') ? env.SOURCE_URL : '',
      // The deployed version, from Cloudflare's version metadata binding (id as listed under Deployments).
      appVersion: pkg.version,
      version: env.CF_VERSION_METADATA ? { id: env.CF_VERSION_METADATA.id || '', created: env.CF_VERSION_METADATA.timestamp || '' } : null
    });
  }

  if (url.pathname === '/api/font' && m === 'GET') return googleFont(url.searchParams.get('family') || '');

  // Where notes live: the service this person chose, or (copying across) the one asked for.
  if (url.pathname === '/api/storage' && m === 'POST') {
    const body = await request.json();
    if (!isProvider(body.active) || !configured(env, body.active)) throw new HttpError(400, 'Unknown storage');
    try { await vault(env, identity.user).setActive(body.active); } catch { throw new HttpError(401, `${LABEL[body.active]} isn’t connected`, { code: 'not_connected', provider: body.active }); }
    forget(identity.user);
    return json({ ok: true, provider: body.active });
  }
  const asked = request.headers.get('x-klad-store');
  const provider = isProvider(asked) ? asked : await activeProvider(env, identity.user);
  if (!configured(env, provider)) throw new HttpError(400, `${LABEL[provider]} isn't set up on this Worker`);
  const P = provider === 'onedrive' ? new OneDrive(env, identity.user) : new GoogleDrive(env, identity.user);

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
      const name = cleanName(url.searchParams.get('name') || 'Page.svg');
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
      const nm = url.searchParams.get('name');
      const r = await P.putPage(id, svg, request.headers.get('x-base-version'), nm ? cleanName(nm) : null);
      return json({ version: r.version, name: r.name });
    }
    if (m === 'PATCH') {
      const body = await request.json();
      if (body.name && !body.notebook) { // rename only
        await P.rename(id, { name: cleanName(body.name) });
        return json({ ok: true, name: cleanName(body.name) });
      }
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
