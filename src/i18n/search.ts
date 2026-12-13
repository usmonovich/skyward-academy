// Search helpers for both languages: case and accent folding, ё/е folding, a light Russian stemmer (so «скорости»
// finds «скорость») and glossary synonyms, so a Russian word finds English text and an English abbreviation finds
// Russian text (ВПП ↔ runway, TAS ↔ истинная воздушная скорость).
import { synonymGroups } from './glossary';

/** Lower case, no accents, ё -> е, punctuation to spaces. */
export function fold(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9а-я]+/g, ' ').trim();
}

const RU_ENDINGS = /(ями|ами|ого|его|ому|ему|ыми|ими|иях|ях|ах|ой|ей|ий|ый|ая|яя|ое|ее|ые|ие|ую|юю|ов|ев|ом|ем|ам|ям|ии|ия|ию|ие|ью|ть|а|я|о|е|ы|и|у|ю|ь|й)$/;
/** A crude Russian stem: drops one common ending from words longer than four letters. English words are kept whole. */
export function stem(word: string): string {
  if (!/[а-я]/.test(word) || word.length <= 4) return word;
  return word.replace(RU_ENDINGS, '');
}

/** Search words of a query, folded and stemmed. */
export const queryWords = (q: string): string[] => fold(q).split(' ').filter(Boolean).map(stem);

let groups: string[][] | null = null;
/** Extra words to search for: the other-language names and abbreviations of any glossary term the query mentions. */
export function expandQuery(q: string): string[] {
  groups ??= synonymGroups().map((g) => g.map(fold));
  const fq = ` ${fold(q)} `;
  const extra = new Set<string>();
  for (const g of groups) {
    const hit = g.some((term) => term.length > 1 && (fq.includes(` ${term} `) || (term.length > 4 && fq.includes(` ${term.slice(0, -1)}`))));
    if (hit) for (const term of g) extra.add(term);
  }
  return [...extra];
}

/** True when every word of the query occurs (as a word start) in the text, or the query matches a synonym that does. */
export function matches(text: string, q: string): boolean {
  const hay = ` ${fold(text)}`;
  const words = queryWords(q);
  if (!words.length) return true;
  if (words.every((w) => hay.includes(` ${w}`) || (w.length > 2 && hay.includes(w)))) return true;
  return expandQuery(q).some((term) => hay.includes(` ${term}`));
}
