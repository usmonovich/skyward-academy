// Localized views of the built-in content. Each function takes the English object (the single source of ids, answers
// and numbers) and returns the same object with its text in the current language. Results are memoised per object
// and language, so screens can call these freely while rendering.
import type { EncyclopediaEntry, Formula, GameAircraft, Lesson, MissionDef, Question, Term, Track } from '../../types';
import type { Explorer } from '../../content/explorers';
import type { AtcScenario, EnglishExercise, ListeningPassage } from '../../content/english';
import { getLocale, getPack, tAny, type Locale } from '../core';
import {
  applyAircraft, applyAtc, applyEncyclopedia, applyExplorer, applyFormula, applyLesson, applyMission, applyQuestion, applyTerm,
  type ContentPack,
} from './schema';
import { stageTextKeys } from './stages';

/** The content overlays of the current language, or null for English. */
export function contentPack(l: Locale = getLocale()): ContentPack | null {
  if (l === 'en') return null;
  return (getPack(l)?.content as ContentPack | undefined) ?? null;
}

const memo = new WeakMap<object, Map<Locale, unknown>>();
function cached<T extends object>(obj: T, fn: (pack: ContentPack) => T): T {
  const pack = contentPack();
  if (!pack) return obj;
  const l = getLocale();
  let m = memo.get(obj);
  if (!m) { m = new Map(); memo.set(obj, m); }
  if (!m.has(l)) m.set(l, fn(pack));
  return m.get(l) as T;
}

export const lzLesson = (l: Lesson): Lesson => cached(l, (p) => applyLesson(l, p.lessons[l.id]));

/** Any question: lesson questions by their lesson, bank and Aviation English questions by id. */
export const lzQuestion = (q: Question): Question => cached(q, (p) => {
  if (q.lessonId && p.lessons[q.lessonId]?.questions[q.id]) return applyQuestion(q, p.lessons[q.lessonId].questions[q.id]);
  return applyQuestion(q, p.bank[q.id] ?? p.englishQuestions[q.id]);
});

/** A course with its own text, module titles, planned-lesson titles and (built-in) lessons localized. */
export function lzTrack(t: Track, isBuiltIn: (l: Lesson) => boolean = () => true): Track {
  return cached(t, (p) => {
    const tr = p.tracks[t.id];
    return {
      ...t, title: tr?.title || t.title, short: tr?.short || t.short, blurb: tr?.blurb || t.blurb, note: t.note && tr?.note ? tr.note : t.note,
      modules: t.modules.map((m) => {
        const mt = tr?.modules[m.id];
        return {
          ...m, title: mt?.title || m.title, phase: m.phase && mt?.phase ? mt.phase : m.phase,
          lessons: m.lessons.map((l) => (l.planned ? { ...l, title: mt?.planned?.[l.id] || l.title } : isBuiltIn(l) ? lzLesson(l) : l)),
        };
      }),
    };
  });
}

export const lzMission = (m: MissionDef): MissionDef => {
  const keys = stageTextKeys();
  return cached(m, (p) => applyMission(m, p.missions[m.id], (text) => (keys.has(text) ? tAny(keys.get(text)!) : undefined)));
};
export const lzFormula = (f: Formula): Formula => cached(f, (p) => applyFormula(f, p.formulas[f.id]));
export const lzTerm = (t: Term): Term => cached(t, (p) => applyTerm(t, p.terms[t.id]));
export const lzEncyclopedia = (e: EncyclopediaEntry): EncyclopediaEntry => cached(e, (p) => applyEncyclopedia(e, p.encyclopedia[e.id]));
export const lzExplorer = (x: Explorer): Explorer => cached(x, (p) => applyExplorer(x, p.explorers[x.id]));
export const lzAircraft = (a: GameAircraft): GameAircraft => cached(a, (p) => applyAircraft(a, p.aircraft[a.id]));
export const lzExercise = (e: EnglishExercise): EnglishExercise => cached(e, (p) => {
  const tr = p.englishExercises[e.id];
  return tr ? { ...e, title: tr.title || e.title, blurb: tr.blurb || e.blurb } : e;
});
export const lzStage = <S extends { n: number; title: string; focus: string; topics: string[] }>(s: S): S => cached(s, (p) => {
  const tr = p.englishStages[String(s.n)];
  return tr ? { ...s, title: tr.title || s.title, focus: tr.focus || s.focus, topics: tr.topics?.length === s.topics.length ? [...tr.topics] : s.topics } : s;
});
export const lzListening = (x: ListeningPassage): ListeningPassage => cached(x, (p) => ({ ...x, title: p.listening[x.id] || x.title, questions: x.questions.map(lzQuestion) }));
export const lzAtc = (a: AtcScenario): AtcScenario => cached(a, (p) => applyAtc(a, p.atc[a.id]));

/** A question topic for display. Topics stay English inside progress records (they are ids there). */
export const lzTopic = (topic: string): string => contentPack()?.topics[topic] || topic;
/** The daily fact, by its position in FACTS. */
export const lzFact = (index: number, english: string): string => contentPack()?.facts[`fact-${index + 1}`] || english;
