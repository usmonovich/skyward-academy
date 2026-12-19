// English / Russian localization: language choice and persistence, shared progress, translation completeness,
// answer consistency, Russian number input and formatting, plurals and bilingual search.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../src/i18n/en/ui';
import { ru } from '../src/i18n/ru/ui';
import { ruPack, ruContentFiles } from '../src/i18n/ru';
import { registerPack, setLocaleSync, getLocale, t, tAny, fmtNum, pluralForm, LANG_KEY } from '../src/i18n/core';
import { auditContent, auditUi, scanSource, missingNumbers, needsTranslation } from '../src/i18n/audit';
import { englishSource, chunks } from '../src/i18n/content/source';
import { CONTENT_KINDS, type ContentPack } from '../src/i18n/content/schema';
import { lzLesson, lzMission, lzFormula, lzQuestion } from '../src/i18n/content';
import { lzUnit } from '../src/i18n/units';
import { fold, matches } from '../src/i18n/search';
import { FORMULAS, MISSIONS, englishTracks, getTracks, liveLessons, examPool, EXAM_POOLS } from '../src/content';
import { parseNum, isCorrect } from '../src/engine/assessment';
import { searchLessons } from '../src/engine/lessonSearch';
import type { Lesson, Question } from '../src/types';

class FakeStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}

registerPack('ru', ruPack);
const src = englishSource();
const ruContent = ruPack.content as ContentPack;
afterEach(() => setLocaleSync('en'));

/** The parts of a question that decide whether an answer is right. Translations must never change them. */
function answerKey(q: Question): unknown {
  switch (q.type) {
    case 'mcq': return { type: q.type, n: q.options.length };
    case 'tf': return { type: q.type, answer: q.answer };
    case 'num': return { type: q.type, answer: q.answer, tol: q.tol };
    case 'order': return { type: q.type, n: q.items.length };
    case 'match': return { type: q.type, n: q.pairs.length };
  }
}

describe('language choice and persistence', () => {
  let ls: FakeStorage;
  beforeEach(() => { ls = new FakeStorage(); vi.stubGlobal('localStorage', ls); vi.resetModules(); });
  afterEach(() => vi.unstubAllGlobals());

  it('asks on first launch, and asks once an existing learner who has progress but no saved language', async () => {
    ls.setItem('skyward.v1', JSON.stringify({ marker: 'existing progress' }));
    const picker = await import('../src/components/LanguagePicker');
    expect(picker.needsLanguageChoice()).toBe(true);
    const core = await import('../src/i18n/core');
    await core.setLocale('ru');
    expect(ls.getItem(LANG_KEY)).toBe('ru');
    expect(picker.needsLanguageChoice()).toBe(false);
    // Choosing a language never touches the progress record.
    expect(ls.getItem('skyward.v1')).toBe(JSON.stringify({ marker: 'existing progress' }));
  });

  it('restores the saved language at start-up and sets <html lang>', async () => {
    ls.setItem(LANG_KEY, 'ru');
    const core = await import('../src/i18n/core');
    await core.initLocale();
    expect(core.getLocale()).toBe('ru');
    if (typeof document !== 'undefined') expect(document.documentElement.lang).toBe('ru');
    await core.setLocale('en');
    expect(ls.getItem(LANG_KEY)).toBe('en');
  });

  it('ignores an unknown saved value instead of failing', async () => {
    ls.setItem(LANG_KEY, 'de');
    const core = await import('../src/i18n/core');
    expect(core.savedLocale()).toBeNull();
    await core.initLocale();
    expect(core.getLocale()).toBe('en');
  });
});

describe('one progress for both languages', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', new FakeStorage()); vi.resetModules(); });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps completed lessons, XP and ids when the language changes', async () => {
    const store = await import('../src/store/progress');
    const core = await import('../src/i18n/core');
    core.registerPack('ru', ruPack);
    store.actions.assessment('math-arithmetic', 1, true);
    const before = JSON.stringify(store.getProgress());
    core.setLocaleSync('ru');
    expect(JSON.stringify(store.getProgress())).toBe(before);
    core.setLocaleSync('en');
    expect(JSON.stringify(store.getProgress())).toBe(before);
  });

  it('shows the same lessons, in the same order, with the same ids, in both languages', () => {
    const ids = (tracks: ReturnType<typeof getTracks>) => tracks.map((tr) => [tr.id, tr.modules.map((m) => [m.id, m.lessons.map((l) => l.id)])]);
    const english = ids(getTracks());
    setLocaleSync('ru');
    expect(ids(getTracks())).toEqual(english);
    expect(liveLessons()).toHaveLength(239);
    expect(MISSIONS.map(lzMission).map((m) => m.id)).toEqual(MISSIONS.map((m) => m.id));
  });
});

describe('Russian translation completeness (no silent English fallback)', () => {
  const { issues, coverage } = auditContent(src, ruContent);

  it('translates every content entry of every kind, with no issue', () => {
    const summary = coverage.filter((c) => c.translated !== c.entries).map((c) => `${c.kind}: ${c.translated}/${c.entries}`);
    expect(summary, issues.slice(0, 20).map((i) => `[${i.code}] ${i.area} ${i.id} ${i.path}: ${i.detail}`).join('\n')).toEqual([]);
    expect(issues).toEqual([]);
  });

  it('covers the whole curriculum: 239 lessons, 281 missions, every formula', () => {
    expect(Object.keys(src.lessons)).toHaveLength(239);
    expect(Object.keys(src.missions)).toHaveLength(281);
    expect(Object.keys(src.formulas)).toHaveLength(FORMULAS.length);
    for (const kind of CONTENT_KINDS) expect(Object.keys(ruContent[kind]).sort(), kind).toEqual(Object.keys(src[kind]).sort());
  });

  it('keeps every file in a known folder and defines every id once', () => {
    const seen = new Map<string, string>();
    const known = new Set(chunks(src).map(([k, n]) => `${k}/${n}`));
    for (const [path, data] of Object.entries(ruContentFiles)) {
      const key = path.split('/').slice(-2).join('/').replace(/\.json$/, '');
      expect(known.has(key), `${path} is not an English chunk`).toBe(true);
      const kind = key.split('/')[0];
      for (const id of Object.keys(data)) {
        expect(seen.get(`${kind}:${id}`), `${kind}:${id} is defined twice`).toBeUndefined();
        seen.set(`${kind}:${id}`, path);
      }
    }
  });

  it('has every UI string in Russian, with the same placeholders and all Russian plural forms', () => {
    expect(auditUi(en, ru)).toEqual([]);
  });

  it('has no hard-coded English in components', () => {
    const files = import.meta.glob<string>('../src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
    const found = Object.entries(files).flatMap(([f, text]) => scanSource(f, text));
    expect(found.map((x) => `${x.file}:${x.line} ${x.text}`)).toEqual([]);
  });

  it('translates every unit shown with a formula or numeric answer', () => {
    const units = new Set<string>();
    for (const f of FORMULAS) { units.add(f.out.unit); for (const v of f.vars) units.add(v.unit); }
    for (const l of liveLessons()) for (const q of [...l.practice, ...l.assessment]) if (q.type === 'num') units.add(q.unit);
    const missing = [...units].filter((u) => /[a-z]{2,}/i.test(u) && lzUnit(u, 'ru') === u && !['psi', 'NM', 'FL'].includes(u));
    expect(missing).toEqual([]);
  });

  it('the audit itself catches changed numbers and untranslated text', () => {
    expect(missingNumbers('Climb at 1,500 ft/min to 3.5 km', 'Набор 1 500 фут/мин до 3,5 км')).toEqual([]);
    expect(missingNumbers('Climb at 1,500 ft/min', 'Набор 1 400 фут/мин')).toEqual([1500]);
    expect(needsTranslation('cos 30° = 0.866')).toBe(false);
    expect(needsTranslation('Say "ready for departure" when ready')).toBe(true);
  });
});

describe('answers and formulas are the same in both languages', () => {
  it('keeps every lesson question gradeable exactly as in English', () => {
    const english = new Map(englishTracks().flatMap((tr) => tr.modules.flatMap((m) => m.lessons)).map((l) => [l.id, l as Lesson]));
    setLocaleSync('ru');
    for (const l of liveLessons()) {
      const e = english.get(l.id)!;
      const ruL = lzLesson(e);
      const enQs = [...e.practice, ...e.assessment];
      const ruQs = [...ruL.practice, ...ruL.assessment];
      expect(ruQs.map((q) => q.id), l.id).toEqual(enQs.map((q) => q.id));
      ruQs.forEach((q, i) => {
        expect(answerKey(q), q.id).toEqual(answerKey(enQs[i]));
        if (q.type === 'mcq') expect(new Set(q.options).size, `${q.id} has duplicate options`).toBe(q.options.length);
        if (q.type === 'num') expect(isCorrect(q, String(q.answer).replace('.', ','))).toBe(true);
      });
    }
  });

  it('keeps exam pools identical (ids and answers)', () => {
    const english = EXAM_POOLS.map((p) => examPool(p).map((q) => [q.id, answerKey(q)]));
    setLocaleSync('ru');
    expect(EXAM_POOLS.map((p) => examPool(p).map((q) => [q.id, answerKey(q)]))).toEqual(english);
  });

  it('computes every calculator to the same result, with variables in the same order', () => {
    setLocaleSync('ru');
    for (const f of FORMULAS) {
      const r = lzFormula(f);
      expect(r.vars.map((v) => v.sym), f.id).toEqual(f.vars.map((v) => v.sym));
      expect(r.expr, f.id).toBe(f.expr);
      const sample = Object.fromEntries(f.vars.map((v) => [v.sym, v.def]));
      const a = f.compute(sample); const b = r.compute(sample);
      if (Number.isNaN(a)) expect(Number.isNaN(b)).toBe(true); else expect(b, f.id).toBe(a);
    }
  });

  it('keeps mission objectives and numbers', () => {
    setLocaleSync('ru');
    for (const m of MISSIONS) {
      const r = lzMission(m);
      expect(r.id).toBe(m.id);
      expect(r.lessonId).toBe(m.lessonId);
      expect(missingNumbers(m.objective, r.objective), m.id).toEqual([]);
    }
  });

  it('keeps Aviation English answer options in English, where the English is assessed', () => {
    const english = examPool('Aviation English');
    setLocaleSync('ru');
    for (const e of english) {
      const r = lzQuestion(e);
      if (e.type === 'mcq' && r.type === 'mcq') expect(r.options, e.id).toEqual(e.options);
    }
  });
});

describe('Russian numbers and plurals', () => {
  it('accepts a decimal comma (and a point) in Russian, never misreading 1,5 as 15', () => {
    expect(parseNum('3,5', 'ru')).toBe(3.5);
    expect(parseNum('3.5', 'ru')).toBe(3.5);
    expect(parseNum('1 234,5', 'ru')).toBe(1234.5);
    expect(parseNum('−12,25', 'ru')).toBe(-12.25);
    expect(parseNum('1,234.5', 'ru')).toBeNaN();
    expect(parseNum('1,2,3', 'ru')).toBeNaN();
    expect(parseNum('3.5', 'en')).toBe(3.5);
  });

  it('formats numbers the Russian way', () => {
    expect(fmtNum(1234.5, undefined, 'ru').replace(/\s/g, ' ')).toBe('1 234,5');
    expect(fmtNum(1234.5, undefined, 'en')).toBe('1,234.5');
  });

  it('uses the right Russian plural form', () => {
    setLocaleSync('ru');
    expect(getLocale()).toBe('ru');
    expect(t('common.lessons', { n: 1 })).toBe('1 урок');
    expect(t('common.lessons', { n: 2 })).toBe('2 урока');
    expect(t('common.lessons', { n: 5 })).toBe('5 уроков');
    expect(t('common.lessons', { n: 21 })).toBe('21 урок');
    expect(pluralForm(1.5, 'ru')).toBe('other');
    setLocaleSync('en');
    expect(t('common.lessons', { n: 1 })).toBe('1 lesson');
    expect(t('common.lessons', { n: 3 })).toBe('3 lessons');
  });

  it('shows the key, not English, when a dynamic key is missing (so the audit can find it)', () => {
    setLocaleSync('ru');
    expect(tAny('does.not.exist')).toBe('does.not.exist');
  });
});

describe('search in both languages', () => {
  const entries = () => getTracks().flatMap((track) => track.modules.flatMap((module) => module.lessons.filter((l): l is Lesson => !l.planned).map((lesson) => ({ lesson, track, module }))));

  it('folds case and ё', () => {
    expect(fold('Ёмкость БАКА')).toBe('емкость бака');
    expect(matches('Ёмкость топливного бака', 'емкость')).toBe(true);
  });

  it('finds lessons by Russian words, by their English title and by an abbreviation in Russian mode', () => {
    setLocaleSync('ru');
    const ids = (q: string) => searchLessons(entries(), q).map((h) => h.lesson.id);
    expect(ids('геометрия')).toContain('math-geometry');
    expect(ids('геометрии')).toContain('math-geometry');
    expect(ids('geometry')).toContain('math-geometry');
    expect(ids('газотурбинные двигатели').concat(ids('gas turbine'))).toContain('atpl-gas-turbine-engines');
  });

  it('still finds lessons by English words in English mode', () => {
    expect(searchLessons(entries(), 'geometry').map((h) => h.lesson.id)).toContain('math-geometry');
  });
});
