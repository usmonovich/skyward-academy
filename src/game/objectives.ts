// A reusable link between what a lesson teaches and what the player does in the cockpit. Every mission is data; this table
// reads that data and names the learning objective each mechanic practises, so the briefing, the debrief and the tests all use
// one source. Adding a mechanic to the engine means adding one row here.
import type { MissionDef } from '../types';
import { t } from '../i18n/core';

export interface Mechanic {
  id: string;
  /** What the player does. */
  action: string;
  /** The learning objective it stands for. */
  practises: string;
  /** True when the mission data switches this mechanic on. */
  on: (m: MissionDef) => boolean;
}

type MechId = 'rings' | 'speed' | 'wind' | 'track' | 'terrain' | 'obstacles' | 'fuel' | 'energy' | 'takeoff' | 'landing' | 'goaround';

/** A mechanic row. Its action and objective text are looked up when read, so they follow the current language. */
const mech = (id: MechId, on: Mechanic['on']): Mechanic => ({
  id, on,
  get action() { return t(`report.mech.${id}.action`); },
  get practises() { return t(`report.mech.${id}.practises`); },
});

export const MECHANICS: Mechanic[] = [
  mech('rings', () => true),
  mech('speed', (m) => !!m.speedBand),
  mech('wind', (m) => !!m.wind || !!m.lateral),
  mech('track', (m) => !!m.lateral?.waypoints),
  mech('terrain', (m) => !!m.terrain),
  mech('obstacles', (m) => m.obstacles.density > 0),
  mech('fuel', (m) => !!m.fuel),
  mech('energy', (m) => !!m.energy),
  mech('takeoff', (m) => !!m.takeoff),
  mech('landing', (m) => !!m.landing),
  mech('goaround', (m) => !!m.goAround),
];

/** The mechanics a mission uses, in the table's order. The ring mechanic is always present. */
export const mechanicsOf = (m: MissionDef): Mechanic[] => MECHANICS.filter((x) => x.on(m));

/** The briefing's learning text without the "In the cockpit:" lead-in: each mechanic and what it practises. */
export function learningBody(m: MissionDef): string {
  const used = mechanicsOf(m).filter((x) => x.id !== 'rings' && x.id !== 'obstacles');
  const list = used.length ? used : mechanicsOf(m).slice(0, 1);
  return list.map((x) => t('report.learningItem', { action: x.action, practises: x.practises })).join(' ');
}

/** One line for the briefing: what the lesson idea turns into in the cockpit. */
export function learningLine(m: MissionDef): string {
  return t('report.learningLine', { list: learningBody(m) });
}
