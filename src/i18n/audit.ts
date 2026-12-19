// Localization audit. Compares every translation with its English source and reports gaps instead of letting the app
// fall back to English silently. Pure functions (no Node APIs): used by tests/i18n.test.ts, by
// `npm run i18n:audit` (which writes docs/I18N_COVERAGE.md) and by `npm run i18n:check` for translators.
import { CONTENT_KINDS, type ContentKind, type ContentPack } from './content/schema';
import { isPlural, type Plural } from './types';
import { allowedEnglish } from './allowlist';

export type IssueCode =
  | 'missing' | 'extra' | 'shape' | 'empty' | 'untranslated' | 'numbers' | 'code-spans' | 'bold' | 'quote' | 'duplicate'
  | 'placeholders' | 'plural' | 'unit';
export interface Issue { area: ContentKind | 'ui' | 'units' | 'dynamic'; id: string; path: string; code: IssueCode; detail: string }

const CYR = /[А-Яа-яЁё]/;
const LATIN_WORD = /[A-Za-z]{2,}/;

/** Numbers in English text: 1,852 -> 1852; 0.3048 -> 0.3048. */
export function englishNumbers(s: string): number[] {
  return (s.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')));
}
/** Numbers in Russian text: 1 852 or 1852 -> 1852; 0,3048 (or 0.3048 inside an English quotation) -> 0.3048. */
export function russianNumbers(s: string): number[] {
  return (s.match(/\d+(?:[   ]\d{3})*(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(/[   ]/g, '').replace(',', '.')));
}
/** Every number of the English text must appear in the translation (as many times). Extra numbers are allowed. */
export function missingNumbers(en: string, ru: string): number[] {
  const have = new Map<number, number>();
  for (const n of russianNumbers(ru)) have.set(n, (have.get(n) ?? 0) + 1);
  // A Russian thousands group can swallow a following number ("5 000" vs "5" and "000"), so also accept the digits alone.
  const digitsOnly = ru.replace(/[   ]/g, '');
  const missing: number[] = [];
  for (const n of englishNumbers(en)) {
    const c = have.get(n) ?? 0;
    if (c > 0) have.set(n, c - 1);
    else if (!digitsOnly.includes(String(n).replace('.', ',')) && !digitsOnly.includes(String(n))) missing.push(n);
  }
  return missing;
}

const count = (s: string, needle: string) => s.split(needle).length - 1;
/** Text outside `code spans`. */
const prose = (s: string) => s.replace(/`[^`]*`/g, ' ');

/** True when the English text contains words a reader would need translated (not only codes, symbols and abbreviations). */
const MATH_WORDS = new Set(['sin', 'cos', 'tan', 'cot', 'log', 'ln', 'lg', 'sqrt', 'max', 'min', 'exp', 'arcsin', 'arccos', 'arctan', 'atan', 'asin', 'acos']);
/** Text outside quotations: English radio calls and callouts quoted in a lesson ("…", “…”, «…») stay English. */
const unquoted = (s: string) => s.replace(/"[^"]*"|“[^”]*”|«[^»]*»/g, ' ');
export function needsTranslation(en: string): boolean {
  const words = unquoted(prose(en)).match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  return words.some((w) => /[a-z]{3,}/.test(w) && !MATH_WORDS.has(w.toLowerCase()));
}

export interface LeafOptions { area: Issue['area']; id: string; path: string; quotes?: boolean }

/** Checks one translated string against its English source. */
export function checkLeaf(en: string, ru: unknown, o: LeafOptions, out: Issue[]) {
  const push = (code: IssueCode, detail: string) => out.push({ area: o.area, id: o.id, path: o.path, code, detail });
  if (typeof ru !== 'string') { push('shape', `expected text, found ${ru === undefined ? 'nothing' : typeof ru}`); return; }
  if (!ru.trim()) { if (en.trim()) push('empty', 'empty translation'); return; }
  if (needsTranslation(en) && !CYR.test(prose(ru)) && !allowedEnglish(o.area, o.id, o.path, en)) push('untranslated', `no Russian text: "${ru.slice(0, 80)}"`);
  const miss = missingNumbers(en, ru);
  if (miss.length) push('numbers', `numbers from the English text missing or changed: ${miss.join(', ')}`);
  if (count(en, '`') !== count(ru, '`')) push('code-spans', `code spans differ (\`: ${count(en, '`')} vs ${count(ru, '`')})`);
  if (count(en, '**') !== count(ru, '**')) push('bold', `bold markers differ (**: ${count(en, '**')} vs ${count(ru, '**')})`);
  if (o.quotes) {
    // Aviation English: quoted English material is what is being assessed and must reach the learner unchanged.
    for (const m of en.match(/"[^"]+"/g) ?? []) {
      const inner = m.slice(1, -1);
      if (/[A-Za-z]/.test(inner) && !ru.includes(inner)) push('quote', `quoted English changed: ${m}`);
    }
  }
}

/** Walks the English source and the translation side by side: same keys, same array lengths, every leaf checked. */
export function compareTree(en: unknown, ru: unknown, o: LeafOptions, out: Issue[]) {
  if (typeof en === 'string') { checkLeaf(en, ru, o, out); return; }
  const push = (code: IssueCode, detail: string, path = o.path) => out.push({ area: o.area, id: o.id, path, code, detail });
  if (Array.isArray(en)) {
    if (!Array.isArray(ru)) { push('shape', 'expected a list'); return; }
    if (ru.length !== en.length) { push('shape', `list length ${ru.length}, English has ${en.length}`); return; }
    en.forEach((x, i) => compareTree(x, ru[i], { ...o, path: `${o.path}[${i}]` }, out));
    return;
  }
  if (en && typeof en === 'object') {
    if (!ru || typeof ru !== 'object' || Array.isArray(ru)) { push('shape', 'expected an object'); return; }
    const e = en as Record<string, unknown>; const r = ru as Record<string, unknown>;
    for (const k of Object.keys(e)) {
      const p = o.path ? `${o.path}.${k}` : k;
      if (!(k in r)) push('missing', 'missing', p);
      else compareTree(e[k], r[k], { ...o, path: p, quotes: o.quotes && (k === 'prompt') }, out);
    }
    for (const k of Object.keys(r)) if (!(k in e)) push('extra', 'not in the English source', o.path ? `${o.path}.${k}` : k);
  }
}

/** Distinct answers must stay distinct, or the app would refuse the translated options (and keep English). */
function checkDistinct(kind: ContentKind, id: string, path: string, q: Record<string, unknown>, out: Issue[]) {
  for (const key of ['options', 'items'] as const) {
    const arr = q[key];
    if (Array.isArray(arr) && new Set(arr).size !== arr.length) out.push({ area: kind, id, path: `${path}.${key}`, code: 'duplicate', detail: 'two answers have the same text' });
  }
  const pairs = q.pairs;
  if (Array.isArray(pairs) && new Set(pairs.map((p) => (Array.isArray(p) ? p[0] : p))).size !== pairs.length) out.push({ area: kind, id, path: `${path}.pairs`, code: 'duplicate', detail: 'two left-hand items have the same text' });
}

export interface KindCoverage { kind: ContentKind; entries: number; translated: number; strings: number; words: number; issues: number }

/** Audits every content kind. Returns the issues and per-kind coverage (an entry counts as translated only when it has no issue). */
export function auditContent(src: ContentPack, ru: ContentPack): { issues: Issue[]; coverage: KindCoverage[] } {
  const issues: Issue[] = [];
  const coverage: KindCoverage[] = [];
  for (const kind of CONTENT_KINDS) {
    const s = src[kind] as Record<string, unknown>;
    const r = (ru[kind] ?? {}) as Record<string, unknown>;
    let translated = 0; let strings = 0; let words = 0;
    for (const id of Object.keys(s)) {
      const before = issues.length;
      const leaves = collectStrings(s[id]);
      strings += leaves.length;
      words += leaves.reduce((n, x) => n + (x.match(/[A-Za-z]+/g)?.length ?? 0), 0);
      if (!(id in r)) { issues.push({ area: kind, id, path: '', code: 'missing', detail: 'no translation' }); continue; }
      compareTree(s[id], r[id], { area: kind, id, path: '', quotes: kind === 'englishQuestions' }, issues);
      if (kind === 'lessons') {
        const qs = (r[id] as { questions?: Record<string, Record<string, unknown>> }).questions ?? {};
        for (const [qid, q] of Object.entries(qs)) checkDistinct(kind, id, `questions.${qid}`, q, issues);
      }
      if (kind === 'bank') checkDistinct(kind, id, '', r[id] as Record<string, unknown>, issues);
      if (issues.length === before) translated++;
    }
    for (const id of Object.keys(r)) if (!(id in s)) issues.push({ area: kind, id, path: '', code: 'extra', detail: 'id not in the English content (renamed or removed?)' });
    coverage.push({ kind, entries: Object.keys(s).length, translated, strings, words, issues: issues.filter((i) => i.area === kind).length });
  }
  return { issues, coverage };
}

export function collectStrings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(collectStrings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(collectStrings);
  return [];
}

/* ------------------------------------------------------------------ UI dictionaries */

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/** Same keys, same placeholders, Russian plural forms complete, Russian text present. */
export function auditUi(en: unknown, ru: unknown, path = '', out: Issue[] = []): Issue[] {
  const push = (code: IssueCode, detail: string, p = path) => out.push({ area: 'ui', id: p.split('.')[0] ?? '', path: p, code, detail });
  if (typeof en === 'string' || isPlural(en)) {
    const enForms = typeof en === 'string' ? { other: en } : en;
    if (typeof en === 'string' && typeof ru !== 'string') { push('shape', 'expected text'); return out; }
    if (isPlural(en)) {
      if (!isPlural(ru)) { push('plural', 'expected a plural form'); return out; }
      for (const f of ['one', 'few', 'many', 'other'] as const) if (!(ru as Plural)[f]) push('plural', `Russian plural form "${f}" missing`);
    }
    const ruForms = typeof ru === 'string' ? { other: ru } : (ru as Plural);
    const enText = enForms.other;
    for (const [form, text] of Object.entries(ruForms)) {
      if (form === '__plural' || typeof text !== 'string') continue;
      if (placeholders(text) !== placeholders(enText)) push('placeholders', `placeholders differ in "${form}": ${text}`);
      checkLeaf(enText.replace(/\{\w+\}/g, ''), text.replace(/\{\w+\}/g, ''), { area: 'ui', id: path.split('.')[0], path: path + (form === 'other' ? '' : `.${form}`) }, out);
    }
    return out;
  }
  if (en && typeof en === 'object') {
    if (!ru || typeof ru !== 'object') { push('shape', 'expected an object'); return out; }
    for (const k of Object.keys(en)) {
      const p = path ? `${path}.${k}` : k;
      if (!(k in (ru as object))) push('missing', 'missing', p);
      else auditUi((en as Record<string, unknown>)[k], (ru as Record<string, unknown>)[k], p, out);
    }
    for (const k of Object.keys(ru as object)) if (!(k in en)) push('extra', 'not in English', path ? `${path}.${k}` : k);
  }
  return out;
}

export function countUiStrings(d: unknown): number {
  if (typeof d === 'string' || isPlural(d)) return 1;
  if (d && typeof d === 'object') return Object.values(d).reduce((n: number, v) => n + countUiStrings(v), 0);
  return 0;
}

/* ------------------------------------------------------------------ hard-coded English in the source */

export interface SourceFinding { file: string; line: number; text: string }

/**
 * Finds user-facing English written directly in components instead of going through t(): JSX text, and labels in
 * aria-label, title, placeholder and alt attributes. Comments, imports, class names and keys are ignored. Lines
 * marked `// i18n-ignore` (with a reason) are skipped.
 */
export function scanSource(file: string, text: string): SourceFinding[] {
  const out: SourceFinding[] = [];
  const lines = text.split('\n');
  lines.forEach((raw, i) => {
    if (/i18n-ignore/.test(raw) || /^\s*(\/\/|\*|\/\*|import )/.test(raw)) return;
    const line = raw.replace(/\/\/.*$/, '').replace(/className="[^"]*"/g, '').replace(/\{[^{}]*\}/g, '{}');
    const found: string[] = [];
    for (const m of line.matchAll(/>([^<>{}]*[A-Za-z]{2,}[^<>{}]*)</g)) if (/[A-Za-z]{3,}/.test(m[1]) && !/^[\s\d.,:;·•%°+()–—/×=-]*[A-Z0-9]{1,6}[\s\d.,:;·•%°+()–—/×=-]*$/.test(m[1].trim())) found.push(m[1].trim());
    for (const m of raw.matchAll(/\b(aria-label|title|placeholder|alt)="([^"]*[A-Za-z]{3,}[^"]*)"/g)) found.push(`${m[1]}="${m[2]}"`);
    for (const f of found) if (f && !CYR.test(f)) out.push({ file, line: i + 1, text: f.slice(0, 100) });
  });
  return out;
}

export const LATIN = LATIN_WORD;
