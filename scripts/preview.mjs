/** Turns the preview build into a folder that works from any address: one plain script, one style sheet, relative paths only.
 *  With --public it is made for GitHub Pages: it gets its icons, and search engines are asked to leave the sample alone. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const from = 'dist-preview/browser', forAll = process.argv.includes('--public'), to = forAll ? 'dist-preview/public' : 'dist-preview/site';
rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
await build({ entryPoints: [join(from, 'main.js')], bundle: true, format: 'iife', minify: true, target: 'es2022', outfile: join(to, 'app.js'), logLevel: 'warning' });
cpSync(join(from, 'media'), join(to, 'media'), { recursive: true });
cpSync(join(from, 'styles.css'), join(to, 'styles.css'));
let page = readFileSync(join(from, 'index.html'), 'utf8')
  .replace(/<script[^>]*><\/script>/g, '').replace(/<link rel="(icon|manifest|apple-touch-icon|modulepreload)"[^>]*>/g, '')
  .replace(/<base href="\/"\s*\/?>/, '')
  .replace('</body>', '<script src="app.js"></script></body>')
  .replace(/<title>.*?<\/title>/, `<title>SevaCare</title>
    <meta name="claude:search" content="Working preview of SevaCare, a hospital ERP with 13 roles: patients, family attenders, doctors, nurses, front desk, billing, insurance, pharmacy, lab, ward support, admin, chairman and board. Set up a new hospital from nothing, or sign in as any of 23 sample people to follow a visit, keep a health record from birth, see and split a bill, handle insurance claims and call for help. Built in Angular. Emerald and mint with white cards. Also known as HMS or HMIS.">`);
if (forAll) {
  for (const f of ['favicon.png', 'icon-192.png']) cpSync(join(from, f), join(to, f));
  page = page.replace(/<meta name="claude:search"[^>]*>/, '<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; object-src \'none\'; base-uri \'none\'; form-action \'self\'"><link rel="icon" type="image/png" href="favicon.png"><link rel="apple-touch-icon" href="icon-192.png">');
}
writeFileSync(join(to, 'index.html'), page);
