// Post-flight analysis: turns what actually happened (the statistics and the recorded flight path) into strengths,
// mistakes and improvement tips. Pure and deterministic; every sentence is derived from a measured value.
import type { MissionDef, MissionResult } from '../types';
import { buildLevel, needRings } from './engine';
import { fmtNum, fmtPct, t } from '../i18n/core';
import { lzUnit } from '../i18n/units';

export interface GateMiss { index: number; kind: 'high' | 'low' | 'side'; amount: number; unit: 'ft' | 'units' }
export interface Analysis {
  strengths: string[];
  mistakes: string[];
  tips: string[];
  gateMisses: GateMiss[];
  /** Largest and average distance from the planned track, for lateral missions. */
  track?: { mean: number; max: number };
}

const near = (trace: number[][], x: number): number[] | undefined => {
  let best: number[] | undefined; let d = Infinity;
  for (const s of trace) { const k = Math.abs(s[1] - x); if (k < d) { d = k; best = s; } }
  return best;
};
/** A fraction as a whole percentage (93%, 93 % in Russian). The rounding is the same as before localization. */
const pct = (v: number) => fmtPct(Math.round(v * 100) / 100);
/** A measured value rounded to a whole number without digit grouping, as toFixed(0) did (1020, not 1,020). */
const n0 = (v: number) => fmtNum(v, { maximumFractionDigits: 0, useGrouping: false });

/** Where each missed gate was missed, from the recorded path: too high, too low, or off the planned track. */
export function gateMisses(def: MissionDef, r: MissionResult): GateMiss[] {
  const level = buildLevel(def);
  const trace = r.trace ?? [];
  const out: GateMiss[] = [];
  (r.gateStates ?? []).forEach((st, i) => {
    if (st !== 'missed') return;
    const g = level.gates[i]; const s = near(trace, g.x);
    if (!s) return;
    const dy = s[2] - g.y; // positive: below the gate
    const wp = def.lateral?.waypoints?.[i];
    const heightOk = Math.abs(dy) <= g.r;
    if (!heightOk) out.push({ index: i, kind: dy < 0 ? 'high' : 'low', amount: Math.round((Math.abs(dy) - g.r) * (def.altScale ?? 10) / 10) * 10, unit: 'ft' });
    else if (wp) out.push({ index: i, kind: 'side', amount: Math.round(Math.abs(s[3] - wp.lat)), unit: 'units' });
  });
  return out;
}

export function analyse(def: MissionDef, r: MissionResult): Analysis {
  const strengths: string[] = []; const mistakes: string[] = []; const tips: string[] = [];
  const misses = gateMisses(def, r);
  const L = def.lateral;

  // ---- Gates ---------------------------------------------------------------------------------------------------
  if (r.total > 0) {
    if (r.checkpoints === r.total) strengths.push(t('report.an.allGates', { n: r.total }));
    else if (r.checkpoints / r.total >= 0.75) strengths.push(t('report.an.mostGates', { got: r.checkpoints, total: r.total }));
    if (r.checkpoints < r.total) {
      const missedN = r.total - r.checkpoints;
      const detail = misses.map((m) => (m.kind === 'side'
        ? t('report.an.gateSide', { i: m.index + 1, amount: n0(m.amount) })
        : t(m.kind === 'high' ? 'report.an.gateHigh' : 'report.an.gateLow', { i: m.index + 1, amount: n0(m.amount), unit: lzUnit('ft') })));
      const list = detail.slice(0, 3).join(t('report.an.listSep'));
      const details = detail.length ? t(detail.length > 3 ? 'report.an.detailsMore' : 'report.an.details', { list }) : '';
      mistakes.push(t(r.success ? 'report.an.gatesMissed' : 'report.an.gatesMissedOrNotReached', { n: missedN, details }));
      const highs = misses.filter((m) => m.kind === 'high').length; const lows = misses.filter((m) => m.kind === 'low').length;
      tips.push(highs > lows ? t('report.an.tipHigh') : lows > highs ? t('report.an.tipLow') : t('report.an.tipNextGate'));
    }
  }

  // ---- Contacts and time --------------------------------------------------------------------------------------------
  if (r.hits === 0) strengths.push(t('report.an.noContact'));
  else { mistakes.push(t('report.an.contacts', { n: r.hits })); tips.push(t('report.an.tipScan')); }
  if (r.success) {
    const s = lzUnit('s');
    if (r.time <= def.parTime) strengths.push(t('report.an.inPar', { time: n0(r.time), par: def.parTime, s }));
    else if (r.time > def.parTime * 1.2) { mistakes.push(t('report.an.overPar', { time: n0(r.time), over: n0(r.time - def.parTime), par: def.parTime, s })); tips.push(t('report.an.tipPower')); }
  }

  // ---- Speed band or track keeping -----------------------------------------------------------------------------------
  let track: Analysis['track'];
  if (L && r.trackError !== undefined) {
    track = { mean: r.trackError, max: r.maxOffset ?? 0 };
    const frac = r.bandFraction ?? 0;
    if (frac >= 0.8) strengths.push(t('report.an.corridorGood', { pct: pct(frac) }));
    else { mistakes.push(t('report.an.corridorBad', { pct: pct(frac), mean: n0(r.trackError), max: n0(r.maxOffset ?? 0) })); tips.push(L.waypoints ? t('report.an.tipWaypoints') : t('report.an.tipHeading')); }
    if (L.wind !== 0 || L.gust !== 0) tips.push(t('report.an.tipWind'));
  } else if (def.speedBand && r.bandFraction !== undefined) {
    if (r.bandFraction >= 0.8) strengths.push(t('report.an.speedGood', { pct: pct(r.bandFraction) }));
    else { mistakes.push(t('report.an.speedBad', { pct: pct(r.bandFraction) })); tips.push(t('report.an.tipSpeed')); }
  }

  // ---- Landing -------------------------------------------------------------------------------------------------------
  if (r.landing) {
    if (r.landing === 'smooth') strengths.push(t('report.an.smooth'));
    else if (r.landing === 'firm') { mistakes.push(t('report.an.firm')); tips.push(t('report.an.tipFirm')); }
    else { mistakes.push(t('report.an.hard')); tips.push(t('report.an.tipHard')); }
    const half = L?.runwayHalf;
    if (half !== undefined && r.touchdownOffset !== undefined) {
      if (r.touchdownOffset <= half * 0.6) strengths.push(t('report.an.centre', { d: n0(r.touchdownOffset) }));
      else { mistakes.push(t(r.touchdownOffset > half ? 'report.an.centreOutside' : 'report.an.centre', { d: n0(r.touchdownOffset) })); tips.push(t('report.an.tipCentre')); }
    }
  }

  // ---- Go-around ------------------------------------------------------------------------------------------------------
  if (r.goAround === 'done') strengths.push(t('report.an.gaDone'));
  else if (r.goAround === 'late') { mistakes.push(t('report.an.gaLate')); tips.push(t('report.an.tipGaLate')); }
  else if (r.goAround === 'landed') { mistakes.push(t('report.an.gaLanded')); tips.push(t('report.an.tipGaLanded')); }
  else if (r.goAround === 'missed') { mistakes.push(t('report.an.gaMissed')); tips.push(t('report.an.tipGaMissed')); }

  // ---- Fuel -----------------------------------------------------------------------------------------------------------
  if (r.fuelLeft !== undefined) {
    if (r.fuelLeft >= 0.25) strengths.push(t('report.an.fuelGood', { pct: pct(r.fuelLeft) }));
    else if (r.fuelLeft < 0.12) { mistakes.push(t('report.an.fuelLow', { pct: pct(r.fuelLeft) })); tips.push(t('report.an.tipFuel')); }
  }


  if (!r.success && r.reason) mistakes.unshift(r.reason);
  if (!r.success) tips.push(t('report.an.tipAssisted'));

  return { strengths, mistakes, tips: [...new Set(tips)].slice(0, 4), gateMisses: misses, track };
}

/** One mission objective and whether this flight met it. `met` is null when the flight ended before it could be judged. */
export interface Objective { label: string; met: boolean | null; detail: string }

/**
 * The objectives a mission set and how this flight did on each, built only from recorded results (Batch 6).
 * Nothing is shown for a mechanic the mission does not use.
 */
export function objectives(def: MissionDef, r: MissionResult): Objective[] {
  const out: Objective[] = [];
  const td = (landing: 'smooth' | 'firm' | 'hard') => {
    const touchdown = t(`report.obj.touchdown.${landing}`);
    return r.touchdownZone ? t(r.touchdownZone === 'in' ? 'report.obj.inZone' : 'report.obj.long', { touchdown }) : touchdown;
  };
  if (r.total > 0) { const need = needRings(r.total, r.assisted); out.push({ label: t('report.obj.rings'), met: r.checkpoints >= need, detail: t('report.obj.ringsDetail', { got: r.checkpoints, total: r.total, need }) }); }
  out.push({ label: t('report.obj.contacts'), met: r.hits === 0, detail: r.hits === 0 ? t('report.obj.noContacts') : t('report.obj.contactsN', { n: r.hits }) });
  if (def.speedBand && r.bandFraction !== undefined) out.push({ label: t('report.obj.hold', { min: def.speedBand.min, max: def.speedBand.max, unit: lzUnit('kt') }), met: r.bandFraction >= 0.7, detail: t('report.obj.holdDetail', { pct: pct(r.bandFraction) }) });
  if (def.lateral && r.bandFraction !== undefined) out.push({ label: t('report.obj.track'), met: r.bandFraction >= 0.7, detail: t('report.obj.trackDetail', { pct: pct(r.bandFraction) }) });
  if (def.fuel && r.fuelLeft !== undefined) out.push({ label: t('report.obj.fuel'), met: r.fuelLeft >= 0.12, detail: t('report.obj.fuelDetail', { pct: pct(r.fuelLeft) }) });
  if (r.approach) out.push({ label: t('report.obj.approach'), met: r.approach.stability >= 0.6, detail: r.approach.goArounds ? t('report.obj.approachDetailGa', { pct: pct(r.approach.stability), n: r.approach.goArounds }) : t('report.obj.approachDetail', { pct: pct(r.approach.stability) }) });
  if (def.landing && !def.goAround) out.push({ label: t('report.obj.land'), met: r.landing ? r.landing !== 'hard' : r.success ? null : false, detail: r.landing ? td(r.landing) : t('report.obj.noLanding') });
  if (def.goAround) out.push({ label: t('report.obj.goAround'), met: r.goAround === 'done', detail: r.goAround === 'done' ? t('report.obj.gaDone') : r.goAround === 'late' ? t('report.obj.gaLate') : r.goAround === 'landed' ? t('report.obj.gaLanded') : t('report.obj.gaNone') });
  if (def.weather?.tornado && r.weather) out.push({ label: t('report.obj.tornado'), met: r.weather.tornadoMin === undefined ? null : r.weather.tornadoMin > def.weather.tornado.radius, detail: r.weather.tornadoMin === undefined ? t('report.obj.notReached') : t('report.obj.tornadoDetail', { d: r.weather.tornadoMin, r: def.weather.tornado.radius }) });
  if (r.weather && (def.obstacles.types.includes('storm'))) out.push({ label: t('report.obj.storm'), met: r.weather.stormHits === 0, detail: r.weather.stormHits === 0 ? t('report.obj.noStorm') : t('report.obj.stormN', { n: r.weather.stormHits }) });
  return out;
}
