/**
 * Copies the hospital rules, words and icons from the server's repository into shared/.
 * Clone it next to this one, or say where it is: npm run shared -- ../Seva-care-backend-
 * With --check it only reports whether the copy is up to date.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), check = args.includes('--check'), from = join(args.find(a => !a.startsWith('--')) ?? '../Seva-care-backend-', 'src/core');
if (!existsSync(join(from, 'kernel.ts'))) { console.error(`The server's rules are not at ${from}. Give the path of its repository.`); process.exit(1); }
const read = dir => new Map(readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.ts')).map(f => [f, readFileSync(join(dir, f), 'utf8')]));
if (check) {
  const a = read(from), b = read('shared'), old = [...new Set([...a.keys(), ...b.keys()])].filter(f => a.get(f) !== b.get(f));
  if (old.length) { console.error(`Out of date: ${old.join(', ')}. Run: npm run shared`); process.exit(1); }
  console.log('shared/ is up to date');
} else { rmSync('shared', { recursive: true, force: true }); cpSync(from, 'shared', { recursive: true }); console.log('Copied the server\'s rules into shared/'); }
