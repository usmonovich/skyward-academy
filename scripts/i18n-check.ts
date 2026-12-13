// npm run i18n:check -- <file.json> [...] — checks Russian translation files against the English source:
// same ids, keys and list lengths, no empty or untranslated text, numbers preserved, code spans and bold intact.
// With no arguments, checks every file under src/i18n/ru/content. Exit code 1 when any issue is found.
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { englishSource, chunks } from '../src/i18n/content/source';
import { compareTree, type Issue } from '../src/i18n/audit';
import type { ContentKind } from '../src/i18n/content/schema';

const src = englishSource();
const all = chunks(src);
const ruRoot = join(process.cwd(), 'src', 'i18n', 'ru', 'content');
let files = process.argv.slice(2).filter((a) => a.endsWith('.json'));
if (!files.length) files = readdirSync(ruRoot).flatMap((k) => readdirSync(join(ruRoot, k)).map((f) => join(ruRoot, k, f)));

let total = 0;
for (const file of files) {
  const kind = basename(dirname(file)) as ContentKind;
  const name = basename(file, '.json');
  const chunk = all.find(([k, n]) => k === kind && n === name);
  const issues: Issue[] = [];
  let data: Record<string, unknown>;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.log(`${file}: invalid JSON — ${(e as Error).message}`); total++; continue; }
  const ids = chunk ? chunk[2] : Object.keys(data);
  if (!chunk) console.log(`${file}: warning — no English chunk named ${kind}/${name}; checking the ids it contains`);
  for (const id of ids) {
    const en = (src[kind] as Record<string, unknown> | undefined)?.[id];
    if (en === undefined) { issues.push({ area: kind, id, path: '', code: 'extra', detail: 'id not in the English source' }); continue; }
    if (!(id in data)) { issues.push({ area: kind, id, path: '', code: 'missing', detail: 'no translation' }); continue; }
    compareTree(en, data[id], { area: kind, id, path: '', quotes: kind === 'englishQuestions' }, issues);
  }
  for (const id of Object.keys(data)) if (!ids.includes(id)) issues.push({ area: kind, id, path: '', code: 'extra', detail: 'id not in this chunk' });
  total += issues.length;
  console.log(`${file}: ${issues.length ? issues.length + ' issue(s)' : 'OK'}`);
  for (const i of issues.slice(0, 60)) console.log(`  [${i.code}] ${i.id}${i.path ? ' › ' + i.path : ''}: ${i.detail}`);
}
console.log(total ? `\n${total} issue(s)` : '\nAll checked files pass.');
process.exit(total ? 1 : 0);
