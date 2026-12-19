import { Component, Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { actions, useProgress } from '../store/progress';
import { EN_EXERCISES, GAME_AIRCRAFT, LIVERIES, allMissions, findLesson, getMission } from '../content';
import { FlightGame } from '../game/FlightGame';
import { STATUSES, TRACKS, filterMissions, firstUnmet, firstUnmetEnglish, isOpen, nextMission, statusLabel, summarise, trackLabel, type Status, type Track } from '../game/browse';
import { AircraftArt, Btn, Chip, Icon, PageHead, Stars } from '../components/ui';
import { fmtPct, t } from '../i18n/core';
import { liveryName } from '../components/MissionComplete';
import { lzAircraft, lzExercise } from '../i18n/content';
import { lzUnit } from '../i18n/units';
import { styleName, tierName } from '../i18n/names';

// The 3D viewer (and three.js with it) is only downloaded when someone opens it.
const Hangar3D = lazy(() => import('../hangar3d/Hangar3D'));

const TIERS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'] as const;
/** Shows a message instead of a blank card when the 3D viewer's code cannot be downloaded (offline, never cached). */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="card h3d-loading" role="alert">{t('hangar.view.loadFailed')}</div> : this.props.children; }
}
/** How many missions of a tier are shown before "Show all". */
const PAGE = 12;

export function Fly({ missionId, from }: { missionId?: string; from?: string }) {
  const p = useProgress();
  const livery = LIVERIES.find((l) => l.id === p.livery)?.color ?? LIVERIES[0].color;
  const [query, setQuery] = useState('');
  const [track, setTrack] = useState<Track>('all');
  const [status, setStatus] = useState<Status>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [view3d, setView3d] = useState<string | null>(null);

  const missions = allMissions();
  const summary = useMemo(() => summarise(missions, p), [missions, p]);
  const filtered = useMemo(() => filterMissions(missions, p, { query, track, status }), [missions, p, query, track, status]);
  const upNext = useMemo(() => nextMission(missions, p), [missions, p]);

  if (missionId) {
    const def = getMission(missionId);
    if (!def) return <div className="card"><h2>{t('fly.notFound')}</h2><Btn href="fly">{t('fly.backToMissions')}</Btn></div>;
    const unmetEn = firstUnmetEnglish(def, p);
    if (unmetEn && !firstUnmet(def, p)) {
      const ex = EN_EXERCISES.find((x) => x.id === unmetEn);
      return <div className="card"><h2><Icon name="lock" /> {t('fly.locked', { title: def.title })}</h2><p>{t('fly.lockedEnglish', { ex: ex ? lzExercise(ex).title : t('fly.itsExercise') })}</p><div className="row gap"><Btn kind="accent" href={`english/${unmetEn}`}>{t('fly.openExercise')}</Btn><Btn kind="ghost" href="fly">{t('fly.backToMissions')}</Btn></div></div>;
    }
    const unmet = firstUnmet(def, p);
    const lesson = unmet ? findLesson(unmet)?.lesson : def.lessonId ? findLesson(def.lessonId)?.lesson : undefined;
    if (unmet) {
      return <div className="card"><h2><Icon name="lock" /> {t('fly.locked', { title: def.title })}</h2><p>{t('fly.lockedLesson', { lesson: lesson?.title ?? t('fly.itsLesson') })}</p><div className="row gap">{lesson && <Btn kind="accent" href={`lesson/${lesson.id}`}>{t('fly.openLesson')}</Btn>}<Btn kind="ghost" href="fly">{t('fly.backToMissions')}</Btn></div></div>;
    }
    return <FlightGame key={missionId} def={def} exitHref={from ? `lesson/${from}` : 'fly'} nextHref={from ? `lesson/${from}/complete` : 'fly'} nextLabel={from ? t('fly.collectRewards') : t('fly.continue')} />;
  }

  const stars = Object.values(p.missions).reduce((n, m) => n + m.stars, 0);
  const filtering = query.trim() !== '' || track !== 'all' || status !== 'all';
  const upNextLesson = upNext?.lessonId ? findLesson(upNext.lessonId)?.lesson : undefined;
  const clear = () => { setQuery(''); setTrack('all'); setStatus('all'); };

  return (
    <div className="stack">
      <PageHead title={t('fly.title')} sub={t('fly.sub')}
        right={<div className="track-meter"><strong>{stars}</strong><span className="small muted">{t('fly.starsWord', { n: stars })} · {t('fly.flown', { n: summary.flown })}</span></div>} />

      {upNext && (
        <section className="card up-next" aria-label={t('fly.upNext')}>
          <div>
            <Chip tone="accent">{t('fly.upNext')}</Chip>
            <h2>{upNext.title}</h2>
            <p className="small">{upNext.objective}</p>
            <p className="small muted">{upNextLesson ? t('fly.lesson', { title: upNextLesson.title }) : t('fly.freeFlight')} · {tierName(upNext.tier)}</p>
          </div>
          <Btn kind="accent" icon="play" href={`fly/${upNext.id}`}>{t('fly.flyThis')}</Btn>
        </section>
      )}

      <section className="card">
        <div className="card-head"><h2>{t('fly.find')}</h2>
          <div className="fly-summary" aria-label={t('fly.summary')}>
            <Chip>{t('fly.total', { n: summary.total })}</Chip><Chip tone="ok">{t('fly.unlocked', { n: summary.open })}</Chip><Chip>{t('fly.lockedCount', { n: summary.locked })}</Chip><Chip tone="accent">{t('fly.threeStars', { n: summary.threeStars })}</Chip>
          </div>
        </div>
        <div className="fly-filters">
          <label className="search"><Icon name="search" size={18} /><span className="sr-only">{t('fly.searchLabel')}</span>
            <input type="search" value={query} placeholder={t('fly.searchPlaceholder')} onChange={(e) => setQuery(e.target.value)} /></label>
          <label className="field"><span>{t('fly.track')}</span>
            <select value={track} onChange={(e) => setTrack(e.target.value as Track)}>{TRACKS.map(([k]) => <option key={k} value={k}>{trackLabel(k)}</option>)}</select></label>
          <label className="field"><span>{t('fly.status')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>{STATUSES.map(([k]) => <option key={k} value={k}>{statusLabel(k)}</option>)}</select></label>
        </div>
        <div className="row gap wrap" role="status" aria-live="polite">
          <span className="small muted">{filtering ? t('fly.matching', { n: filtered.length, total: summary.total }) : t('fly.showingAll', { n: summary.total })}</span>
          {filtering && <Btn small kind="ghost" onClick={clear}>{t('fly.clear')}</Btn>}
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>{t('fly.hangar')}</h2><span className="small muted">{t('fly.usedInFree')}</span></div>
        {view3d && (() => {
          const a3 = GAME_AIRCRAFT.find((a) => a.id === view3d);
          return a3 ? (
            <LoadGuard key={a3.id}><Suspense fallback={<div className="card h3d-loading" role="status">{t('hangar.view.loading')}</div>}>
              <Hangar3D aircraft={a3} color={livery} reducedMotion={p.settings.reducedMotion || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)} unlockXp={p.xp < a3.unlockXp ? a3.unlockXp : undefined} onClose={() => setView3d(null)} />
            </Suspense></LoadGuard>
          ) : null;
        })()}
        <div className="hangar-grid">
          {GAME_AIRCRAFT.map((a) => {
            const locked = p.xp < a.unlockXp;
            const selected = p.selectedAircraft === a.id;
            const at = lzAircraft(a);
            return (
              <div key={a.id} className={`hangar-card${selected ? ' on' : ''}${locked ? ' locked' : ''}`}>
                <AircraftArt ac={a} color={livery} width={170} locked={locked} />
                <strong>{at.name}</strong>
                <span className="small muted">{at.cls}</span>
                <p className="small">{at.blurb}</p>
                <p className="small muted">{t('fly.acStats', { min: a.minKt, max: a.maxKt, unit: lzUnit('kt'), agility: fmtPct(Math.round(a.agility * 100) / 100) })}</p>
                {locked ? (<><div className="unlock-progress" role="progressbar" aria-label={t('fly.unlockProgress', { name: at.name })} aria-valuemin={0} aria-valuemax={a.unlockXp} aria-valuenow={Math.min(p.xp, a.unlockXp)}><i style={{ width: `${Math.min(100, (p.xp / a.unlockXp) * 100)}%` }} /></div><Chip><Icon name="lock" size={13} /> {t('fly.toUnlock', { left: String(a.unlockXp - p.xp), total: String(a.unlockXp) })}</Chip></>)
                  : selected ? <Chip tone="ok">{t('fly.selected')}</Chip>
                  : <Btn small kind="soft" onClick={() => actions.selectAircraft(a.id)}>{t('fly.select')}</Btn>}
                <Btn small kind="ghost" icon="fly" onClick={() => setView3d(view3d === a.id ? null : a.id)}>{t(view3d === a.id ? 'fly.hide3d' : 'fly.view3d')}</Btn>
              </div>
            );
          })}
        </div>
        <div className="row gap wrap livery-row" role="group" aria-label={t('fly.liveryGroup')}>
          <span className="small muted">{t('fly.livery')}</span>
          {LIVERIES.map((l) => {
            const locked = p.xp < l.xp;
            const name = liveryName(l);
            return <button key={l.id} type="button" className={`swatch${p.livery === l.id ? ' on' : ''}`} style={{ background: l.color }} disabled={locked} aria-pressed={p.livery === l.id} aria-label={locked ? t('fly.liveryLocked', { name, xp: String(l.xp) }) : name} title={locked ? t('fly.liveryLockedTitle', { name, xp: String(l.xp) }) : name} onClick={() => actions.livery(l.id)}>{locked && <Icon name="lock" size={12} />}</button>;
          })}
        </div>
      </section>

      {filtering && filtered.length === 0 && <div className="card"><p>{t('fly.noMatch')}</p><Btn kind="soft" onClick={clear}>{t('fly.clear')}</Btn></div>}

      {TIERS.map((tier) => {
        const list = filtered.filter((m) => m.tier === tier);
        if (!list.length) return null;
        const all = expanded[tier] || filtering;
        const shown = all ? list : list.slice(0, PAGE);
        return (
          <section key={tier} className="stack-sm">
            <div><h2>{t('fly.tierHeading', { tier: tierName(tier) })} <span className="small muted">({list.length})</span></h2><p className="muted">{t(`fly.tierNote.${tier}`)}</p></div>
            <div className="mission-grid">
              {shown.map((m) => {
                const lesson = m.lessonId ? findLesson(m.lessonId)?.lesson : undefined;
                const open = isOpen(m, p);
                const needLesson = (() => { const id = firstUnmet(m, p); return id ? findLesson(id)?.lesson : undefined; })();
                const st = p.missions[m.id];
                const ac = GAME_AIRCRAFT.find((a) => a.id === m.aircraftId) ?? GAME_AIRCRAFT[0];
                return (
                  <div key={m.id} className={`mission-card env-${m.env}${open ? '' : ' locked'}`}>
                    <div className="mission-art"><AircraftArt ac={ac} color={livery} width={120} locked={!open} /></div>
                    <div className="mission-body">
                      <div className="row between"><strong>{m.title}</strong>{st && <Stars n={st.stars} />}</div>
                      <p className="small">{m.objective}</p>
                      {m.concept && <p className="small concept"><strong>{t('fly.teaches')}</strong> {m.concept}</p>}
                      <p className="small muted">{lesson ? t('fly.lesson', { title: lesson.title }) : t(m.requiresEnglish ? 'fly.englishFlight' : m.requires ? 'fly.challenge' : 'fly.freeAlways')} · {styleName(m.style)}{st ? ` · ${t('fly.best', { n: String(st.best) })}` : ''}</p>
                      {open ? <Btn small kind={st ? 'soft' : 'accent'} icon="play" href={`fly/${m.id}`}>{t(st ? 'fly.flyAgain' : 'fly.fly')}</Btn> : <Btn small kind="ghost" icon="lock" href={needLesson ? `lesson/${needLesson.id}` : m.requiresEnglish && firstUnmetEnglish(m, p) ? `english/${firstUnmetEnglish(m, p)}` : lesson ? `lesson/${lesson.id}` : 'academy'}>{t(m.requiresEnglish ? 'fly.passEnglish' : 'fly.passLesson')}</Btn>}
                    </div>
                  </div>
                );
              })}
            </div>
            {!all && PAGE < list.length && <div><Btn kind="soft" onClick={() => setExpanded({ ...expanded, [tier]: true })}>{t('fly.showAll', { n: list.length, tier: tierName(tier).toLocaleLowerCase() })}</Btn></div>}
          </section>
        );
      })}
    </div>
  );
}
