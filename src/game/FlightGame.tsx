import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameAircraft, MissionDef, MissionResult } from '../types';
import { GAME_AIRCRAFT, LIVERIES } from '../content/reference';
import { allMissions } from '../content';
import { actions, useProgress } from '../store/progress';
import { audio } from '../engine/audio';
import { Btn, Chip, Icon, AircraftArt, More } from '../components/ui';
import { MissionComplete } from '../components/MissionComplete';
import { FlightReport } from '../components/FlightReport';
import { BoosterBar } from '../components/BoosterBar';
import { BOOSTERS, RING_STYLE, boosterBlurb, boosterName, createGame, debrief, ringBlurb, ringName, type BoosterKind, type BoosterView, type GameHandle, type RingKind, type Safe } from './engine';
import { nextMission } from './browse';
import { envNote, weatherEffects, weatherName, weatherNote } from './weather';
import { learningBody } from './objectives';
import { phaseName, phasePlan, type PhaseId } from './phases';
import { ThrottleLever, TouchStick } from './TouchControls';
import { t } from '../i18n/core';
import { lzAircraft } from '../i18n/content';
import { styleName, tierName } from '../i18n/names';

/** Puts an element where a translated sentence has a {slot}, so a key name or bold word sits inside the whole sentence. */
const slot = (text: string, name: string, el: React.ReactNode) => { const [a, b = ''] = text.split(`{${name}}`); return <>{a}{el}{b}</>; };

type Phase = 'briefing' | 'flying' | 'paused' | 'debrief';
type Orientation = { lock?: (o: string) => Promise<void>; unlock?: () => void };

/** Phones and tablets in either orientation, and any narrow or short window, play in a dedicated full-viewport container; wide desktop windows keep the card. */
const wantsFullScreenGame = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 900px), (max-height: 520px), (pointer: coarse)').matches;

function useMedia(query: string): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setM(mq.matches);
    on(); mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return m;
}

let probe: HTMLDivElement | null = null;
/** Reads the notch and home-indicator insets in CSS pixels (all zero when the page does not extend under them). */
function measureSafe(): Safe {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
}

export function FlightGame({ def, exitHref, nextHref, nextLabel }: { def: MissionDef; exitHref: string; nextHref?: string; nextLabel?: string }) {
  const p = useProgress();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef<GameHandle | null>(null);
  const [full] = useState(wantsFullScreenGame); // decided once per mission so the canvas is never re-parented mid-flight
  const portrait = useMedia('(orientation: portrait)');
  const [phase, setPhase] = useState<Phase>('briefing');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<MissionResult | null>(null);
  const [gained, setGained] = useState(0);
  const [prevBest, setPrevBest] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [showHelp, setShowHelp] = useState(!p.seenTutorial);
  const [isFs, setIsFs] = useState(false);
  const [boost, setBoost] = useState<BoosterView | null>(null);
  const [fps, setFps] = useState<{ fps: number; worst: number } | null>(null);
  const [fphase, setFphase] = useState<PhaseId>('preflight');
  const wantFs = useRef(true);
  const fsOk = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;

  const free = !def.lessonId && !def.requires;
  const ac: GameAircraft = (free ? GAME_AIRCRAFT.find((a) => a.id === p.selectedAircraft) : GAME_AIRCRAFT.find((a) => a.id === def.aircraftId)) ?? GAME_AIRCRAFT[0];
  const livery = LIVERIES.find((l) => l.id === p.livery)?.color ?? LIVERIES[0].color;
  const assisted = p.settings.assisted;
  const reducedMotion = p.settings.reducedMotion;
  const controls = p.settings.controls ?? 'floating';
  const stickOn = full && controls !== 'buttons';
  const stickSide: 'left' | 'right' = p.settings.leftHanded ? 'right' : 'left';
  const readThr = useCallback(() => game.current?.snapshot().thr ?? 0, []);

  /** Browser full screen, then landscape where the browser allows it. Both need a user gesture and may be refused (iPhone Safari). */
  const enterFs = useCallback(() => {
    const el = rootRef.current;
    if (!el || !fsOk || document.fullscreenElement) return;
    void el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as unknown as Orientation | undefined)?.lock?.('landscape'))
      .catch(() => { /* refused: the fixed full-viewport layout is the fallback */ });
  }, [fsOk]);
  const leaveFs = useCallback(() => {
    try { (screen.orientation as unknown as Orientation | undefined)?.unlock?.(); } catch { /* not supported */ }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  const start = useCallback(() => {
    setResult(null); setMessage('');
    setPhase('flying'); setRun((r) => r + 1); setBoost(null);
    if (!p.seenTutorial) actions.seenTutorial();
    setShowHelp(false);
    if (full && wantFs.current) enterFs();
  }, [p.seenTutorial, full, enterFs]);

  /** Fits the camera to the container and the notch insets. */
  const sync = useCallback(() => {
    const st = stageRef.current; const g = game.current;
    if (!st || !g) return;
    const r = st.getBoundingClientRect();
    g.resize(r.width, r.height, full ? measureSafe() : undefined);
  }, [full]);

  // Optional frame-rate readout (Profile → Settings). Counts real animation frames, so it shows what the device actually delivers.
  useEffect(() => {
    if (!p.settings.showFps || phase !== 'flying') { setFps(null); return; }
    let raf = 0; let n = 0; let last = performance.now(); let t0 = last; let worst = 0;
    const tick = (now: number) => {
      n++; worst = Math.max(worst, now - last); last = now;
      if (now - t0 >= 1000) { setFps({ fps: Math.round((n * 1000) / (now - t0)), worst: Math.round(worst) }); n = 0; worst = 0; t0 = now; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p.settings.showFps, phase]);

  useEffect(() => {
    if (run === 0 || !canvasRef.current) return;
    const g = createGame(canvasRef.current, def, ac, { assisted, livery, reducedMotion, steer: stickOn ? 1 : p.settings.steering, quality: p.settings.quality, canvasDrag: !stickOn, reduceFlashing: !!p.settings.reduceFlashing || reducedMotion, graphics: p.settings.graphics ?? 'realistic' }, {
      onMessage: setMessage,
      onBoosters: setBoost,
      onPhase: setFphase,
      onEnd: (r) => { setPrevBest(p.missions[def.id]?.best ?? null); setResult(r); setGained(actions.mission(def, r)); setPhase('debrief'); },
    });
    game.current = g;
    sync();
    // Development-only handle so automated browser tests can read the simulation state.
    if (import.meta.env.DEV) (window as unknown as { __skywardGame?: unknown }).__skywardGame = g;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPhase((ph) => { if (ph === 'flying') { g.pause(); return 'paused'; } if (ph === 'paused') { g.resume(); return 'flying'; } return ph; });
    };
    const onBlur = () => setPhase((ph) => { if (ph === 'flying') { g.pause(); return 'paused'; } return ph; });
    const onVis = () => { if (document.hidden) onBlur(); };
    window.addEventListener('keydown', onKey); window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onVis);
    return () => { g.destroy(); game.current = null; window.removeEventListener('keydown', onKey); window.removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', onVis); };
    // The game instance is rebuilt only when a new run starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  // Resize and orientation changes re-fit the camera without touching the simulation.
  useEffect(() => {
    const st = stageRef.current;
    if (!st) return;
    const ro = new ResizeObserver(sync); ro.observe(st);
    window.addEventListener('orientationchange', sync);
    return () => { ro.disconnect(); window.removeEventListener('orientationchange', sync); };
  }, [sync]);

  // Full-screen mode: the app behind the game is hidden and inert, the page cannot scroll, full screen state is tracked.
  useEffect(() => {
    if (!full) return;
    const root = rootRef.current;
    const shell = document.querySelector('.shell');
    document.documentElement.classList.add('game-active'); document.body.classList.add('game-active');
    shell?.setAttribute('inert', ''); shell?.setAttribute('aria-hidden', 'true');
    // Keep the page from scrolling or rubber-banding under the game; the briefing, pause and result panels may scroll.
    const noScroll = (e: TouchEvent) => { if (!(e.target as Element | null)?.closest?.('.overlay, .mc-scroll')) e.preventDefault(); };
    root?.addEventListener('touchmove', noScroll, { passive: false });
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      root?.removeEventListener('touchmove', noScroll); document.removeEventListener('fullscreenchange', onFs);
      document.documentElement.classList.remove('game-active'); document.body.classList.remove('game-active');
      shell?.removeAttribute('inert'); shell?.removeAttribute('aria-hidden');
      leaveFs();
    };
  }, [full, leaveFs]);

  const pause = () => { game.current?.pause(); setPhase('paused'); };
  const resume = () => { game.current?.resume(); setPhase('flying'); };
  const toggleFs = () => { if (document.fullscreenElement) { wantFs.current = false; leaveFs(); } else { wantFs.current = true; enterFs(); } };
  const hold = (i: { x?: number; y?: number; h?: number }) => {
    const release = () => game.current?.setInput({ x: i.x !== undefined ? 0 : undefined, y: i.y !== undefined ? 0 : undefined, h: i.h !== undefined ? 0 : undefined });
    return {
      onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); game.current?.setInput(i); },
      onPointerUp: release, onPointerLeave: release, onPointerCancel: release,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  };

  const canGoAround = phase === 'flying' && !!def.landing && !def.goAround && (fphase === 'approach' || fphase === 'landing');
  const weatherOf = (m: MissionDef) => {
    const fx = weatherEffects(m.weather);
    const parts = [...fx.visual, ...fx.handling];
    const line = [parts.length ? parts.join(' · ') : weatherName(m.env) || t('flight.game.clear'), m.wind && t('flight.game.gusts'), m.lateral && t('flight.game.crosswind')].filter(Boolean).join(' · ');
    return line.charAt(0).toUpperCase() + line.slice(1);
  };
  const wxNote = def.weather?.hurricane ? weatherNote('hurricane') : def.weather?.tornado ? weatherNote('tornado') : def.weather?.storm || def.weather?.lightning ? weatherNote('storm') : def.weather?.fog && def.weather.fog >= 0.5 ? weatherNote('fog') : def.weather?.snow ? weatherNote('snow') : def.weather?.turbulence ? weatherNote('turbulence') : def.weather?.rain === 'heavy' ? weatherNote('rain') : null;
  const wxFx = weatherEffects(def.weather);
  const acText = lzAircraft(ac);
  const scene = envNote(def.env);

  const content = (
    <div className={`game${full ? ' full' : ''}`} ref={rootRef} style={{ ['--hud-extra' as string]: def.lateral ? '52px' : '0px' }}>
      {!full && (
        <div className="game-bar">
          <div><strong>{def.title}</strong> <Chip tone="navy">{tierName(def.tier)}</Chip> <Chip>{styleName(def.style)}</Chip>{assisted && <Chip tone="ok">{t('flight.game.assisted')}</Chip>}</div>
          <div className="row gap">
            {canGoAround && <Btn small kind="accent" onClick={() => game.current?.goAround()}>{t('flight.game.goAroundKey')}</Btn>}
            {phase === 'flying' && <Btn small kind="soft" icon="pause" onClick={pause}>{t('flight.game.pause')}</Btn>}
            {(phase === 'flying' || phase === 'paused') && <Btn small kind="soft" icon="refresh" onClick={start}>{t('flight.game.restart')}</Btn>}
            <Btn small kind="ghost" href={exitHref} icon="close">{t('flight.game.exit')}</Btn>
          </div>
        </div>
      )}

      {!full && (phase === 'flying' || phase === 'paused') && boost && <BoosterBar view={boost} onUse={(i) => game.current?.activateBooster(i)} />}
      <div className="game-stage" ref={stageRef}>
        <canvas ref={canvasRef} className="game-canvas" tabIndex={0} aria-label={t('flight.game.canvas', { title: def.title })} />
        {p.settings.showFps && phase === 'flying' && fps && <div className="fps-readout" aria-hidden="true">{t('flight.game.fps', { fps: fps.fps, worst: fps.worst })}</div>}
        {message && phase === 'flying' && <div className="game-msg" role="status" aria-live="polite"><span className="instructor-dot" />{message}</div>}

        {phase === 'briefing' && (
          <div className="overlay">
            <div className="overlay-card brief">
              <div className="brief-top">
                <div><p className="eyebrow">{t('flight.game.eyebrow', { tier: tierName(def.tier) })}</p><h2>{def.title}</h2></div>
                <AircraftArt ac={ac} color={livery} width={150} />
              </div>
              <dl className="brief-facts">
                <div><dt>{t('flight.game.aircraft')}</dt><dd>{acText.name} <span className="muted">· {acText.cls}</span></dd></div>
                <div><dt>{t('flight.game.weather')}</dt><dd>{weatherOf(def)}</dd></div>
                <div className="wide"><dt>{t('flight.game.route')}</dt><dd className="route">{phasePlan(def).filter((x) => x !== 'preflight' && x !== 'complete').map((x, i) => <span key={x}>{i > 0 && <i aria-hidden="true">›</i>}{phaseName(x)}</span>)}</dd></div>
                <div className="wide"><dt>{t('flight.game.objective')}</dt><dd>{def.objective}</dd></div>
                <div><dt>{t('flight.game.targetTime')}</dt><dd>{Math.floor(def.parTime / 60)}:{String(Math.round(def.parTime % 60)).padStart(2, '0')}</dd></div>
                <div><dt>{t('flight.game.reward')}</dt><dd>{t('flight.game.rewardValue', { xp: def.xp + 75 })}</dd></div>
              </dl>
              <p className="brief-goal">{learningBody(def)}</p>
              {wxNote && <p className="brief-wx" role="note"><strong>{t('flight.game.weatherLabel')}</strong> {wxNote} {wxFx.handling.length ? t('flight.game.wxChanges', { list: wxFx.handling.join(', ') }) : t('flight.game.wxVisual')}</p>}
              <div className="row gap wrap brief-actions">
                <Btn kind="accent" icon="play" onClick={start}>{t('flight.game.start')}</Btn>
                {full && <Btn kind="ghost" icon="close" href={exitHref}>{t('flight.game.back')}</Btn>}
                <label className="check"><input type="checkbox" checked={assisted} onChange={(e) => actions.settings({ assisted: e.target.checked })} /> {t('flight.game.assistedMode')}</label>
              </div>
              {full && portrait && <p className="small rotate-tip">{t('flight.game.rotateTip')}</p>}
              <More label={t('flight.game.story')} icon="book" className="inline"><p className="small">{def.briefing}</p>{scene && <p className="small muted">{t('flight.game.scene', { text: scene })}</p>}</More>
              <More label={t('flight.game.howToFly')} icon="fly" className="inline" open={showHelp}>
                <ul className="brief-help">
                  {stickOn && <li>{t(def.lateral ? 'flight.game.helpStickHeading' : 'flight.game.helpStick', { thumb: t(stickSide === 'left' ? 'flight.game.thumbLeft' : 'flight.game.thumbRight') })}</li>}
                  {!stickOn && <li>{t('flight.game.helpButtons')}</li>}
                  <li>
                    <kbd>↑</kbd>/<kbd>W</kbd> {t('flight.game.keys.climb')} · <kbd>↓</kbd>/<kbd>S</kbd> {t('flight.game.keys.descend')} · <kbd>→</kbd>/<kbd>D</kbd> {t('flight.game.keys.more')} · <kbd>←</kbd>/<kbd>A</kbd> {t('flight.game.keys.less')} · <kbd>{t('flight.game.keys.space')}</kbd> {t('flight.game.keys.level')} · <kbd>P</kbd> {t('flight.game.keys.pause')}
                  </li>
                  {def.lateral && <li><kbd>Q</kbd>/<kbd>E</kbd> {t('flight.game.helpLateral')}</li>}
                  {def.landing && !def.goAround && <li>{slot(t('flight.game.helpApproach'), 'key', <kbd>G</kbd>)}</li>}
                  <li>{t('flight.game.helpRings')}</li>
                </ul>
              </More>
              <More label={t('flight.game.ringsBoosters')} icon="star" className="inline">
                <ul className="guide-list">
                  {(Object.keys(RING_STYLE) as RingKind[]).map((k) => <li key={k}><i className="guide-dot" style={{ background: RING_STYLE[k].color }} /> <strong>{ringName(k)}.</strong> {ringBlurb(k)}</li>)}
                </ul>
                <p className="small">{slot(t('flight.game.boostersNote'), 'b', <strong>{t('flight.game.boostersWord')}</strong>)}</p>
                <ul className="guide-list">
                  {(Object.keys(BOOSTERS) as BoosterKind[]).map((k) => <li key={k}><i className="guide-dot" style={{ background: BOOSTERS[k].color }} /> <strong>{boosterName(k)}.</strong> {boosterBlurb(k)}</li>)}
                </ul>
              </More>
              <p className="small muted">{t(def.style === 'Arcade' ? 'flight.game.arcade' : 'flight.game.edu')} {t('flight.game.notTraining')}{full && !fsOk ? ` ${t('flight.game.toolbar')}` : ''}</p>
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="overlay">
            <div className="overlay-card narrow">
              <h2>{t('flight.game.paused')}</h2>
              <div className="row gap wrap"><Btn kind="accent" icon="play" onClick={resume}>{t('flight.game.resume')}</Btn><Btn kind="soft" icon="refresh" onClick={start}>{t('flight.game.restart')}</Btn><Btn kind="ghost" href={exitHref}>{t('flight.game.exitMission')}</Btn></div>
            </div>
          </div>
        )}

        {phase === 'debrief' && result && !result.success && (
          <div className="overlay">
            <div className="overlay-card">
              <Chip tone="warn">{t('flight.game.notCompleted')}</Chip>
              <h2>{t('flight.game.tryAgain')}</h2>
              <FlightReport def={def} result={result} compact />
              <div className="row gap wrap">
                <Btn kind="accent" icon="refresh" onClick={start}>{t('flight.game.retry')}</Btn>
                <Btn kind="ghost" href={exitHref}>{t('flight.game.exit')}</Btn>
              </div>
            </div>
          </div>
        )}
      </div>

      {full && (phase === 'flying' || phase === 'paused') && boost && <BoosterBar floating view={boost} onUse={(i) => game.current?.activateBooster(i)} />}
      {full && phase === 'flying' && (
        <>
          {stickOn ? (
            <>
              <TouchStick key={`stick-${run}`} mode={controls === 'fixed' ? 'fixed' : 'floating'} side={stickSide} deadZone={p.settings.deadZone ?? 0.12} sensitivity={p.settings.steering ?? 1}
                heading={!!def.lateral} reducedMotion={reducedMotion} onStick={(x, y) => game.current?.setInput({ y, h: def.lateral ? x : undefined })} />
              {!def.energy && <ThrottleLever key={`thr-${run}`} side={stickSide === 'left' ? 'right' : 'left'} read={readThr} onSet={(v) => game.current?.setThrottle(v)} />}
            </>
          ) : (<>
          <div className="tc tc-left" role="group" aria-label={t('flight.game.pitchControls')}>
            <button type="button" className="tc-btn" aria-label={t('flight.game.climb')} {...hold({ y: -1 })}><Icon name="up" size={36} /></button>
            <button type="button" className="tc-btn" aria-label={t('flight.game.descend')} {...hold({ y: 1 })}><Icon name="down" size={36} /></button>
          </div>
          <div className="tc tc-right" role="group" aria-label={t('flight.game.thrustControls')}>
            <button type="button" className="tc-btn" aria-label={t('flight.game.moreThrust')} {...hold({ x: 1 })}><Icon name="plus" size={32} /><span>{t('flight.game.thrust')}</span></button>
            <button type="button" className="tc-btn" aria-label={t('flight.game.lessThrust')} {...hold({ x: -1 })}><b aria-hidden="true">−</b><span>{t('flight.game.thrust')}</span></button>
          </div>
          {def.lateral && (
            <div className="tc-center" role="group" aria-label={t('flight.game.headingControls')}>
              <button type="button" className="tc-hdg" aria-label={t('flight.game.headingLeft')} {...hold({ h: -1 })}>{t('flight.game.hdgLeft')}</button>
              <button type="button" className="tc-hdg" aria-label={t('flight.game.headingRight')} {...hold({ h: 1 })}>{t('flight.game.hdgRight')}</button>
            </div>
          )}
          </>)}
          {canGoAround && <button type="button" className={`ga-call ${stickOn ? (stickSide === 'left' ? 'right' : 'left') : 'center'}`} onClick={() => game.current?.goAround()}>{t('flight.game.goAround')}</button>}
          <div className="game-actions" role="group" aria-label={t('flight.game.gameControls')}>
            <button type="button" className="ga-btn" aria-label={t('flight.game.pause')} onClick={pause}><Icon name="pause" size={22} /></button>
            <button type="button" className="ga-btn" aria-label={t('flight.game.restartMission')} onClick={start}><Icon name="refresh" size={22} /></button>
            {fsOk && <button type="button" className="ga-btn" aria-label={t(isFs ? 'flight.game.leaveFs' : 'flight.game.enterFs')} aria-pressed={isFs} onClick={toggleFs}><span aria-hidden="true">{isFs ? '⤡' : '⤢'}</span></button>}
            <a className="ga-btn" aria-label={t('flight.game.exitMission')} href={`#/${exitHref}`} onClick={() => audio.sfx('click')}><Icon name="close" size={22} /></a>
          </div>
        </>
      )}

      {!full && phase === 'flying' && (
        <div className="touch-controls" aria-label={t('flight.game.touchControls')}>
          <button type="button" className="touch-btn" aria-label={t('flight.game.lessThrust')} {...hold({ x: -1 })}>{t('flight.game.lessThrustBtn')}</button>
          <button type="button" className="touch-btn" aria-label={t('flight.game.climb')} {...hold({ y: -1 })}><Icon name="up" /> {t('flight.game.climb')}</button>
          <button type="button" className="touch-btn" aria-label={t('flight.game.descend')} {...hold({ y: 1 })}><Icon name="down" /> {t('flight.game.descend')}</button>
          <button type="button" className="touch-btn" aria-label={t('flight.game.moreThrust')} {...hold({ x: 1 })}>{t('flight.game.moreThrustBtn')}</button>
          {def.lateral && <button type="button" className="touch-btn" aria-label={t('flight.game.headingLeft')} {...hold({ h: -1 })}>{t('flight.game.headingLeftBtn')}</button>}
          {def.lateral && <button type="button" className="touch-btn" aria-label={t('flight.game.headingRight')} {...hold({ h: 1 })}>{t('flight.game.headingRightBtn')}</button>}
        </div>
      )}
      {!full && <p className="rotate-hint small muted">{t('flight.game.rotateHint')}</p>}

      {phase === 'debrief' && result?.success && (
        <MissionComplete def={def} result={result} gained={gained} prevBest={prevBest} reducedMotion={reducedMotion} lines={debrief(def, result)}
          actions={<>
            {nextHref && <Btn kind="accent" href={nextHref} icon="arrow">{nextLabel ?? t('flight.game.continue')}</Btn>}
            {(() => { const nx = nextMission(allMissions(), p, def.id); return nx ? <Btn kind="soft" href={`fly/${nx.id}`} icon="fly">{t('flight.game.next', { title: nx.title })}</Btn> : null; })()}
            <Btn kind="soft" icon="refresh" onClick={start}>{t('flight.game.flyAgain')}</Btn>
            <Btn kind="ghost" href="">{t('flight.game.dashboard')}</Btn>
          </>} />
      )}
    </div>
  );

  // A portal puts the game directly under <body>: no ancestor transform, overflow or stacking context can shrink it.
  return full ? createPortal(content, document.body) : content;
}
