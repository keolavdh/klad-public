// Several people behind the same Cloudflare Access: each connects their own Google Drive and sees
// only their own notebooks. Their sign-ins live in separate Durable Objects.
import assert from 'node:assert/strict';
import { env, accessJwt, connectUser, vaultFor, vaultCalls, tokenCalls, revoked } from './harness.mjs';
import worker from '../src/worker.js';

const as = email => async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt({ email }));
  return worker.fetch(new Request('https://klad.example.com' + path, { ...opts, headers }), env, {});
};
const alice = as('alice@example.com'), bob = as('bob@example.com');
const post = o => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });

await connectUser('alice@example.com', 'rt1'); // Google account A

// Bob is let in by Access but hasn't connected a Drive: he sees nothing of Alice's.
let s = await (await bob('/api/status')).json();
assert.equal(s.user, 'bob@example.com');
assert.equal(s.connected, false);
let r = await bob('/api/notebooks');
assert.equal(r.status, 401);
assert.equal((await r.json()).code, 'not_connected');

// Bob connects his own Google account (B).
r = await bob('/auth/google/start');
const state = new URL(r.headers.get('location')).searchParams.get('state');
const asked = new URL(r.headers.get('location')).searchParams;
assert.equal(asked.get('scope'), 'https://www.googleapis.com/auth/drive.file', 'asks for drive.file only');
assert.equal(asked.get('include_granted_scopes'), null, "doesn't pick up other apps' permissions");
r = await bob(`/auth/google/callback?state=${state}&code=code-B`, { headers: { cookie: `klad_state=${state}` } });
assert.equal(r.status, 302);
assert.equal(await vaultFor('bob@example.com').ctx.storage.get('refresh'), 'rt-B');
assert.equal(await vaultFor('alice@example.com').ctx.storage.get('refresh'), 'rt1', "Alice's sign-in untouched");

const a = await (await alice('/api/notebooks', post({ name: 'Alice plans' }))).json();
await (await bob('/api/notebooks', post({ name: 'Bob sketches' }))).json();
assert.deepEqual((await (await alice('/api/notebooks')).json()).map(n => n.name), ['Alice plans']);
assert.deepEqual((await (await bob('/api/notebooks')).json()).map(n => n.name), ['Bob sketches']);
assert.equal((await bob(`/api/notebooks/${a.id}`)).status, 404, "Bob can't open Alice's notebook");

// The same person with different capitals in their email is the same person.
const alice2 = as('Alice@Example.com');
assert.deepEqual((await (await alice2('/api/notebooks')).json()).map(n => n.name), ['Alice plans']);

// Access tokens are remembered in the Worker: repeat requests don't ask the vault again.
const before = vaultCalls.n;
for (let i = 0; i < 5; i++) await alice('/api/notebooks');
assert.equal(vaultCalls.n, before, 'no vault calls for repeat requests');

// Several devices asking a fresh vault at once: one refresh with Google.
await connectUser('dave@example.com', 'rt-D');
const t0 = tokenCalls.n;
await Promise.all([vaultFor('dave@example.com').token(), vaultFor('dave@example.com').token(), vaultFor('dave@example.com').token()]);
assert.equal(tokenCalls.n - t0, 1, 'one refresh for three requests at once');

// Google cancelled Carol's sign-in: she's asked to connect again, and the dead token is removed.
await connectUser('carol@example.com', 'rt-C');
revoked.add('C');
r = await as('carol@example.com')('/api/notebooks');
assert.equal(r.status, 401);
assert.equal(await vaultFor('carol@example.com').ctx.storage.get('refresh'), undefined);

// Bob disconnects: only his sign-in goes.
r = await bob('/auth/google/disconnect', { method: 'POST' });
assert.equal(r.status, 200);
assert.equal((await bob('/api/notebooks')).status, 401);
assert.equal((await alice('/api/notebooks')).status, 200);

console.log('Multi-user tests passed');
