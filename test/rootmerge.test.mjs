// Two "Notes" folders (e.g. made by two first requests at once) are merged into the oldest.
import assert from 'node:assert/strict';
import { drive, connectUser, vaultFor, env, accessJwt } from './harness.mjs';
import worker from '../src/worker.js';

const call = async (path, opts = {}) => {
  const headers = new Headers(opts.headers || {});
  headers.set('cf-access-jwt-assertion', await accessJwt());
  return worker.fetch(new Request('https://klad.example.com' + path, { ...opts, headers }), env, {});
};
await connectUser();

const folder = (name, parent) => {
  const id = 'f' + (++drive.n) + 'xxxxx';
  drive.files.set(id, { id, name, mimeType: 'application/vnd.google-apps.folder', parents: [parent], trashed: false, appProperties: {}, version: '1', content: '', modifiedTime: new Date().toISOString(), createdTime: new Date(Date.now() + drive.n * 1000).toISOString() });
  return id;
};
const older = folder('Notes', 'root');
const newer = folder('Notes', 'root');
folder('Physics', older);
folder('Test', newer);           // the "lost" notebook
await vaultFor('me@example.com').setRoot(newer); // the vault pointed at the newer one

const list = await (await call('/api/notebooks')).json();
const names = list.map(n => n.name).sort();
console.log('notebooks listed:', names);
assert.deepEqual(names, ['Physics', 'Test']);
assert.equal(drive.files.get(newer).trashed, true, 'empty duplicate goes to the bin');
assert.ok([...drive.files.values()].filter(f => f.name === 'Test')[0].parents.includes(older), 'moved into the oldest Notes');
console.log('Root merge test passed');
