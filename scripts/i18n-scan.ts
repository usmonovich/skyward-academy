// npm run i18n:scan -- [files…] — lists English text written directly in components (JSX text and aria-label,
// title, placeholder and alt attributes) instead of going through t(). Defaults to every .tsx file under src.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { scanSource } from '../src/i18n/audit';

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let files = process.argv.slice(2);
if (!files.length) files = walk(join(process.cwd(), 'src')).filter((f) => f.endsWith('.tsx'));
let n = 0;
for (const f of files) {
  const found = scanSource(relative(process.cwd(), f), readFileSync(f, 'utf8'));
  for (const x of found) console.log(`${x.file}:${x.line}  ${x.text}`);
  n += found.length;
}
console.log(`${n} hard-coded English string(s)`);
