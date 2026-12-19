// Educational descriptions of the aircraft components shown in the 3D hangar. Pure data: no three.js here, so the
// text can be tested and shown without loading the 3D code. The aircraft are simplified game models, not real types.
import type { GameAircraft } from '../types';
import { t } from '../i18n/core';

export type PartId = 'fuselage' | 'cockpit' | 'wing' | 'aileron' | 'flap' | 'stabiliser' | 'elevator' | 'fin' | 'rudder' | 'engine' | 'gear';
export interface PartInfo { id: PartId; name: string; /** What it is. */ what: string; /** What it does in flight. */ why: string }
type Kind = GameAircraft['kind'];

/** The engine row in the current language, by aircraft kind. */
const engine = (kind: Kind) => ({ name: t(`hangar.engine.${kind}.name`), what: t(`hangar.engine.${kind}.what`), why: t(`hangar.engine.${kind}.why`) });

/** The components of an aircraft of this kind, described in the current language (looked up on every call). */
export function partsFor(kind: Kind, highWing = false): PartInfo[] {
  const swept = kind === 'jet' || kind === 'airliner';
  const e = engine(kind);
  const plain = (id: 'cockpit' | 'aileron' | 'flap' | 'stabiliser' | 'elevator' | 'fin' | 'rudder' | 'gear'): PartInfo => ({
    id, name: t(`hangar.part.${id}.name`), what: t(`hangar.part.${id}.what`), why: t(`hangar.part.${id}.why`),
  });
  return [
    { id: 'fuselage', name: t('hangar.part.fuselage.name'), what: t('hangar.part.fuselage.what'), why: kind === 'airliner' ? t('hangar.part.fuselage.whyAirliner') : t('hangar.part.fuselage.why') },
    plain('cockpit'),
    { id: 'wing', name: t('hangar.part.wing.name'), what: swept ? t('hangar.part.wing.whatSwept') : highWing ? t('hangar.part.wing.whatHigh') : t('hangar.part.wing.whatLow'), why: swept ? t('hangar.part.wing.whySwept') : t('hangar.part.wing.why') },
    plain('aileron'),
    plain('flap'),
    plain('stabiliser'),
    plain('elevator'),
    plain('fin'),
    plain('rudder'),
    { id: 'engine', name: e.name, what: e.what, why: e.why },
    plain('gear'),
  ];
}

export const PART_IDS: PartId[] = ['fuselage', 'cockpit', 'wing', 'aileron', 'flap', 'stabiliser', 'elevator', 'fin', 'rudder', 'engine', 'gear'];
