import { useEffect, useState, type ReactNode } from 'react';
import type { MissionDef, MissionResult } from '../types';
import { scoreParts } from '../engine/gamification';
import { audio } from '../engine/audio';
import { AircraftArt, Chip, Icon } from './ui';
import { FlightReport } from './FlightReport';
import { GAME_AIRCRAFT, LIVERIES } from '../content/reference';
import { BOOSTERS, RING_STYLE, boosterName, ringName } from '../game/engine';
import { useProgress } from '../store/progress';
import { fmtNum, fmtPct, t, tMaybe } from '../i18n/core';
import { lzAircraft, lzMission } from '../i18n/content';
import { lzUnit } from '../i18n/units';
import { phaseName, type PhaseId } from '../game/phases';

/** Aircraft and liveries whose XP threshold was crossed when XP went from `before` to `after`. */
export function unlockedBetween(before: number, after: number) {
  return {
    aircraft: GAME_AIRCRAFT.filter((a) => a.unlockXp > before && a.unlockXp <= after), // i18n-ignore: comparison operators, not text
    liveries: LIVERIES.filter((l) => l.xp > before && l.xp <= after), // i18n-ignore: comparison operators, not text
  };
}

/** What the flight earned, in plain numbers. Everything here is measured by the flight; nothing is estimated. */
const NAMED_PHASES: string[] = ['takeoff', 'climb', 'cruise', 'approach', 'landing'];
const phaseLabel = (p: string) => (NAMED_PHASES.includes(p) ? phaseName(p as PhaseId) : p);
/** A whole percentage, rounded as before localization. */
const pct = (v: number) => fmtPct(Math.round(v * 100) / 100);
/** A livery's name in the current language (liveries are ids in the data). */
export const liveryName = (l: { id: string; name: string }) => tMaybe(`report.mc.liveryName.${l.id}`) ?? l.name;

export function flightSummary(result: MissionResult): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  rows.push({ label: t('report.sum.rings'), value: t('report.sum.ringsValue', { got: result.checkpoints, total: result.total }) });
  const kinds = Object.entries(result.ringTypes ?? {}).filter(([, v]) => v && v.total > 0).map(([k, v]) => t('report.sum.kindValue', { name: k in RING_STYLE ? ringName(k as keyof typeof RING_STYLE) : k, hit: v!.hit, total: v!.total }));
  if (kinds.length > 1) rows.push({ label: t('report.sum.byKind'), value: kinds.join(' · ') });
  if (result.bonus) rows.push({ label: t('report.sum.bonus'), value: t('report.sum.bonusValue', { n: result.bonus }) });
  rows.push({ label: t('report.sum.time'), value: t('report.sum.timeValue', { min: Math.floor(result.time / 60), sec: Math.round(result.time % 60) }) });
  if (result.phases && result.phases.length > 1) rows.push({ label: t('report.sum.phases'), value: result.phases.map(phaseLabel).join(' › ') });
  if (result.approach) rows.push({ label: t('report.sum.approach'), value: result.approach.goArounds ? t('report.sum.approachValueGa', { pct: pct(result.approach.stability), n: result.approach.goArounds }) : t('report.sum.approachValue', { pct: pct(result.approach.stability) }) });
  if (result.landing) {
    const touchdown = t(`report.sum.landing.${result.landing}`);
    rows.push({ label: t('report.sum.touchdown'), value: result.touchdownZone ? t(result.touchdownZone === 'in' ? 'report.obj.inZone' : 'report.obj.long', { touchdown }) : touchdown });
  }
  const used = Object.entries(result.boosters?.used ?? {}).filter(([, n]) => (n ?? 0) > 0).map(([k, n]) => t('report.sum.boosterValue', { name: k in BOOSTERS ? boosterName(k as keyof typeof BOOSTERS) : k, n: n ?? 0 }));
  rows.push({ label: t('report.sum.boosters'), value: used.length ? used.join(', ') : t('report.sum.none') });
  return rows;
}

const PARTS: (keyof ReturnType<typeof scoreParts>)[] = ['gates', 'safety', 'time', 'objective'];
const headline = (earned: number) => t(`report.mc.headline.s${Math.max(0, Math.min(3, earned)) as 0 | 1 | 2 | 3}`);
const STAR_MS = 520; // time between stars
const STAR_START = 650;
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({ left: 6 + ((i * 53) % 88), delay: (i % 6) * 0.09, dur: 1.9 + (i % 5) * 0.25, hue: i % 3, drift: ((i * 37) % 60) - 30 }));

/** Counts up to `target` over `ms`; jumps straight there when motion is reduced. */
function useCount(target: number, ms: number, delay: number, still: boolean) {
  const [v, setV] = useState(still ? target : 0);
  useEffect(() => {
    if (still) { setV(target); return; }
    let raf = 0; let t0 = 0;
    const tick = (t: number) => { if (!t0) t0 = t; const k = Math.min(1, Math.max(0, (t - t0 - delay) / ms)); setV(Math.round(target * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, delay, still]);
  return v;
}

/**
 * Full-screen celebration shown after a successful mission: stars pop in one by one (using the existing 1/2/3 star
 * rating from the scoring system), the score and XP count up, and the actions sit in a sticky footer so they stay
 * reachable on small phones.
 */
export function MissionComplete({ def, result, gained, prevBest, reducedMotion, lines, actions }: { def: MissionDef; result: MissionResult; gained: number; prevBest: number | null; reducedMotion: boolean; lines: string[]; actions: ReactNode }) {
  const still = reducedMotion;
  const earned = Math.max(1, Math.min(3, result.stars));
  const [shown, setShown] = useState(still ? 3 : 0);
  const score = useCount(result.score, 1300, STAR_START, still);
  const xp = useCount(gained, 1000, STAR_START + 300, still);
  const parts = scoreParts(def.parTime, result);
  const p = useProgress();
  const rows = flightSummary(result);
  // Newly unlocked: aircraft and liveries whose XP threshold was crossed by this flight.
  const before = p.xp - gained;
  const unlocked = unlockedBetween(before, p.xp);
  const newAircraft = unlocked.aircraft;
  useEffect(() => { if (newAircraft.length && !still) audio.sfx('unlock'); }, [newAircraft.length, still]);
  const fresh = unlocked.liveries.map((l) => t('report.mc.livery', { name: liveryName(l) }));
  // Display text only: the mission may come straight from MISSIONS, so its title is localized here.
  const title = lzMission(def).title;

  useEffect(() => {
    if (still) return;
    const timers: number[] = [];
    for (let i = 0; i < 3; i++) {
      timers.push(window.setTimeout(() => {
        setShown(i + 1);
        if (i < earned) audio.sfx(i === 2 ? 'win' : 'gate');
      }, STAR_START + i * STAR_MS));
    }
    return () => timers.forEach(window.clearTimeout);
  }, [still, earned]);

  const best = prevBest === null ? <Chip tone="ok">{t('report.mc.firstFlight')}</Chip> : result.score > prevBest ? <Chip tone="ok">{t('report.mc.newBest', { n: prevBest })}</Chip> : <Chip>{t('report.mc.best', { n: prevBest })}</Chip>; // i18n-ignore: comparison operators, not text

  return (
    <div className={`mc${earned === 3 ? ' mc-perfect' : ''}${still ? ' mc-still' : ''}`} role="dialog" aria-modal="true" aria-label={t('report.mc.dialog', { title, n: earned })}>
      {earned === 3 && !still && <div className="mc-confetti" aria-hidden="true">{CONFETTI.map((c, i) => <i key={i} className={`k${c.hue}`} style={{ left: `${c.left}%`, animationDelay: `${STAR_START + 2 * STAR_MS + c.delay * 1000}ms`, animationDuration: `${c.dur}s`, ['--drift' as string]: `${c.drift}px` }} />)}</div>}
      <div className="mc-card">
        <div className="mc-scroll">
          <span className="mc-eyebrow">{headline(earned)}</span>
          <h2>{title}</h2>
          <div className="mc-stars" role="img" aria-label={t('report.mc.stars', { n: earned })}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`mc-star s${i}${i < earned ? ' earned' : ' empty'}${i < shown ? ' in' : ''}`}>
                <Icon name="star" size={i === 1 ? 84 : 64} fill />
                {i < earned && <b className="mc-glint" />}
              </span>
            ))}
          </div>
          <div className="mc-score"><strong>{fmtNum(score)}</strong><span> {t('report.mc.outOf', { max: 1000 })}</span></div>
          <div className="mc-chips">{gained > 0 ? <Chip tone="accent">{t('report.mc.xp', { n: xp })}</Chip> : <Chip>{t('report.mc.noXp')}</Chip>}{best}</div>
          <div className="mc-parts" role="group" aria-label={t('report.mc.breakdown')}>
            {PARTS.map((k, i) => (
              <div key={k} className="mc-part"><span>{t(`report.mc.part.${k}`)}</span><div className="mc-bar" aria-hidden="true"><i style={{ width: `${Math.round(parts[k] * 100)}%`, animationDelay: `${STAR_START + 300 + i * 120}ms` }} /></div><strong>{pct(parts[k])}</strong></div>
            ))}
          </div>
          <div className="mc-summary" role="group" aria-label={t('report.mc.summary')}>
            {rows.map((x) => <div key={x.label}><span>{x.label}</span><strong>{x.value}</strong></div>)}
            {(result.boosters?.collected ?? 0) > 0 && <p className="small muted">{t('report.mc.boostersNote')}</p>}
            {result.assisted && <p className="small muted">{t('report.mc.assistedNote')}</p>}
          </div>
          {newAircraft.map((raw) => { const a = lzAircraft(raw); return (
            <div key={a.id} className={`mc-aircraft${still ? '' : ' pop'}`} role="status">
              <strong>{t('report.mc.newAircraft')}</strong>
              <AircraftArt ac={a} color={LIVERIES.find((l) => l.id === p.livery)?.color ?? '#f58220'} width={190} />
              <span>{a.name} · {a.cls}</span>
              <span className="small muted">{t('report.mc.aircraftSpecs', { min: a.minKt, max: a.maxKt, unit: lzUnit('kt'), agility: pct(a.agility), blurb: a.blurb })}</span>
            </div>
          ); })}
          {fresh.length > 0 && <div className="mc-unlocks"><strong>{t('report.mc.unlocked')}</strong><ul>{fresh.map((u) => <li key={u}>{u}</li>)}</ul></div>}
          <FlightReport def={def} result={result} />
          <details className="mc-notes"><summary>{t('report.mc.notes')}</summary><ul className="debrief-list">{lines.map((l) => <li key={l}>{l}</li>)}</ul></details>
        </div>
        <div className="mc-actions">{actions}</div>
      </div>
    </div>
  );
}
