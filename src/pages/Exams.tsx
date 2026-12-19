import { Fragment, useEffect, useMemo, useState } from 'react';
import type { Answer, ExamRecord, Question } from '../types';
import { actions, useProgress } from '../store/progress';
import { EXAM_POOLS, examPool, type ExamPool } from '../content';
import { byTopic, grade, isAnswered, isCorrect, pickQuestions } from '../engine/assessment';
import { audio } from '../engine/audio';
import { Bar, Btn, Chip, Empty, Icon, More, PageHead } from '../components/ui';
import { Feedback, QuestionView } from '../components/Quiz';
import { fmtDate, fmtPct, t } from '../i18n/core';
import { poolName, topicName } from '../i18n/names';

interface Config { pool: ExamPool; count: number; mode: 'practice' | 'exam'; minutes: number; topic: string }
interface Session { cfg: Config; questions: Question[]; seed: number; started: number }

/** Sentinel for "no topic filter"; topics themselves stay English ids (they are ids in progress records). */
const ALL_TOPICS = 'All topics';
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const modeName = (mode: 'practice' | 'exam') => t(mode === 'exam' ? 'exams.modeExam' : 'exams.modePractice');
/** Renders **bold** markers of a dictionary sentence as <strong>, so the sentence stays whole in the dictionary. */
const bold = (s: string) => s.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));

function Runner({ session, onDone }: { session: Session; onDone: (rec: ExamRecord, answers: Record<string, Answer>) => void }) {
  const { cfg, questions, seed } = session;
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  const [confirm, setConfirm] = useState(false);
  const limit = cfg.mode === 'exam' && cfg.minutes ? cfg.minutes * 60 : 0;
  const elapsed = (now - session.started) / 1000;
  const q = questions[i];

  const submit = () => {
    const r = grade(questions, answers, 0.75);
    if (cfg.mode === 'exam') for (const x of questions) actions.answer(x, r.results[x.id]);
    onDone({ id: `e${Date.now()}`, date: Date.now(), pool: cfg.pool, mode: cfg.mode, total: r.total, correct: r.correct, seconds: Math.round((Date.now() - session.started) / 1000), byTopic: byTopic(questions, r.results) }, answers);
  };
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, []);
  useEffect(() => { if (limit && elapsed >= limit) submit(); }, [elapsed, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const answeredCount = questions.filter((x) => isAnswered(x, answers[x.id])).length;
  const flaggedCount = Object.values(flags).filter(Boolean).length;
  const locked = cfg.mode === 'practice' && checked[q.id];
  const dotLabel = (n: number, answered: boolean, flagged: boolean) =>
    t(answered ? (flagged ? 'exams.dot.answeredFlag' : 'exams.dot.answered') : (flagged ? 'exams.dot.notAnsweredFlag' : 'exams.dot.notAnswered'), { n });
  return (
    <div className="stack">
      <div className="exam-bar">
        <Chip tone="navy">{t('exams.chip', { pool: poolName(cfg.pool), mode: modeName(cfg.mode) })}</Chip>
        <span className={`exam-clock${limit && limit - elapsed < 60 ? ' low' : ''}`} role="timer"><Icon name="clock" size={16} /> {limit ? t('exams.timeLeft', { time: clock(limit - elapsed) }) : clock(elapsed)}</span>
      </div>
      <div className="q-nav" role="group" aria-label={t('exams.navGroup')}>
        {questions.map((x, n) => <button key={x.id} type="button" className={`q-dot${n === i ? ' on' : ''}${isAnswered(x, answers[x.id]) ? ' answered' : ''}${flags[x.id] ? ' flagged' : ''}`} aria-label={dotLabel(n + 1, isAnswered(x, answers[x.id]), !!flags[x.id])} aria-current={n === i} onClick={() => setI(n)}>{n + 1}</button>)}
      </div>
      <div className="card q-card">
        <div className="row between"><span className="small muted">{t('exams.qOf', { i: i + 1, n: questions.length })}</span>
          <button type="button" className={`icon-btn${flags[q.id] ? ' on' : ''}`} aria-pressed={!!flags[q.id]} aria-label={flags[q.id] ? t('exams.removeBookmark') : t('exams.bookmark')} onClick={() => setFlags({ ...flags, [q.id]: !flags[q.id] })}><Icon name="bookmark" size={18} fill={!!flags[q.id]} /></button></div>
        <QuestionView key={q.id} q={q} value={answers[q.id]} onChange={(a) => setAnswers((s) => ({ ...s, [q.id]: a }))} disabled={locked} reveal={locked} seed={seed + i} />
        {locked && <Feedback q={q} ok={isCorrect(q, answers[q.id])} />}
        <div className="row gap wrap">
          <Btn kind="ghost" icon="back" disabled={i === 0} onClick={() => setI(i - 1)}>{t('exams.previous')}</Btn>
          {cfg.mode === 'practice' && !locked && <Btn disabled={!isAnswered(q, answers[q.id])} onClick={() => { const ok = isCorrect(q, answers[q.id]); setChecked({ ...checked, [q.id]: true }); actions.answer(q, ok); audio.sfx(ok ? 'ok' : 'bad'); }}>{t('exams.check')}</Btn>}
          {i + 1 < questions.length ? <Btn kind="soft" icon="arrow" onClick={() => setI(i + 1)}>{t('exams.next')}</Btn> : <Btn kind="accent" onClick={() => (answeredCount < questions.length ? setConfirm(true) : submit())}>{t('exams.finish')}</Btn>}
        </div>
      </div>
      <div className="row between wrap"><span className="small muted">{flaggedCount ? t('exams.answeredFlag', { a: answeredCount, n: questions.length, f: flaggedCount }) : t('exams.answered', { a: answeredCount, n: questions.length })}</span><Btn small kind="ghost" onClick={() => (answeredCount < questions.length ? setConfirm(true) : submit())}>{t('exams.submitNow')}</Btn></div>
      {confirm && (
        <div className="modal-back"><div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="exam-confirm">
          <h3 id="exam-confirm">{t('exams.confirmTitle')}</h3>
          <p>{t('exams.unanswered', { n: questions.length - answeredCount })}</p>
          <div className="row gap"><Btn kind="accent" onClick={submit}>{t('exams.submitAnyway')}</Btn><Btn kind="ghost" onClick={() => setConfirm(false)}>{t('exams.keepWorking')}</Btn></div>
        </div></div>
      )}
    </div>
  );
}

export function Exams() {
  const p = useProgress();
  const [cfg, setCfg] = useState<Config>({ pool: 'Physics', count: 10, mode: 'practice', minutes: 10, topic: ALL_TOPICS });
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<{ rec: ExamRecord; session: Session; answers: Record<string, Answer> } | null>(null);
  const pool = useMemo(() => examPool(cfg.pool), [cfg.pool]);
  const topics = useMemo(() => [ALL_TOPICS, ...new Set(pool.map((q) => q.topic ?? 'General'))], [pool]);
  const filtered = cfg.topic === ALL_TOPICS ? pool : pool.filter((q) => (q.topic ?? 'General') === cfg.topic);
  const start = () => { setResult(null); setSession({ cfg, questions: pickQuestions(filtered, cfg.count), seed: Math.floor(Math.random() * 1e6), started: Date.now() }); window.scrollTo({ top: 0 }); };

  if (session) return <Runner key={session.started} session={session} onDone={(rec, answers) => { actions.exam(rec); setResult({ rec, session, answers }); setSession(null); audio.sfx(rec.correct / rec.total >= 0.75 ? 'win' : 'fail'); window.scrollTo({ top: 0 }); }} />;

  if (result) {
    const { rec, session: s, answers } = result;
    const pct = rec.correct / rec.total;
    return (
      <div className="stack">
        <PageHead title={t('exams.results')} sub={t('exams.chip', { pool: poolName(rec.pool), mode: modeName(rec.mode) })} />
        <div className={`result ${pct >= 0.75 ? 'pass' : 'fail'}`}>
          <div className="result-score">{fmtPct(pct)}</div>
          <div><h3>{t('exams.correctIn', { c: rec.correct, n: rec.total, time: clock(rec.seconds) })}</h3>
            <p>{pct >= 0.75 ? t('exams.passText') : t('exams.failText')}</p>
            <div className="row gap wrap"><Btn kind="accent" icon="refresh" onClick={start}>{t('exams.retake')}</Btn><Btn kind="ghost" onClick={() => setResult(null)}>{t('exams.backToCenter')}</Btn></div></div>
        </div>
        <div className="card"><h3>{t('exams.byTopic')}</h3><ul className="weak">{Object.entries(rec.byTopic).map(([topic, v]) => <li key={topic}><span>{topicName(topic)}</span><Bar value={v.correct / v.total} color={v.correct / v.total >= 0.75 ? '#12a594' : '#f58220'} label={t('exams.topicScore', { topic: topicName(topic) })} /><span className="small muted">{v.correct}/{v.total}</span></li>)}</ul></div>
        <h2>{t('exams.review')}</h2>
        {s.questions.map((q, i) => <div key={q.id} className="card q-card"><div className="small muted">{t('exams.questionN', { n: i + 1 })}</div><QuestionView q={q} value={answers[q.id]} onChange={() => {}} disabled reveal seed={s.seed + i} /><Feedback q={q} ok={isCorrect(q, answers[q.id])} /></div>)}
      </div>
    );
  }

  const history = p.exams;
  return (
    <div className="stack">
      <PageHead title={t('exams.title')} sub={t('exams.sub')} back="knowledge" />
      <More label={t('exams.about')} icon="exam"><p>{bold(t('exams.aboutText'))}</p></More>
      <div className="card">
        <h3>{t('exams.setup')}</h3>
        <div className="form-grid">
          <label className="field"><span>{t('exams.subject')}</span><select value={cfg.pool} onChange={(e) => setCfg({ ...cfg, pool: e.target.value as ExamPool, topic: ALL_TOPICS })}>{EXAM_POOLS.map((x) => <option key={x} value={x}>{poolName(x)}</option>)}</select></label>
          <label className="field"><span>{t('exams.topic')}</span><select value={cfg.topic} onChange={(e) => setCfg({ ...cfg, topic: e.target.value })}>{topics.map((x) => <option key={x} value={x}>{x === ALL_TOPICS ? t('exams.allTopics') : topicName(x)}</option>)}</select></label>
          <label className="field"><span>{t('exams.count')}</span><select value={cfg.count} onChange={(e) => setCfg({ ...cfg, count: Number(e.target.value) })}>{[5, 10, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          <label className="field"><span>{t('exams.mode')}</span><select value={cfg.mode} onChange={(e) => setCfg({ ...cfg, mode: e.target.value as Config['mode'] })}><option value="practice">{t('exams.optPractice')}</option><option value="exam">{t('exams.optExam')}</option></select></label>
          <label className="field"><span>{t('exams.timeLimit')}</span><select value={cfg.minutes} disabled={cfg.mode !== 'exam'} onChange={(e) => setCfg({ ...cfg, minutes: Number(e.target.value) })}>{[0, 5, 10, 20, 40].map((n) => <option key={n} value={n}>{n ? t('common.minutes', { n }) : t('exams.noLimit')}</option>)}</select></label>
        </div>
        <div className="row between wrap"><span className="small muted">{t(filtered.length < cfg.count ? 'exams.availableAll' : 'exams.available', { n: filtered.length })}</span><Btn kind="accent" icon="play" onClick={start} disabled={!filtered.length}>{t('exams.start')}</Btn></div>
      </div>
      <div className="card">
        <div className="card-head"><h3>{t('exams.history')}</h3><span className="small muted">{t('exams.attempts', { n: history.length })}</span></div>
        {history.length === 0 ? <Empty>{t('exams.emptyHistory')}</Empty> : (
          <>
            <svg viewBox={`0 0 ${Math.max(300, Math.min(history.length, 20) * 34 + 40)} 130`} className="chart" role="img" aria-label={t('exams.chartAria')}>
              <line x1="30" y1="25" x2="100%" y2="25" stroke="#12a594" strokeDasharray="4 4" /><text x="2" y="29" fontSize="9" fill="#0d7f72">{fmtPct(0.75)}</text>
              {[...history].slice(0, 20).reverse().map((e, i) => { const h = (e.correct / e.total) * 100; return <g key={e.id}><rect x={36 + i * 34} y={100 - h * 1} width="22" height={h} rx="4" fill={h >= 75 ? '#12a594' : '#f58220'} /><text x={47 + i * 34} y="116" textAnchor="middle" fontSize="9" fill="#5b6b7f">{Math.round(h)}</text></g>; })}
            </svg>
            <ul className="schedule">{history.slice(0, 8).map((e) => <li key={e.id}><span>{t('exams.chip', { pool: poolName(e.pool), mode: t(e.mode === 'exam' ? 'exams.histExam' : 'exams.histPractice') })}</span><span className="small muted">{t('exams.histDetail', { c: e.correct, n: e.total, time: clock(e.seconds), date: fmtDate(e.date, { day: 'numeric', month: 'short' }) })}</span></li>)}</ul>
          </>
        )}
      </div>
    </div>
  );
}
