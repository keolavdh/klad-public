import { serve, connectUser, drive } from './harness.mjs';
import fs from 'node:fs';
if (!process.env.FRESH) await connectUser();
await serve(8787);
console.log('listening 8787');
// dump drive state on request
setInterval(() => {
  fs.writeFileSync('/tmp/drive.json', JSON.stringify([...drive.files.values()], null, 1));
}, 500);
