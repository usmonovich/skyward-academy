// npm run i18n:extract — writes the English source catalogue for translators: i18n-src/en/<kind>/<chunk>.json.
// Each file has exactly the keys and array lengths a translation must have (see src/i18n/content/schema.ts).
// Node script run by vite-node; not part of the type-checked app sources.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chunks, englishSource } from '../src/i18n/content/source';

const root = join(process.cwd(), 'i18n-src', 'en');
rmSync(root, { recursive: true, force: true });
const src = englishSource();
let files = 0;
for (const [kind, name, ids] of chunks(src)) {
  const dir = join(root, kind);
  mkdirSync(dir, { recursive: true });
  const data = Object.fromEntries(ids.map((id) => [id, (src[kind] as Record<string, unknown>)[id]]));
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(data, null, 2) + '\n');
  files++;
}
console.log(`Wrote ${files} English catalogue files to i18n-src/en`);
