// The stage notes extend.ts adds to every mission ("Stage 1, introduction: …") are UI strings, translated through
// the flight.stage.* keys rather than once per mission.
import { stageMessages } from '../../content/extend';
import type { MissionDef } from '../../types';

let map: Map<string, string> | null = null;
/** English stage text -> UI key. */
export function stageTextKeys(): Map<string, string> {
  if (map) return map;
  const probe = (landing: boolean) => stageMessages({ messages: [], landing } as unknown as MissionDef).map((m) => m.text);
  const [s1, s2, s3, fin] = probe(false);
  const land = probe(true)[3];
  map = new Map([[s1, 'flight.stage.intro'], [s2, 'flight.stage.main'], [s3, 'flight.stage.challenge'], [fin, 'flight.stage.finish'], [land, 'flight.stage.finishLanding']]);
  return map;
}
