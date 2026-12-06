// npm run inventory: writes docs/INVENTORY.md from the source code and prints it.
// This file uses Node APIs and is run by vite-node; it is not part of the app's type-checked sources.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inventory, inventoryMarkdown } from './inventory';

const dir = join(process.cwd(), 'tests');
const files = readdirSync(dir).filter((f) => /\.test\.tsx?$/.test(f));
const declarations = files.reduce((n, f) => n + (readFileSync(join(dir, f), 'utf8').match(/^\s*it(\.each\([^)]*\))?\(/gm)?.length ?? 0), 0);
const md = inventoryMarkdown(inventory({ files: files.length, declarations }));
writeFileSync(join(process.cwd(), 'docs', 'INVENTORY.md'), md);
console.log(md);
