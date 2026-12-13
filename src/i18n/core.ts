// Locale core: the current language, the UI dictionaries, interpolation, plural rules and number/date formatting.
// Everything that depends on the language goes through here; ids, answers, formulas and progress never do.
// The English dictionary ships in the main bundle. The Russian pack (UI strings and all translated content) is a
// separate chunk, loaded before the app switches to Russian, so the language never changes half-way.
import { useSyncExternalStore } from 'react';
import { en } from './en/ui';
import { isPlural, type Plural, type TKey, type UiShape } from './types';

export type Locale = 'en' | 'ru';
export const LOCALES: { id: Locale; native: string; english: string; tag: string }[] = [
  { id: 'en', native: 'English', english: 'English', tag: 'en-GB' },
  { id: 'ru', native: 'Русский', english: 'Russian', tag: 'ru-RU' },
];
export const LANG_KEY = 'skyward.lang';

/** The parts of the Russian pack the core needs; content overlays are read by src/i18n/content. */
export interface LocalePack { ui: UiShape; content: unknown }

const storage = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** The language saved on this device, or null when the learner has not chosen one yet (first launch, or an update from a version without languages). */
export function savedLocale(): Locale | null {
  try { const v = storage()?.getItem(LANG_KEY); return v === 'en' || v === 'ru' ? v : null; } catch { return null; }
}

let current: Locale = 'en';
const packs: Partial<Record<Locale, LocalePack>> = {};
const listeners = new Set<() => void>();

export const getLocale = (): Locale => current;
export const localeTag = (l: Locale = current) => LOCALES.find((x) => x.id === l)!.tag;
export const getPack = (l: Locale): LocalePack | undefined => packs[l];

/** Loads the Russian pack (a lazily loaded chunk). Resolves immediately once loaded. */
let ruLoading: Promise<LocalePack> | null = null;
export function loadPack(l: Locale): Promise<LocalePack | undefined> {
  if (l === 'en') return Promise.resolve(undefined);
  if (packs.ru) return Promise.resolve(packs.ru);
  ruLoading ??= import('./ru').then((m) => { packs.ru = m.ruPack; return m.ruPack; }).catch((e) => { ruLoading = null; throw e; });
  return ruLoading;
}

/** Registers a pack synchronously (tests and the audit import the Russian pack directly). */
export function registerPack(l: Locale, pack: LocalePack) { packs[l] = pack; }

function applyDocument() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
}

/** Switches the language. Russian is applied only after its pack has loaded, so no screen shows a mix. */
export async function setLocale(l: Locale, opts: { save?: boolean } = {}): Promise<void> {
  await loadPack(l);
  current = l;
  if (opts.save !== false) { try { storage()?.setItem(LANG_KEY, l); } catch { /* storage unavailable: the choice lasts for this session */ } }
  applyDocument();
  listeners.forEach((fn) => fn());
}

/** Synchronous switch for tests and tools; the pack must already be registered. */
export function setLocaleSync(l: Locale) {
  if (l !== 'en' && !packs[l]) throw new Error(`Locale pack "${l}" is not loaded`);
  current = l;
  applyDocument();
  listeners.forEach((fn) => fn());
}

/** Applies the saved language at start-up (before the first render). Falls back to English if the pack cannot load. */
export async function initLocale(): Promise<void> {
  const saved = savedLocale();
  if (saved && saved !== 'en') { try { await setLocale(saved, { save: false }); return; } catch { /* offline and never cached: English until the pack loads */ } }
  applyDocument();
}

export const subscribeLocale = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useLocale = (): Locale => useSyncExternalStore(subscribeLocale, getLocale, getLocale);

/* ------------------------------------------------------------------ dictionaries */

const dict = (l: Locale = current): UiShape => (l === 'en' ? (en as UiShape) : (packs[l]?.ui ?? (en as UiShape)));

function lookup(d: UiShape, key: string): string | Plural | undefined {
  let node: unknown = d;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' || isPlural(node) ? (node as string | Plural) : undefined;
}

export type Params = Record<string, string | number>;

const pluralRules: Partial<Record<Locale, Intl.PluralRules>> = {};
/** Picks the plural form for n: English one/other, Russian one/few/many/other (1 урок, 2 урока, 5 уроков, 1,5 урока). */
export function pluralForm(n: number, l: Locale = current): 'one' | 'few' | 'many' | 'other' {
  pluralRules[l] ??= new Intl.PluralRules(localeTag(l));
  return pluralRules[l]!.select(n) as 'one' | 'few' | 'many' | 'other';
}

function interpolate(s: string, params?: Params): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? (typeof params[k] === 'number' ? fmtNum(params[k] as number) : String(params[k])) : m));
}

function resolve(value: string | Plural, params?: Params): string {
  if (typeof value === 'string') return interpolate(value, params);
  const n = Number(params?.n ?? params?.count ?? 0);
  const form = pluralForm(n);
  return interpolate(value[form] ?? value.other, params);
}

/** Translates a key in the current language. Keys are type-checked; a Russian key cannot be missing (see types.ts). */
export function t(key: TKey, params?: Params): string {
  return tAny(key, params);
}

/**
 * Translates a key built at run time (for example `gami.achievements.first-lesson.name`). Returns undefined when the
 * key does not exist in English either, so the caller can show its own data. Every dynamic family is checked by the
 * localization audit, so a missing Russian entry fails the tests instead of silently showing English.
 */
export function tMaybe(key: string, params?: Params): string | undefined {
  const v = lookup(dict(), key) ?? lookup(dict('en'), key);
  return v === undefined ? undefined : resolve(v, params);
}
export function tAny(key: string, params?: Params): string {
  return tMaybe(key, params) ?? key;
}

/** True when the key exists in the given language's dictionary (used by the audit). */
export const hasKey = (key: string, l: Locale) => lookup(dict(l), key) !== undefined;

/* ------------------------------------------------------------------ numbers and dates */

const numFormats = new Map<string, Intl.NumberFormat>();
/** Locale-aware number: 1,234.5 in English, 1 234,5 in Russian. */
export function fmtNum(n: number, opts: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }, l: Locale = current): string {
  const k = `${l}|${JSON.stringify(opts)}`;
  let f = numFormats.get(k);
  if (!f) { f = new Intl.NumberFormat(localeTag(l), opts); numFormats.set(k, f); }
  return f.format(n);
}
/** Fixed decimals, locale decimal separator, no grouping (for instrument-style readouts such as 1013,2). */
export const fmtFixed = (n: number, digits: number, l: Locale = current) => fmtNum(n, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }, l);
export const fmtPct = (fraction: number, l: Locale = current) => fmtNum(fraction, { style: 'percent', maximumFractionDigits: 0 }, l);

export function fmtDate(d: Date | number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }, l: Locale = current): string {
  return new Intl.DateTimeFormat(localeTag(l), opts).format(typeof d === 'number' ? new Date(d) : d);
}
export const fmtDateTime = (d: Date | number, l: Locale = current) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, l);

/** Sorts strings in the current language's alphabetical order (Cyrillic and Latin). */
export const collate = (a: string, b: string, l: Locale = current) => a.localeCompare(b, localeTag(l));
