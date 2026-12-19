// Intentional English in the Russian version. Every exception is listed here with its reason, so the audit can tell
// a deliberate English string from a missing translation.
//
// Kept in English everywhere (never flagged, because they contain no ordinary English words): abbreviations such as
// ICAO, PPL, CPL, ATPL, METAR, TAF, VOR, ILS, QNH, ATIS, FL, NM; codes and formulas inside `code spans`; METAR/TAF
// strings; call signs and frequencies.
//
// Kept in English by design (not extracted for translation at all, so they cannot be flagged): Aviation English
// answer options, ordering items and matching pairs, listening transcripts, ATC transmissions, model readbacks and
// controller replies (the English being taught and assessed); formula expressions and variable symbols; aircraft
// type designations in the game (SA-1 Sparrow …); phonetic alphabet words; the source register (bibliographic
// titles of published documents, cited in their original language).

/** Areas and paths where an English proper name is the correct Russian text too. */
const RULES: { area: string; path: RegExp; reason: string }[] = [
  { area: 'encyclopedia', path: /^name$/, reason: 'Aircraft type names (Cessna 172 Skyhawk, ATR 72) are proper names and are written in Latin letters in Russian too.' },
];

/** Single entries, as "area:id:path". */
const ENTRIES: Record<string, string> = {
  'missions:m-atpl-special:title': 'The title is the GPWS aural alert "Terrain, Terrain", which pilots hear in English in every cockpit.',
};

export function allowedEnglish(area: string, id: string, path: string, en: string): boolean {
  if (ENTRIES[`${area}:${id}:${path}`]) return true;
  return RULES.some((r) => r.area === area && r.path.test(path) && en.length > 0);
}

/** For the coverage report. */
export const ALLOWLIST_DOC = { rules: RULES, entries: ENTRIES };
