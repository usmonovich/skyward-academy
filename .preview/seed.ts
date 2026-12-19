// Preview only (not part of the app): lists every lesson and English exercise that gates a mission, to unlock them in a test profile.
import { MISSIONS } from '../src/content/missions';
import { gateEnglish, gateLessons } from '../src/game/browse';
const lessons = new Set<string>(); const english = new Set<string>();
for (const m of MISSIONS) { gateLessons(m).forEach((l) => lessons.add(l)); gateEnglish(m).forEach((e) => english.add(e)); }
console.log(JSON.stringify({ lessons: [...lessons], english: [...english] }));
