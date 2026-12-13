// The English source catalogue: every translatable string of the built-in content, in overlay shape, keyed by id.
// Used by the extraction script (to give translators their files), by the audit (to compare each translation with
// its English source) and by the coverage report. Pure: no Node APIs, so it type-checks with the app.
import { ATPL_BANK, CPL_BANK, PPL_BANK } from '../../content/bank';
import { ATC_SCENARIOS, ENGLISH_BANK, EN_EXERCISES, EN_STAGES, LISTENING } from '../../content/english';
import { EXPLORERS } from '../../content/explorers';
import { FORMULAS } from '../../content/formulas';
import { MISSIONS } from '../../content/missions';
import { stageTextKeys } from './stages';
import { ENCYCLOPEDIA, FACTS, GAME_AIRCRAFT, GLOSSARY } from '../../content/reference';
import { BASE_TRACKS } from '../../content/tracks';
import type { Lesson } from '../../types';
import {
  type ContentKind, type ContentPack, emptyPack, extractAircraft, extractAtc, extractEncyclopedia, extractEnExercise, extractEnStage,
  extractEnglishQuestion, extractExplorer, extractFormula, extractLesson, extractListeningTitle, extractMission, extractQuestion, extractTerm, extractTrack,
} from './schema';

/** Built-in lessons once each (a lesson listed in two courses is translated once). */
export function builtInLessons(): Lesson[] {
  const seen = new Map<string, Lesson>();
  for (const t of BASE_TRACKS) for (const m of t.modules) for (const l of m.lessons) if (!l.planned && !seen.has(l.id)) seen.set(l.id, l);
  return [...seen.values()];
}

/** Every English question topic shown to the learner (lesson, bank and Aviation English topics). Topics are ids in progress records, so only their display is translated. */
export function questionTopics(): string[] {
  const set = new Set<string>();
  for (const l of builtInLessons()) for (const q of [...l.practice, ...l.assessment]) if (q.topic) set.add(q.topic);
  for (const q of [...PPL_BANK, ...CPL_BANK, ...ATPL_BANK, ...ENGLISH_BANK, ...LISTENING.flatMap((p) => p.questions)]) if (q.topic) set.add(q.topic);
  return [...set].sort();
}

export function englishSource(): ContentPack {
  const p = emptyPack();
  for (const l of builtInLessons()) p.lessons[l.id] = extractLesson(l);
  for (const t of BASE_TRACKS) p.tracks[t.id] = extractTrack(t);
  for (const topic of questionTopics()) p.topics[topic] = topic;
  const stages = new Set(stageTextKeys().keys());
  for (const m of MISSIONS) p.missions[m.id] = extractMission(m, stages);
  for (const f of FORMULAS) p.formulas[f.id] = extractFormula(f);
  for (const t of GLOSSARY) p.terms[t.id] = extractTerm(t);
  for (const e of ENCYCLOPEDIA) p.encyclopedia[e.id] = extractEncyclopedia(e);
  for (const x of EXPLORERS) p.explorers[x.id] = extractExplorer(x);
  for (const a of GAME_AIRCRAFT) p.aircraft[a.id] = extractAircraft(a);
  FACTS.forEach((f, i) => { p.facts[`fact-${i + 1}`] = f.text; });
  for (const q of [...PPL_BANK, ...CPL_BANK, ...ATPL_BANK]) p.bank[q.id] = extractQuestion(q);
  for (const q of [...ENGLISH_BANK, ...LISTENING.flatMap((x) => x.questions)]) p.englishQuestions[q.id] = extractEnglishQuestion(q);
  for (const e of EN_EXERCISES) p.englishExercises[e.id] = extractEnExercise(e);
  for (const s of EN_STAGES) p.englishStages[String(s.n)] = extractEnStage(s);
  for (const x of LISTENING) p.listening[x.id] = extractListeningTitle(x);
  for (const a of ATC_SCENARIOS) p.atc[a.id] = extractAtc(a);
  return p;
}

/**
 * How the English catalogue is split into translation files: lessons one file per lesson, missions and formulas in
 * groups, everything else one file per kind. Returns [kind, chunk name, ids].
 */
export function chunks(src: ContentPack = englishSource()): [ContentKind, string, string[]][] {
  const out: [ContentKind, string, string[]][] = [];
  const group = (kind: ContentKind, ids: string[], size: number, name: (i: number) => string) => {
    for (let i = 0; i < ids.length; i += size) out.push([kind, name(i / size + 1), ids.slice(i, i + size)]);
  };
  for (const id of Object.keys(src.lessons)) out.push(['lessons', id, [id]]);
  group('missions', Object.keys(src.missions), 20, (n) => `missions-${String(n).padStart(2, '0')}`);
  group('formulas', Object.keys(src.formulas), 15, (n) => `formulas-${String(n).padStart(2, '0')}`);
  group('bank', Object.keys(src.bank), 40, (n) => `bank-${n}`);
  group('englishQuestions', Object.keys(src.englishQuestions), 50, (n) => `english-questions-${n}`);
  group('explorers', Object.keys(src.explorers), 8, (n) => `explorers-${String(n).padStart(2, '0')}`);
  for (const kind of ['tracks', 'topics', 'terms', 'encyclopedia', 'aircraft', 'facts', 'englishExercises', 'englishStages', 'listening', 'atc'] as ContentKind[]) out.push([kind, kind, Object.keys(src[kind])]);
  return out;
}
