// Translation overlays for the curriculum and the game. The English content in src/content stays the single source of
// structure: ids, answers, numbers, formulas, option order and progression. A translation only supplies text, keyed
// by stable ids, in exactly the shape the extractors below produce from the English source.
//
// Workflow: `npm run i18n:extract` writes the English catalogues (i18n-src/en/<kind>/<chunk>.json) with these
// extractors; a translator writes src/i18n/<locale>/content/<kind>/<chunk>.json with the same keys and array lengths;
// `npm run i18n:audit` (and tests/i18n.test.ts) checks every entry against the English source.
import type { Example, EncyclopediaEntry, Formula, GameAircraft, Lesson, MissionDef, Question, Section, Term, Track } from '../../types';
import type { Explorer } from '../../content/explorers';
import type { AtcScenario, EnglishExercise, ListeningPassage } from '../../content/english';

/* ------------------------------------------------------------------ overlay types */

/** A translated question. Option, item and pair arrays keep the English order (options[0] stays the correct answer). */
export interface QTr { prompt: string; explain: string; hint?: string; options?: string[]; items?: string[]; pairs?: [string, string][] }
/** Aviation English question: only the instruction and the feedback are translated; the English being assessed stays English. */
export interface EnQTr { prompt: string; explain: string; hint?: string }
export interface SectionTr { h: string; body: string[]; note?: string }
export interface ExampleTr { title: string; steps: string[] }
export interface LessonTr { title: string; objectives: string[]; intro: string; simple: string; sections: SectionTr[]; examples: ExampleTr[]; questions: Record<string, QTr> }
export interface ModuleTr { title: string; phase?: string; planned?: Record<string, string> }
export interface TrackTr { title: string; short: string; blurb: string; note?: string; modules: Record<string, ModuleTr> }
export interface MissionTr { title: string; objective: string; briefing: string; outcome: string; concept?: string; messages?: string[] }
export interface FormulaTr { name: string; topic: string; plain: string; vars: string[]; out: string; altUnits?: string; valid: string; example: string; real: string; aviation: string; mistakes: string[] }
export interface TermTr { term: string; def: string; tech: string; example: string; context: string; cat: string }
export interface EncTr { name: string; category: string; summary: string; components: string[]; specs: [string, string][]; systems: string[]; note: string }
export interface ExplorerTr { title: string; note: string; items: { name: string; facts: [string, string][]; text: string }[] }
export interface AircraftTr { cls: string; blurb: string }
export interface EnExerciseTr { title: string; blurb: string }
export interface EnStageTr { title: string; focus: string; topics: string[] }
export interface AtcTr { title: string; level: string; intro: string; steps: { situation?: string; labels: string[] }[] }

/** Every kind of overlay, by folder name under src/i18n/<locale>/content/. */
export interface ContentPack {
  lessons: Record<string, LessonTr>;
  tracks: Record<string, TrackTr>;
  topics: Record<string, string>;
  missions: Record<string, MissionTr>;
  formulas: Record<string, FormulaTr>;
  terms: Record<string, TermTr>;
  encyclopedia: Record<string, EncTr>;
  explorers: Record<string, ExplorerTr>;
  aircraft: Record<string, AircraftTr>;
  facts: Record<string, string>;
  bank: Record<string, QTr>;
  englishQuestions: Record<string, EnQTr>;
  englishExercises: Record<string, EnExerciseTr>;
  englishStages: Record<string, EnStageTr>;
  listening: Record<string, string>;
  atc: Record<string, AtcTr>;
}
export type ContentKind = keyof ContentPack;
export const CONTENT_KINDS: ContentKind[] = ['lessons', 'tracks', 'topics', 'missions', 'formulas', 'terms', 'encyclopedia', 'explorers', 'aircraft', 'facts', 'bank', 'englishQuestions', 'englishExercises', 'englishStages', 'listening', 'atc'];
export const emptyPack = (): ContentPack => Object.fromEntries(CONTENT_KINDS.map((k) => [k, {}])) as unknown as ContentPack;

/* ------------------------------------------------------------------ extractors (English source -> overlay shape) */

const opt = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export function extractQuestion(q: Question): QTr {
  const base = { prompt: q.prompt, explain: q.explain, hint: q.hint };
  switch (q.type) {
    case 'mcq': return opt({ ...base, options: [...q.options] });
    case 'order': return opt({ ...base, items: [...q.items] });
    case 'match': return opt({ ...base, pairs: q.pairs.map(([a, b]) => [a, b] as [string, string]) });
    default: return opt(base);
  }
}
export const extractEnglishQuestion = (q: Question): EnQTr => opt({ prompt: q.prompt, explain: q.explain, hint: q.hint });

export function extractLesson(l: Lesson): LessonTr {
  return {
    title: l.title, objectives: [...l.objectives], intro: l.intro, simple: l.simple,
    sections: l.sections.map((s) => opt({ h: s.h, body: [...s.body], note: s.note })),
    examples: l.examples.map((e) => ({ title: e.title, steps: [...e.steps] })),
    questions: Object.fromEntries([...l.practice, ...l.assessment].map((q) => [q.id, extractQuestion(q)])),
  };
}

export function extractTrack(t: Track): TrackTr {
  return opt({
    title: t.title, short: t.short, blurb: t.blurb, note: t.note,
    modules: Object.fromEntries(t.modules.map((m) => {
      const planned = Object.fromEntries(m.lessons.filter((l) => l.planned).map((l) => [l.id, l.title]));
      return [m.id, opt({ title: m.title, phase: m.phase, planned: Object.keys(planned).length ? planned : undefined })];
    })),
  });
}

export function extractMission(m: MissionDef, stageTexts: Set<string>): MissionTr {
  const messages = (m.messages ?? []).map((x) => x.text).filter((x) => !stageTexts.has(x));
  return opt({ title: m.title, objective: m.objective, briefing: m.briefing, outcome: m.outcome, concept: m.concept, messages: messages.length ? messages : undefined });
}

export function extractFormula(f: Formula): FormulaTr {
  return opt({
    name: f.name, topic: f.topic, plain: f.plain, vars: f.vars.map((v) => v.name), out: f.out.name, altUnits: f.altUnits,
    valid: f.valid, example: f.example, real: f.real, aviation: f.aviation, mistakes: [...f.mistakes],
  });
}
export const extractTerm = (t: Term): TermTr => ({ term: t.term, def: t.def, tech: t.tech, example: t.example, context: t.context, cat: t.cat });
export const extractEncyclopedia = (e: EncyclopediaEntry): EncTr => ({
  name: e.name, category: e.category, summary: e.summary, components: [...e.components], specs: e.specs.map(([a, b]) => [a, b] as [string, string]), systems: [...e.systems], note: e.note,
});
export const extractExplorer = (x: Explorer): ExplorerTr => ({
  title: x.title, note: x.note, items: x.items.map((i) => ({ name: i.name, facts: i.facts.map(([a, b]) => [a, b] as [string, string]), text: i.text })),
});
export const extractAircraft = (a: GameAircraft): AircraftTr => ({ cls: a.cls, blurb: a.blurb });
export const extractEnExercise = (e: EnglishExercise): EnExerciseTr => ({ title: e.title, blurb: e.blurb });
export const extractEnStage = (s: { title: string; focus: string; topics: string[] }): EnStageTr => ({ title: s.title, focus: s.focus, topics: [...s.topics] });
export const extractAtc = (a: AtcScenario): AtcTr => ({
  title: a.title, level: a.level, intro: a.intro,
  steps: a.steps.map((s) => opt({ situation: s.situation, labels: s.required.map((r) => r.label) })),
});
export const extractListeningTitle = (p: ListeningPassage) => p.title;

/* ------------------------------------------------------------------ appliers (English object + overlay -> localized object) */

/** Takes an array from the overlay only when it has the English length, so a malformed entry can never shift answers. */
const same = <T>(tr: T[] | undefined, src: readonly unknown[]): tr is T[] => Array.isArray(tr) && tr.length === src.length;

export function applyQuestion(q: Question, tr: QTr | EnQTr | undefined): Question {
  if (!tr) return q;
  const out = { ...q, prompt: tr.prompt || q.prompt, explain: tr.explain || q.explain, hint: q.hint && tr.hint ? tr.hint : q.hint } as Question;
  const t = tr as QTr;
  if (out.type === 'mcq' && same(t.options, out.options) && new Set(t.options).size === t.options.length) out.options = [...t.options];
  if (out.type === 'order' && same(t.items, out.items) && new Set(t.items).size === t.items.length) out.items = [...t.items];
  if (out.type === 'match' && same(t.pairs, out.pairs) && new Set(t.pairs.map((p) => p[0])).size === t.pairs.length) out.pairs = t.pairs.map(([a, b]) => [a, b] as [string, string]);
  return out;
}

export function applyLesson(l: Lesson, tr: LessonTr | undefined): Lesson {
  if (!tr) return l;
  const sections: Section[] = l.sections.map((s, i) => {
    const st = tr.sections?.[i];
    if (!st) return s;
    return { ...s, h: st.h || s.h, body: same(st.body, s.body) ? [...st.body] : s.body, note: s.note && st.note ? st.note : s.note };
  });
  const examples: Example[] = l.examples.map((e, i) => {
    const et = tr.examples?.[i];
    return et ? { title: et.title || e.title, steps: same(et.steps, e.steps) ? [...et.steps] : e.steps } : e;
  });
  const q = (x: Question) => applyQuestion(x, tr.questions?.[x.id]);
  return {
    ...l, title: tr.title || l.title, objectives: same(tr.objectives, l.objectives) ? [...tr.objectives] : l.objectives,
    intro: tr.intro || l.intro, simple: tr.simple || l.simple, sections, examples,
    practice: l.practice.map(q), assessment: l.assessment.map(q),
  };
}

export function applyMission(m: MissionDef, tr: MissionTr | undefined, stage: (text: string) => string | undefined): MissionDef {
  const own = [...(tr?.messages ?? [])];
  const ownCount = (m.messages ?? []).filter((x) => stage(x.text) === undefined).length;
  const useOwn = own.length === ownCount;
  let k = 0;
  const messages = m.messages?.map((x) => {
    const s = stage(x.text);
    if (s !== undefined) return { ...x, text: s };
    const text = useOwn ? own[k++] : undefined;
    return text ? { ...x, text } : x;
  });
  if (!tr) return messages ? { ...m, messages } : m;
  return { ...m, title: tr.title || m.title, objective: tr.objective || m.objective, briefing: tr.briefing || m.briefing, outcome: tr.outcome || m.outcome, concept: m.concept && tr.concept ? tr.concept : m.concept, messages };
}

export function applyFormula(f: Formula, tr: FormulaTr | undefined): Formula {
  if (!tr) return f;
  return {
    ...f, name: tr.name || f.name, topic: tr.topic || f.topic, plain: tr.plain || f.plain,
    vars: f.vars.map((v, i) => ({ ...v, name: same(tr.vars, f.vars) ? tr.vars[i] : v.name })),
    out: { ...f.out, name: tr.out || f.out.name }, altUnits: f.altUnits && tr.altUnits ? tr.altUnits : f.altUnits,
    valid: tr.valid || f.valid, example: tr.example || f.example, real: tr.real || f.real, aviation: tr.aviation || f.aviation,
    mistakes: same(tr.mistakes, f.mistakes) ? [...tr.mistakes] : f.mistakes,
  };
}

export const applyTerm = (t: Term, tr: TermTr | undefined): Term => (tr ? { ...t, ...tr } : t);
export const applyEncyclopedia = (e: EncyclopediaEntry, tr: EncTr | undefined): EncyclopediaEntry => (!tr ? e : {
  ...e, name: tr.name || e.name, category: tr.category || e.category, summary: tr.summary || e.summary,
  components: same(tr.components, e.components) ? [...tr.components] : e.components,
  specs: same(tr.specs, e.specs) ? tr.specs.map(([a, b]) => [a, b] as [string, string]) : e.specs,
  systems: same(tr.systems, e.systems) ? [...tr.systems] : e.systems, note: tr.note || e.note,
});
export function applyExplorer(x: Explorer, tr: ExplorerTr | undefined): Explorer {
  if (!tr) return x;
  return {
    ...x, title: tr.title || x.title, note: tr.note || x.note,
    items: x.items.map((it, i) => {
      const t = same(tr.items, x.items) ? tr.items[i] : undefined;
      if (!t) return it;
      return { ...it, name: t.name || it.name, text: t.text || it.text, facts: same(t.facts, it.facts) ? t.facts.map(([a, b]) => [a, b] as [string, string]) : it.facts };
    }),
  };
}
export const applyAircraft = (a: GameAircraft, tr: AircraftTr | undefined): GameAircraft => (tr ? { ...a, cls: tr.cls || a.cls, blurb: tr.blurb || a.blurb } : a);
export const applyAtc = (a: AtcScenario, tr: AtcTr | undefined): AtcScenario => (!tr ? a : {
  ...a, title: tr.title || a.title, level: tr.level || a.level, intro: tr.intro || a.intro,
  steps: a.steps.map((s, i) => {
    const st = tr.steps?.[i];
    if (!st) return s;
    return { ...s, situation: s.situation && st.situation ? st.situation : s.situation, required: s.required.map((r, j) => ({ ...r, label: same(st.labels, s.required) ? st.labels[j] : r.label })) };
  }),
});
