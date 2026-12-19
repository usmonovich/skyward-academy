// Pure lesson search used by the lesson finder. Matches every word of the query against the lesson title,
// its module and track names and its objectives, ranking title matches first.
// Works in both languages: text is folded (case, accents, ё/е), Russian query words are lightly stemmed (so
// «скорости» finds «скорость»), each lesson is also searchable by its English title and objectives, and glossary
// synonyms let an abbreviation or a word in the other language find the lesson (ВПП ↔ runway, TAS ↔ истинная …).
import type { Lesson, Module, Track } from '../types';
import { englishTracks } from '../content';
import { expandQuery, fold, queryWords } from '../i18n/search';

export interface LessonEntryRef { lesson: Lesson; track: Track; module: Module }
export interface LessonHit extends LessonEntryRef { score: number }

let enCache: { src: Track[]; byId: Map<string, Lesson> } | null = null;
/** The English version of every lesson, by id (built once per version of the English tracks). */
function englishLessons(): Map<string, Lesson> {
  const src = englishTracks();
  if (enCache?.src === src) return enCache.byId;
  const byId = new Map<string, Lesson>();
  for (const t of src) for (const m of t.modules) for (const l of m.lessons) if (!l.planned && !byId.has(l.id)) byId.set(l.id, l as Lesson);
  enCache = { src, byId };
  return byId;
}

/** How well one folded search word (or synonym) matches: 4 word start in a title, 3 inside a title, 1 in the context, 0 none. */
function wordScore(w: string, titles: string[], context: string): number {
  let best = 0;
  for (const title of titles) {
    if (title.startsWith(w) || title.includes(` ${w}`)) return 4;
    if (title.includes(w)) best = 3;
  }
  if (best) return best;
  return context.includes(w) ? 1 : 0;
}

export function searchLessons(entries: LessonEntryRef[], query: string, limit = 8): LessonHit[] {
  const words = queryWords(query);
  if (!words.length) return [];
  // Synonyms per query word (an abbreviation or the other-language term), and for glossary terms of several words
  // that the query names (a word covered by such a term may be found through the term's synonyms).
  const raw = fold(query).split(' ').filter(Boolean);
  const wordSyn = raw.map((w) => expandQuery(w).filter((x) => x !== w));
  const querySyn = expandQuery(query);
  const covered = words.map((w) => querySyn.some((term) => ` ${term}`.includes(` ${w}`)));
  const en = englishLessons();
  const hits: LessonHit[] = [];
  for (const e of entries) {
    const enLesson = en.get(e.lesson.id);
    const titles = [fold(e.lesson.title)];
    if (enLesson && enLesson.title !== e.lesson.title) titles.push(fold(enLesson.title));
    const objectives = enLesson && enLesson !== e.lesson ? [...e.lesson.objectives, ...enLesson.objectives] : e.lesson.objectives;
    const context = ` ${fold(`${e.module.title} ${e.track.title} ${objectives.join(' ')}`)}`;
    const synScore = (list: string[]) => list.reduce((best, syn) => Math.max(best, Math.min(3, wordScore(syn, titles, context))), 0);
    let phrase: number | undefined;
    let score = 0;
    let all = true;
    for (let i = 0; i < words.length; i++) {
      let s = wordScore(words[i], titles, context);
      if (!s) s = synScore(wordSyn[i] ?? []);
      if (!s && covered[i]) s = phrase ??= synScore(querySyn);
      if (!s) { all = false; break; }
      score += s;
    }
    if (all) hits.push({ ...e, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.lesson.title.localeCompare(b.lesson.title)).slice(0, limit);
}
