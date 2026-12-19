import { displayName, useProgress } from '../store/progress';
import { ACHIEVEMENTS, dailyFor, dayKey, rankFor, stageFor, streak } from '../engine/gamification';
import { studyPlan, topicStats, weeklyPlan } from '../engine/personalize';
import { EN_EXERCISES, FACTS, GAME_AIRCRAFT, LIVERIES, SOURCES, allMissions, getTrack, liveLessons, recommendedLesson, trackProgress } from '../content';
import { nextMission } from '../game/browse';
import { AircraftArt, Bar, Btn, Chip, Icon } from '../components/ui';
import { LessonFinder } from '../components/LessonFinder';
import { fmtNum, fmtPct, t } from '../i18n/core';
import { lzAircraft, lzFact } from '../i18n/content';
import { achievementName, dailyText, rankName, stageName, topicName } from '../i18n/names';

export function Home() {
  const p = useProgress();
  const rank = rankFor(p.xp);
  const live = liveLessons();
  const passed = live.filter((l) => p.lessons[l.id]?.passed).length;
  const overall = live.length ? passed / live.length : 0;
  const next = recommendedLesson(p);
  const today = dayKey();
  const daily = dailyFor(today);
  const dailyCount = Math.min(daily.target, p.daily.date === today ? p.daily.counts[daily.key] ?? 0 : 0);
  const dailyDone = p.daily.date === today && p.daily.claimed;
  const factIndex = Math.floor(Date.now() / 86_400_000) % FACTS.length;
  const fact = FACTS[factIndex];
  const factSrc = SOURCES.find((s) => s.id === fact.source);
  const ac = lzAircraft(GAME_AIRCRAFT.find((a) => a.id === p.selectedAircraft) ?? GAME_AIRCRAFT[0]);
  const livery = LIVERIES.find((l) => l.id === p.livery)?.color ?? LIVERIES[0].color;
  const badges = Object.keys(p.achievements).length;
  const math = trackProgress(getTrack('math')!, p); const phys = trackProgress(getTrack('physics')!, p);
  const pre = { done: math.done + phys.done, total: math.total + phys.total };
  const stages = [
    { id: 'academy', name: t('home.map.preflight'), sub: t('home.map.preflightSub'), pct: pre.total ? pre.done / pre.total : 0, color: '#3a8dde', x: 70, y: 150 },
    { id: 'track/ppl', name: 'PPL', sub: t('home.map.ppl'), pct: trackProgress(getTrack('ppl')!, p).pct, color: '#f58220', x: 290, y: 95 },
    { id: 'track/cpl', name: 'CPL', sub: t('home.map.cpl'), pct: trackProgress(getTrack('cpl')!, p).pct, color: '#7a5af5', x: 510, y: 135 },
    { id: 'track/atpl', name: 'ATPL', sub: t('home.map.atpl'), pct: trackProgress(getTrack('atpl')!, p).pct, color: '#0b2545', x: 730, y: 65 },
  ];
  const enDone = EN_EXERCISES.filter((e) => p.english[e.id]?.done).length;
  const plan = studyPlan(p);
  const topics = topicStats(p).filter((x) => x.total >= 2);
  // At a glance: the next flight, the newest badge and the next aircraft, from data the app already keeps.
  const flight = nextMission(allMissions(), p);
  const lastBadge = ACHIEVEMENTS.filter((a) => p.achievements[a.id]).sort((a, b) => p.achievements[b.id] - p.achievements[a.id])[0];
  const nextAc = GAME_AIRCRAFT.filter((a) => a.unlockXp > p.xp).sort((a, b) => a.unlockXp - b.unlockXp)[0];
  const lastAc = GAME_AIRCRAFT.filter((a) => a.unlockXp > 0 && a.unlockXp <= p.xp).sort((a, b) => b.unlockXp - a.unlockXp)[0]; // i18n-ignore: comparison operators, not text

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">{stageName(stageFor(p))} · {rankName(rank.name)}</p>
          <h1>{t('home.welcome', { name: displayName(p.name) })}</h1>
          <p className="hero-sub">{next ? t('home.nextUp', { title: next.title, n: next.minutes }) : t('home.allPassed')}</p>
          <div className="row gap wrap">
            <Btn kind="accent" href={next ? `lesson/${next.id}` : 'exams'} icon="play">{t('home.continueLearning')}</Btn>
            <Btn kind="soft" href="fly" icon="fly">{t('home.flyMission')}</Btn>
          </div>
          <div className="hero-rank">
            <div className="row between small"><span>{rank.next ? t('home.xpToNext', { n: rank.toNext, rank: rankName(rank.next) }) : t('home.highestRank')}</span><span>{t('common.xp', { n: p.xp })}</span></div>
            <Bar value={rank.pct} color="#f58220" label={t('home.progressToNextRank')} />
          </div>
        </div>
        <a className="hero-aircraft" href="#/fly" aria-label={t('home.currentAircraft', { name: ac.name })}>
          <AircraftArt ac={ac} color={livery} width={230} />
          <span>{ac.name}</span><span className="small">{ac.cls}</span>
        </a>
      </section>

      <section className="stats" aria-label={t('home.stats.label')}>
        <div className="stat"><Icon name="academy" /><div><strong>{fmtPct(overall)}</strong><span>{t('home.stats.overall')}</span></div></div>
        <div className="stat"><Icon name="flame" /><div><strong>{t('common.days', { n: streak(p) })}</strong><span>{t('home.stats.streak')}</span></div></div>
        <div className="stat"><Icon name="bolt" /><div><strong>{fmtNum(p.xp)}</strong><span>{t('home.stats.xp')}</span></div></div>
        <div className="stat"><Icon name="trophy" /><div><strong>{badges} / {ACHIEVEMENTS.length}</strong><span>{t('home.stats.badges')}</span></div></div>
      </section>

      <section className="glance" aria-label={t('home.glance.label')}>
        {flight && <a className="glance-item" href={`#/fly/${flight.id}`}><span className="glance-icon"><Icon name="fly" size={18} /></span><span className="grow"><span className="glance-label">{t('home.glance.nextFlight')}</span><strong>{flight.title}</strong></span><Icon name="arrow" size={16} /></a>}
        <a className="glance-item" href="#/fly"><span className="glance-icon"><Icon name="star" size={18} /></span><span className="grow"><span className="glance-label">{nextAc ? t('home.glance.nextAircraft', { n: nextAc.unlockXp - p.xp }) : t('home.glance.hangar')}</span><strong>{nextAc ? nextAc.name : lastAc ? t('home.glance.unlocked', { name: lastAc.name }) : t('home.glance.allUnlocked')}</strong>{nextAc && <Bar value={p.xp / nextAc.unlockXp} color="#f58220" label={t('home.glance.progressTo', { name: nextAc.name })} />}</span></a>
        <a className="glance-item" href="#/profile"><span className="glance-icon"><Icon name="trophy" size={18} /></span><span className="grow"><span className="glance-label">{lastBadge ? t('home.glance.latestBadge') : t('home.glance.badges')}</span><strong>{lastBadge ? achievementName(lastBadge) : t('home.glance.firstBadge')}</strong></span><Icon name="arrow" size={16} /></a>
      </section>

      <LessonFinder />

      <section className="card">
        <div className="card-head"><h2>{t('home.map.title')}</h2></div>
        <div className="map-wrap">
          <svg viewBox="0 0 800 220" className="career-map" role="group" aria-label={t('home.map.label')}>
            <defs><linearGradient id="mapsky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#dff0ff" /><stop offset="1" stopColor="#f6fbff" /></linearGradient></defs>
            <rect width="800" height="220" rx="18" fill="url(#mapsky)" />
            {[[120, 40], [420, 30], [640, 180], [250, 190]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="46" ry="12" fill="#fff" opacity="0.9" />)}
            <path d="M70 150 C 160 60, 220 80, 290 95 S 440 170, 510 135 S 660 40, 730 65" fill="none" stroke="#9fc3ea" strokeWidth="5" strokeDasharray="2 12" strokeLinecap="round" />
            {stages.map((s, i) => (
              <a key={s.id} href={`#/${s.id}`} aria-label={t('home.map.stageAria', { name: s.name, n: Math.round(s.pct * 100) })}>
                <circle cx={s.x} cy={s.y} r="30" fill="#fff" stroke="#dfe6ee" strokeWidth="6" />
                <circle cx={s.x} cy={s.y} r="30" fill="none" stroke={s.color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${s.pct * 188.5} 188.5`} transform={`rotate(-90 ${s.x} ${s.y})`} />
                <text x={s.x} y={s.y + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill={s.color}>{fmtPct(s.pct)}</text>
                <text x={s.x} y={s.y + 52} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b2545">{s.name}</text>
                <text x={s.x} y={s.y + 68} textAnchor="middle" fontSize="11" fill="#5b6b7f">{s.sub}</text>
                <text x={s.x} y={s.y - 40} textAnchor="middle" fontSize="10" fontWeight="700" fill="#5b6b7f">{t('home.map.stage', { n: i + 1 })}</text>
              </a>
            ))}
          </svg>
        </div>
        <a className="english-track" href="#/english">
          <Icon name="english" /><div className="grow"><div className="row between"><strong>{t('home.english.title')}</strong><span className="small">{t('home.english.count', { done: enDone, total: EN_EXERCISES.length })}</span></div><Bar value={enDone / EN_EXERCISES.length} color="#12a594" label={t('home.english.progress')} /></div>
        </a>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>{t('home.daily.title')}</h2>{dailyDone ? <Chip tone="ok">{t('home.daily.completed')}</Chip> : <Chip tone="accent">{t('home.daily.reward', { n: 40 })}</Chip>}</div>
          <p>{dailyText(daily)}</p>
          <Bar value={dailyDone ? 1 : dailyCount / daily.target} color="#12a594" label={t('home.daily.progress')} />
          <div className="row between"><span className="small muted">{dailyDone ? t('home.daily.comeBack') : t('home.daily.count', { n: dailyCount, target: daily.target })}</span>{!dailyDone && <Btn small kind="soft" href={daily.link}>{t('common.start')}</Btn>}</div>
        </section>
        <section className="card">
          <div className="card-head"><h2>{t('home.fact.title')}</h2><Icon name="book" /></div>
          <p>{lzFact(factIndex, fact.text)}</p>
          <p className="small muted">{t('home.fact.source', { source: factSrc ? t('home.fact.sourceRef', { title: factSrc.title, org: factSrc.org, ref: factSrc.ref }) : fact.source })}</p>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>{t('home.plan.title')}</h2><span className="small muted">{t('home.plan.goal', { n: p.settings.dailyMinutes })}</span></div>
          <ul className="plan">
            {plan.map((i) => <li key={i.text}><a href={`#/${i.link}`}><span className="plan-min">{t('common.minShort', { n: i.minutes })}</span><span>{i.text}</span><Icon name="arrow" size={16} /></a></li>)}
          </ul>
          <p className="small muted">{weeklyPlan(p)}</p>
        </section>
        <section className="card">
          <div className="card-head"><h2>{t('home.heat.title')}</h2><span className="small muted">{t('home.heat.sub')}</span></div>
          {topics.length === 0 ? <p className="muted">{t('home.heat.empty')}</p> : (
            <div className="heat">
              {topics.map((x) => <div key={x.topic} className="heat-cell" style={{ background: `hsl(${Math.round(x.pct * 150)}, 62%, ${88 - x.pct * 10}%)` }} title={t('home.heat.cell', { correct: x.correct, total: x.total })}><strong>{fmtPct(x.pct)}</strong><span>{topicName(x.topic)}</span></div>)}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>{t('home.hangar.title')}</h2><Btn small kind="ghost" href="fly">{t('home.hangar.open')}</Btn></div>
        <div className="hangar-strip">
          {GAME_AIRCRAFT.map(lzAircraft).map((a) => {
            const locked = p.xp < a.unlockXp;
            return <div key={a.id} className={`hangar-item${a.id === p.selectedAircraft ? ' on' : ''}`}><AircraftArt ac={a} color={livery} width={130} locked={locked} /><strong>{a.name}</strong><span className="small muted">{locked ? t('home.hangar.unlocksAt', { n: a.unlockXp }) : a.cls}</span></div>;
          })}
        </div>
      </section>
    </div>
  );
}
