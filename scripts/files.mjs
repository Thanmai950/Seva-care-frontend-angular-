/** Lists the built scripts and styles, so the service worker can keep every screen on the device, not only the ones already opened. */
import { readdirSync, writeFileSync } from 'node:fs';

const dir = 'dist/browser';
writeFileSync(`${dir}/files.json`, JSON.stringify(readdirSync(dir).filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js').map(f => '/' + f)));
