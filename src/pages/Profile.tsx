import { useMemo, useRef, useState } from 'react';
import { APP } from '../config';
import { actions, displayName, useProfiles, useProgress } from '../store/progress';
import { ACHIEVEMENTS, RANKS, dayKey, rankFor, stageFor, streak } from '../engine/gamification';
import { getTracks, liveLessons, trackProgress } from '../content';
import { audio } from '../engine/audio';
import { AccountPanel, InstallPanel } from '../cloud/Panels';
import { Bar, Btn, Chip, Icon, More, PageHead, Slider } from '../components/ui';
import { LanguageSetting } from '../components/LanguagePicker';
import { fmtDate, fmtDateTime, fmtNum, fmtPct, t, tMaybe } from '../i18n/core';
import { achievementDesc, achievementName, rankName, stageName } from '../i18n/names';

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return <label className="toggle"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span><strong>{label}</strong>{hint && <span className="small muted">{hint}</span>}</span></label>;
}

/** Backup reasons are stored as English ids; translate the known ones and show any other label as stored. */
const reasonName = (reason: string) => tMaybe(`store.backupReason.${reason}`) ?? reason;
const pct = (v: number) => fmtPct(v);

export function Profile() {
  const p = useProgress();
  const root = useProfiles();
  const [name, setName] = useState(displayName(p.name));
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [tick, setTick] = useState(0);
  const [restoreAt, setRestoreAt] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const backups = useMemo(() => actions.listBackups(), [tick, p]);
  const lastExport = actions.lastExport();
  const rank = rankFor(p.xp);
  const s = p.settings;
  const live = liveLessons();
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); return { key: dayKey(d), label: fmtDate(d, { day: 'numeric', month: 'short' }), day: fmtDate(d, { day: 'numeric' }) }; });
  const maxXp = Math.max(1, ...days.map((d) => p.activity[d.key] ?? 0));
  const certificates = getTracks().map((t) => ({ t, pr: trackProgress(t, p) })).filter((x) => x.pr.total >= 4 && x.pr.done === x.pr.total);

  const exportData = () => {
    const blob = new Blob([actions.exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `skyward-academy-${p.name.replace(/\W+/g, '-').toLowerCase()}-${dayKey()}.json`;
    a.click(); URL.revokeObjectURL(a.href);
    setTick((t) => t + 1);
    setMsg(t('profile.exported'));
  };
  // The field shows the localized default name; saving it unchanged keeps the stored name as it is.
  const saveName = () => { if (name.trim() !== displayName(p.name)) actions.rename(name); setMsg(t('profile.nameUpdated')); };
  const importData = async (f: File | undefined) => { if (!f) return; const err = actions.importData(await f.text()); setMsg(err ?? t('profile.imported')); };

  return (
    <div className="stack">
      <PageHead title={t('app.nav.profile')} sub={t('profile.sub', { stage: stageName(stageFor(p)), rank: rankName(rank.name) })} right={<Btn kind="soft" href="admin" icon="admin">{t('app.nav.admin')}</Btn>} />

      <section className="card">
        <div className="profile-top">
          <span className="avatar big">{displayName(p.name).slice(0, 1).toUpperCase()}</span>
          <div className="grow">
            <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); saveName(); }}>
              <label className="field inline"><span className="sr-only">{t('profile.displayName')}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} /></label>
              <Btn small kind="soft" onClick={() => { saveName(); }}>{t('profile.saveName')}</Btn>
              {p.guest && <Chip tone="warn">{t('profile.guestChip')}</Chip>}
            </form>
            <div className="row between small"><span>{rank.next ? t('profile.toNextRank', { xp: rank.toNext, rank: rankName(rank.next) }) : t('profile.highestRank')}</span><span>{t('common.xp', { n: p.xp })}</span></div>
            <Bar value={rank.pct} color="#f58220" label={t('profile.rankProgress')} />
          </div>
        </div>
        {msg && <p className="feedback ok" role="status">{msg}</p>}
      </section>

      <section className="stats" aria-label={t('profile.stats.label')}>
        <div className="stat"><Icon name="academy" /><div><strong>{t('profile.stats.ofTotal', { done: live.filter((l) => p.lessons[l.id]?.passed).length, total: live.length })}</strong><span>{t('profile.stats.lessonsPassed')}</span></div></div>
        <div className="stat"><Icon name="fly" /><div><strong>{fmtNum(Object.keys(p.missions).length)}</strong><span>{t('profile.stats.missions')}</span></div></div>
        <div className="stat"><Icon name="star" /><div><strong>{fmtNum(Object.values(p.missions).reduce((n, m) => n + m.stars, 0))}</strong><span>{t('profile.stats.stars')}</span></div></div>
        <div className="stat"><Icon name="flame" /><div><strong>{fmtNum(streak(p))}</strong><span>{t('profile.stats.streak', { n: Object.keys(p.activity).length })}</span></div></div>
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>{t('profile.activity.title')}</h2>
          <div className="activity" role="img" aria-label={t('profile.activity.label')}>
            {days.map((d) => <div key={d.key} className="activity-col" title={t('profile.activity.day', { date: d.label, xp: p.activity[d.key] ?? 0 })}><div className="activity-bar" style={{ height: `${((p.activity[d.key] ?? 0) / maxXp) * 100}%` }} /><span>{d.day}</span></div>)}
          </div>
          <p className="small muted">{t('profile.activity.note')}</p>
        </section>
        <section className="card">
          <h2>{t('profile.ranks.title')}</h2>
          <ol className="ranks">{RANKS.map((r, i) => <li key={r.name} className={i === rank.index ? 'on' : i < rank.index ? 'done' : ''}><span>{rankName(r.name)}</span><span className="small muted">{t('common.xp', { n: r.xp })}</span></li>)}</ol>
          <p className="small muted">{t('profile.ranks.note')}</p>
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>{t('profile.achievements.title')}</h2><span className="small muted">{t('profile.achievements.count', { n: Object.keys(p.achievements).length, total: ACHIEVEMENTS.length })}</span></div>
        <div className="badges">
          {ACHIEVEMENTS.map((a) => { const at = p.achievements[a.id]; return <div key={a.id} className={`badge${at ? ' on' : ''}`}><span className="badge-icon"><Icon name={at ? 'trophy' : 'lock'} size={22} /></span><strong>{achievementName(a)}</strong><span className="small muted">{achievementDesc(a)}</span>{at && <span className="small">{fmtDate(at)}</span>}</div>; })}
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>{t('profile.cert.title')}</h2></div>
        {certificates.length === 0 ? <p className="muted">{t('profile.cert.empty')}</p> : certificates.map(({ t: track, pr }) => (
          <div key={track.id} className="certificate">
            <p className="eyebrow">{t('profile.cert.eyebrow', { app: APP.name })}</p>
            <h3>{displayName(p.name)}</h3>
            <p>{t('profile.cert.passed', { n: pr.total })}</p>
            <h3 style={{ color: track.color }}>{t('profile.cert.pathway', { title: track.title })}</h3>
            <p className="small">{t('profile.cert.planned', { date: fmtDate(new Date(), { day: 'numeric', month: 'long', year: 'numeric' }), n: pr.planned })}</p>
            <p className="small muted">{t('profile.cert.note')}</p>
            <Btn small kind="soft" onClick={() => window.print()}>{t('profile.cert.print')}</Btn>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>{t('profile.settings.title')}</h2>
        <div className="settings-language">
          <h3>{t('app.language.title')}</h3>
          <LanguageSetting />
        </div>
        <div className="settings">
          <Toggle label={t('profile.settings.sfx')} checked={s.sfx} onChange={(v) => { actions.settings({ sfx: v }); if (v) setTimeout(() => audio.sfx('ok'), 50); }} hint={t('profile.settings.sfxHint')} />
          <Toggle label={t('profile.settings.engine')} checked={s.engine} onChange={(v) => actions.settings({ engine: v })} hint={t('profile.settings.engineHint')} />
          <Toggle label={t('profile.settings.voice')} checked={s.voice} onChange={(v) => actions.settings({ voice: v })} hint={t('profile.settings.voiceHint')} />
          <Toggle label={t('profile.settings.motion')} checked={s.reducedMotion} onChange={(v) => actions.settings({ reducedMotion: v })} hint={t('profile.settings.motionHint')} />
          <Toggle label={t('profile.settings.assisted')} checked={s.assisted} onChange={(v) => actions.settings({ assisted: v })} hint={t('profile.settings.assistedHint')} />
          <Slider label={t('profile.settings.volume')} value={s.volume} min={0} max={1} step={0.05} onChange={(v) => actions.settings({ volume: v })} format={pct} />
          <Slider label={t('profile.settings.speechRate')} value={s.speechRate} min={0.7} max={1.3} step={0.05} onChange={(v) => actions.settings({ speechRate: v })} format={pct} />
          <Toggle label={t('profile.settings.fps')} checked={s.showFps} onChange={(v) => actions.settings({ showFps: v })} hint={t('profile.settings.fpsHint')} />
          <Slider label={t('profile.settings.steering')} value={s.steering} min={0.6} max={1.6} step={0.1} onChange={(v) => actions.settings({ steering: v })} format={pct} />
          <div className="choice"><span><strong>{t('profile.settings.quality')}</strong><span className="small muted">{t('profile.settings.qualityHint')}</span></span><span className="segmented" role="group" aria-label={t('profile.settings.quality')}>{(["auto", "high", "low"] as const).map((q) => <button key={q} type="button" className={s.quality === q ? 'seg on' : 'seg'} aria-pressed={s.quality === q} onClick={() => actions.settings({ quality: q })}>{t(`profile.settings.qualities.${q}`)}</button>)}</span></div>
          <div className="choice"><span><strong>{t('profile.settings.graphics')}</strong><span className="small muted">{t('profile.settings.graphicsHint')}</span></span><span className="segmented" role="group" aria-label={t('profile.settings.graphics')}>{(["realistic", "classic"] as const).map((q) => <button key={q} type="button" className={(s.graphics ?? 'realistic') === q ? 'seg on' : 'seg'} aria-pressed={(s.graphics ?? 'realistic') === q} onClick={() => actions.settings({ graphics: q })}>{t(`profile.settings.graphicsModes.${q}`)}</button>)}</span></div>
          <Slider label={t('profile.settings.textSize')} value={s.textScale} min={0.9} max={1.3} step={0.05} onChange={(v) => actions.settings({ textScale: v })} format={pct} />
          <Slider label={t('profile.settings.dailyGoal')} value={s.dailyMinutes} min={10} max={90} step={5} unit="min" onChange={(v) => actions.settings({ dailyMinutes: v })} />
          <label className="field"><span>{t('profile.settings.framework')}</span>
            <select value={s.jurisdiction} onChange={(e) => actions.settings({ jurisdiction: e.target.value as typeof s.jurisdiction })}>
              {(['ICAO', 'EASA', 'FAA'] as const).map((j) => <option key={j} value={j}>{t(`profile.settings.frameworks.${j}`)}</option>)}
            </select></label>
        </div>
      </section>

      <section className="card" aria-labelledby="controls-h">
        <h2 id="controls-h">{t('profile.controls.title')}</h2>
        <div className="settings">
          <div className="choice"><span><strong>{t('profile.controls.touch')}</strong><span className="small muted">{t(`profile.controls.hints.${s.controls ?? 'floating'}`)}</span></span>
            <span className="segmented" role="group" aria-label={t('profile.controls.touch')}>{(['floating', 'fixed', 'buttons'] as const).map((k) => <button key={k} type="button" className={(s.controls ?? 'floating') === k ? 'seg on' : 'seg'} aria-pressed={(s.controls ?? 'floating') === k} onClick={() => actions.settings({ controls: k })}>{t(`profile.controls.names.${k}`)}</button>)}</span></div>
          <Toggle label={t('profile.controls.leftHanded')} checked={!!s.leftHanded} onChange={(v) => actions.settings({ leftHanded: v })} hint={t('profile.controls.leftHandedHint')} />
          <Toggle label={t('profile.controls.flashes')} checked={!!s.reduceFlashing} onChange={(v) => actions.settings({ reduceFlashing: v })} hint={t('profile.controls.flashesHint')} />
          <Slider label={t('profile.controls.deadZone')} value={s.deadZone ?? 0.12} min={0.05} max={0.3} step={0.01} onChange={(v) => actions.settings({ deadZone: v })} format={pct} />
          <p className="small muted">{t('profile.controls.note')}</p>
        </div>
      </section>

      <AccountPanel />
      <InstallPanel />

      <section className="card">
        <h2>{t('profile.profiles.title')}</h2>
        <ul className="profiles">
          {Object.values(root.profiles).map((pr) => (
            <li key={pr.id} className={pr.id === root.active ? 'on' : ''}>
              <span className="avatar">{displayName(pr.name).slice(0, 1).toUpperCase()}</span>
              <span className="grow"><strong>{displayName(pr.name)}{pr.guest ? ` ${t('app.guest')}` : ''}</strong><span className="small muted">{t('profile.profiles.line', { xp: pr.xp, n: Object.values(pr.lessons).filter((l) => l.passed).length })}</span></span>
              {pr.id === root.active ? <Chip tone="ok">{t('profile.profiles.active')}</Chip> : <Btn small kind="soft" onClick={() => { actions.switchProfile(pr.id); setName(displayName(pr.name)); setMsg(t('profile.profiles.switched', { name: displayName(pr.name) })); }}>{t('profile.profiles.switch')}</Btn>}
            </li>
          ))}
        </ul>
        <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); if (!newName.trim()) return; const migrated = actions.createProfile(newName); setName(newName.trim()); setNewName(''); setMsg(migrated ? t('profile.profiles.createdMigrated') : t('profile.profiles.created')); }}>
          <label className="field inline"><span className="sr-only">{t('profile.profiles.newName')}</span><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('profile.profiles.newName')} maxLength={30} /></label>
          <Btn kind="accent" disabled={!newName.trim()} onClick={() => { const migrated = actions.createProfile(newName); setName(newName.trim()); setNewName(''); setMsg(migrated ? t('profile.profiles.createdMigrated') : t('profile.profiles.created')); }}>{p.guest ? t('profile.profiles.createKeep') : t('profile.profiles.createAnother')}</Btn>
        </form>
      </section>

      <section className="card">
        <h2>{t('profile.data.title')}</h2>
        <p>{t('profile.data.text')}</p>
        <More label={t('profile.data.mic')} icon="mic" className="inline"><p className="small">{t('profile.data.micText')}</p></More>
        <div className="row gap wrap">
          <Btn kind="soft" onClick={exportData}>{t('profile.data.export')}</Btn>
          <Btn kind="soft" onClick={() => file.current?.click()}>{t('profile.data.import')}</Btn>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void importData(e.target.files?.[0]); e.target.value = ''; }} />
          {!confirmDelete ? <Btn kind="danger" onClick={() => setConfirmDelete(true)}>{t('profile.data.delete')}</Btn> : (
            <span className="row gap wrap"><strong>{t('profile.data.confirmDelete', { name: displayName(p.name) })}</strong><Btn kind="danger" onClick={() => { actions.deleteProfile(p.id); setConfirmDelete(false); setName(displayName('Cadet')); setMsg(t('profile.data.deleted')); }}>{t('profile.data.yesDelete')}</Btn><Btn kind="ghost" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</Btn></span>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>{t('profile.backups.title')}</h2><Btn small kind="soft" onClick={() => { actions.backupNow('Manual'); setTick((t) => t + 1); setMsg(t('profile.backups.saved')); }}>{t('profile.backups.now')}</Btn></div>
        <More label={t('profile.backups.how')} icon="refresh" className="inline"><p className="small">{t('profile.backups.howText', { n: 3 })}</p></More>
        <p className="small muted">{lastExport ? t('profile.backups.lastExport', { date: fmtDateTime(lastExport) }) : t('profile.backups.noExport')}</p>
        {backups.length === 0 ? <p className="muted">{t('profile.backups.empty')}</p> : (
          <ul className="backup-list">
            {backups.map((b) => (
              <li key={b.at}>
                <span className="grow"><strong>{fmtDateTime(b.at)}</strong><span className="small muted">{t('profile.backups.line', { reason: reasonName(b.reason), name: displayName(b.name), xp: b.xp, n: b.lessons })}</span></span>
                {restoreAt === b.at
                  ? <span className="row gap wrap"><Btn small kind="accent" onClick={() => { const err = actions.restoreBackup(b.at); setRestoreAt(null); setTick((t) => t + 1); setMsg(err ?? t('profile.backups.restored')); }}>{t('profile.backups.confirm')}</Btn><Btn small kind="ghost" onClick={() => setRestoreAt(null)}>{t('common.cancel')}</Btn></span>
                  : <Btn small kind="soft" onClick={() => setRestoreAt(b.at)}>{t('profile.backups.restore')}</Btn>}
              </li>
            ))}
          </ul>
        )}
        {msg && <p role="status" className="small ok-text">{msg}</p>}
      </section>
    </div>
  );
}
