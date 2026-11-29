// Copies the version number from package.json to the places that need it.
//   node scripts/sync-version.mjs          update them (run for you by `npm version …`)
//   node scripts/sync-version.mjs --check  fail if any is out of step (run before every deploy)
// The Worker reads package.json itself, so only the service worker's cache name needs copying.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`package.json version "${version}" isn't MAJOR.MINOR.PATCH`);

const swPath = new URL('public/sw.js', root);
const sw = readFileSync(swPath, 'utf8');
const line = /^const VERSION = '[^']*';/m;
if (!line.test(sw)) throw new Error('public/sw.js has no VERSION line');
const want = `const VERSION = 'klad-${version}';`;

if (process.argv.includes('--check')) {
  if (!sw.includes(want)) {
    console.error(`public/sw.js isn't at version ${version}. Run: node scripts/sync-version.mjs`);
    process.exit(1);
  }
  console.log(`Version ${version}`);
} else {
  writeFileSync(swPath, sw.replace(line, want));
  // Inside `npm version`, include the change in its commit (when the project is a git repository).
  try { execFileSync('git', ['add', 'public/sw.js'], { cwd: root, stdio: 'ignore' }); } catch { /* not a git repository */ }
  console.log(`Klad is now version ${version}`);
}
