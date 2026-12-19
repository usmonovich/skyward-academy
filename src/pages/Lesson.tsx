import { useEffect, useMemo, useState } from 'react';
import type { Answer, Lesson, Question } from '../types';
import { APP } from '../config';
import { actions, useProgress } from '../store/progress';
import { SOURCES, findLesson, formulaById, getMission, isUnlocked, lessonStatus, nextLesson } from '../content';
import { grade, isAnswered, mulberry32, shuffle, type GradeResult } from '../engine/assessment';
import { ACHIEVEMENTS } from '../engine/gamification';
import { audio } from '../engine/audio';
import { canSpeak, speak, stopSpeaking } from '../engine/speech';
import { Bar, Btn, Chip, Icon, More, PageHead, Rich, Stars } from '../components/ui';
import { Feedback, QuestionView, QuizRunner, answerText } from '../components/Quiz';
import { Lab } from '../components/Labs';
import { setTutorCtx } from '../components/Tutor';
import { fmtPct, t, tMaybe } from '../i18n/core';
import type { TKey } from '../i18n/types';
import { lzFormula } from '../i18n/content';
import { lzUnit } from '../i18n/units';
import { achievementName, levelName, topicName } from '../i18n/names';

const STEPS: TKey[] = ['lesson.steps.overview', 'lesson.steps.concept', 'lesson.steps.examples', 'lesson.steps.practice', 'lesson.steps.assessment', 'lesson.steps.mission', 'lesson.steps.complete'];
/** A source's jurisdiction in the current language (the source register itself stays in its original language). */
const jurisdiction = (j: string) => tMaybe(`lesson.jurisdiction.${j}`) ?? j;

function FormulaCard({ id }: { id: string }) {
  const raw = formulaById(id);
  if (!raw) return null;
  const f = lzFormula(raw);
  return (
    <div className="formula-card">
      <div className="row between wrap"><strong>{f.name}</strong><a className="small" href="#/knowledge/formulas">{t('lesson.formula.open')}</a></div>
      <div className="formula-expr">{f.expr}</div>
      <p>{f.plain}</p>
      <ul className="vars">
        <li><code className="fx">{f.out.sym}</code> = {f.out.name}{f.out.unit && ` (${lzUnit(f.out.unit)})`}</li>
        {f.vars.map((v) => <li key={v.sym}><code className="fx">{v.sym}</code> = {v.name}{v.unit && ` (${lzUnit(v.unit)})`}</li>)}
      </ul>
      <More label={t('lesson.formula.notes')} icon="tutor" className="inline">
        <p><strong>{t('lesson.formula.valid')}</strong> {f.valid}</p>
        <p><strong>{t('lesson.formula.mistakes')}</strong> {f.mistakes.join(' ')}</p>
      </More>
    </div>
  );
}

function Assessment({ lesson, onPassed }: { lesson: Lesson; onPassed: () => void }) {
  const p = useProgress();
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<GradeResult | null>(null);
  const [gained, setGained] = useState(0);
  const seed = useMemo(() => Math.floor(Math.random() * 1e6), [attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  const questions = useMemo(() => shuffle(lesson.assessment, mulberry32(seed)), [lesson, seed]);
  const answered = questions.filter((q) => isAnswered(q, answers[q.id])).length;
  const already = p.lessons[lesson.id];

  const submit = () => {
    const r = grade(questions, answers, APP.passMark);
    for (const q of questions) actions.answer(q, r.results[q.id]);
    setGained(actions.assessment(lesson.id, r.score, r.passed));
    setResult(r);
    audio.sfx(r.passed ? 'win' : 'fail');
    const firstWrong = questions.find((q) => !r.results[q.id]);
    if (firstWrong) setTutorCtx({ lastWrong: { q: firstWrong, given: answerText(firstWrong, answers[firstWrong.id]) } });
    window.scrollTo({ top: 0 });
  };
  const retake = () => { setAnswers({}); setResult(null); setAttempt((a) => a + 1); window.scrollTo({ top: 0 }); };

  return (
    <div className="stack">
      {!result && (
        <div className="facts" aria-label={t('lesson.assess.details')}>
          <span><Icon name="exam" size={15} /> {t('common.questions', { n: questions.length })}</span>
          <span>{t('lesson.assess.passMark', { pct: fmtPct(APP.passMark) })}</span>
          {already?.passed && <span className="ok-text">{t('lesson.assess.passedBest', { pct: fmtPct(already.best) })}</span>}
        </div>
      )}
      {result && (
        <div className={`result ${result.passed ? 'pass' : 'fail'}`} role="status">
          <div className="result-score">{fmtPct(result.score)}</div>
          <div>
            <h3>{result.passed ? t('lesson.assess.passed') : t('lesson.assess.notPassed')}</h3>
            <p>{t('lesson.assess.score', { correct: result.correct, total: result.total })} {result.passed ? (gained > 0 ? t('lesson.assess.earned', { n: gained }) : t('lesson.assess.stands')) : t('lesson.assess.need', { pct: fmtPct(APP.passMark) })}</p>
            <div className="row gap wrap">
              {result.passed ? <Btn kind="accent" icon="fly" onClick={onPassed}>{t('lesson.assess.toBriefing')}</Btn> : <Btn kind="accent" icon="refresh" onClick={retake}>{t('lesson.assess.retake')}</Btn>}
              {result.passed && <Btn kind="ghost" icon="refresh" onClick={retake}>{t('lesson.assess.retakeHigher')}</Btn>}
            </div>
          </div>
        </div>
      )}
      {questions.map((q, i) => (
        <div key={q.id} className="card q-card">
          <div className="small muted">{t('lesson.assess.question', { n: i + 1 })}</div>
          <QuestionView q={q} value={answers[q.id]} onChange={(a) => setAnswers((s) => ({ ...s, [q.id]: a }))} disabled={!!result} reveal={!!result} seed={seed + i} />
          {result && <Feedback q={q} ok={result.results[q.id]} />}
        </div>
      ))}
      {!result && (
        <div className="submit-bar">
          <span className="small muted">{t('lesson.assess.answered', { n: answered, total: questions.length })}</span>
          <Btn kind="accent" onClick={submit} disabled={answered < questions.length}>{t('lesson.assess.submit')}</Btn>
        </div>
      )}
    </div>
  );
}

function Examples({ lesson }: { lesson: Lesson }) {
  const [shown, setShown] = useState<Record<number, number>>({});
  return (
    <div className="stack">
      <p className="hint-line">{t('lesson.examples.predict')}</p>
      {lesson.examples.map((ex, i) => {
        const n = shown[i] ?? 1;
        return (
          <div key={ex.title} className="card">
            <h3>{t('lesson.examples.title', { n: i + 1, title: ex.title })}</h3>
            <ol className="steps">{ex.steps.slice(0, n).map((s) => <li key={s}><Rich text={s} /></li>)}</ol>
            {n < ex.steps.length ? <Btn small kind="soft" onClick={() => setShown({ ...shown, [i]: n + 1 })}>{t('lesson.examples.nextStep')}</Btn> : <Chip tone="ok">{t('lesson.examples.complete')}</Chip>}
          </div>
        );
      })}
      {lesson.sections.filter((s) => s.lab).map((s) => <Lab key={s.lab} id={s.lab!} />)}
    </div>
  );
}

export function LessonPage({ id, view }: { id: string; view?: string }) {
  const p = useProgress();
  const found = findLesson(id);
  const state = p.lessons[id];
  const [step, setStep] = useState(view === 'complete' && state?.passed ? 6 : 0);
  const [practice, setPractice] = useState<{ score: number; correct: number } | null>(null);
  const [practiceRun, setPracticeRun] = useState(0);
  const [reading, setReading] = useState<string | null>(null);

  useEffect(() => {
    if (found) { actions.visit(id); setTutorCtx({ lesson: found.lesson }, true); }
    return () => { setTutorCtx({}, true); stopSpeaking(); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!found || lessonStatus(id) !== 'published') return <div className="card"><h2>{t('lesson.notAvailable')}</h2><p>{t('lesson.notAvailableText')}</p><Btn href="academy">{t('academy.back')}</Btn></div>;
  const { lesson, track, module } = found;
  if (!isUnlocked(id, p)) return <div className="card"><h2>{lesson.title}</h2><p><Icon name="lock" size={18} /> {t('lesson.lockedText', { module: module.title })}</p><Btn href={`track/${track.id}`}>{t('lesson.openTrack', { title: track.title })}</Btn></div>;

  const passed = !!state?.passed;
  const mission = getMission(lesson.missionId);
  const missionState = p.missions[lesson.missionId];
  const next = nextLesson(id, p);
  const canOpen = (i: number) => i <= 4 || passed;
  const go = (i: number) => { if (canOpen(i)) { setStep(i); stopSpeaking(); setReading(null); window.scrollTo({ top: 0 }); } };
  const saved = p.savedLessons.includes(id);
  const read = (key: string, text: string) => {
    if (reading === key) { stopSpeaking(); setReading(null); return; }
    setReading(key);
    speak(text.replace(/[*`]/g, ''), { rate: p.settings.speechRate, onEnd: () => setReading(null) });
  };
  const recentBadges = ACHIEVEMENTS.filter((a) => p.achievements[a.id] && Date.now() - p.achievements[a.id] < 30 * 60_000); // i18n-ignore: comparison operators, not text
  const topic = lesson.assessment[0]?.topic;
  const mastery = topic && p.topics[topic] ? p.topics[topic].correct / p.topics[topic].total : null;

  return (
    <div className="stack lesson">
      <PageHead title={lesson.title} sub={`${track.title} · ${module.title}`} back={`track/${track.id}`}
        right={<button type="button" className={`icon-btn${saved ? ' on' : ''}`} aria-pressed={saved} aria-label={saved ? t('lesson.unsave') : t('lesson.save')} onClick={() => actions.toggle('savedLessons', id)}><Icon name="bookmark" fill={saved} /></button>} />

      <ol className="stepper" aria-label={t('lesson.phases')}>
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" className={`step${i === step ? ' on' : ''}${(i < step || (passed && i <= 4)) ? ' done' : ''}`} disabled={!canOpen(i)} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
              <span className="step-n">{!canOpen(i) ? <Icon name="lock" size={13} /> : i + 1}</span><span className="step-name">{t(s)}</span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="stack">
          <div className="facts" aria-label={t('lesson.details')}>
            <span><Icon name="clock" size={15} /> {t('common.minShort', { n: lesson.minutes })}</span>
            <span>{levelName(lesson.level)}</span>
            {passed && <span className="ok-text">{t('lesson.assess.passedBest', { pct: fmtPct(state?.best ?? 0) })}</span>}
            <span className="draft" title={t('lesson.draftTitle')}>{t('lesson.draft')}</span>
          </div>
          <div className="card lesson-key">
            <p className="eyebrow">{t('lesson.keyIdea')}</p>
            <p className="lead">{lesson.intro}</p>
            <h3>{t('lesson.willBeAble')}</h3>
            <ul className="ticks">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          </div>
          <More label={t('lesson.prereqSources', { n: lesson.sources.length })}>
            <h4>{t('lesson.prereqs')}</h4>
            {lesson.prereqs?.length ? <ul className="ticks plain">{lesson.prereqs.map((pid) => { const f = findLesson(pid); return f ? <li key={pid}><a href={`#/lesson/${pid}`}>{f.lesson.title}</a> {p.lessons[pid]?.passed ? <Chip tone="ok">{t('lesson.passed')}</Chip> : <Chip>{t('lesson.recommendedFirst')}</Chip>}</li> : null; })}</ul> : <p className="muted">{t('lesson.noPrereqs')}</p>}
            <h4>{t('lesson.sources')}</h4>
            <ul className="sources">{lesson.sources.map((sid) => { /* i18n-ignore: bibliographic source register stays in its original language */ const s = SOURCES.find((x) => x.id === sid); return s ? <li key={sid}>{s.title} — {s.org} ({s.ref}). <span className="muted">{jurisdiction(s.jurisdiction)}.</span></li> : null; })}</ul>
          </More>
          <div className="row gap"><Btn kind="accent" icon="arrow" onClick={() => go(1)}>{t('lesson.start')}</Btn></div>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          {lesson.sections.map((s) => (
            <section key={s.h} className="card section">
              <div className="row between"><h3>{s.h}</h3>{canSpeak() && p.settings.voice && <button type="button" className="icon-btn" aria-label={reading === s.h ? t('lesson.stopReading') : t('lesson.readAloud', { title: s.h })} onClick={() => read(s.h, `${s.h}. ${s.body.join(' ')}`)}><Icon name={reading === s.h ? 'pause' : 'sound'} size={18} /></button>}</div>
              {s.body.map((b) => <p key={b}><Rich text={b} /></p>)}
              {s.formula && <FormulaCard id={s.formula} />}
              {s.lab && <Lab id={s.lab} />}
              {s.note && <div className="callout"><Icon name="tutor" size={18} /><p><Rich text={s.note} /></p></div>}
            </section>
          ))}
          <div className="row gap"><Btn kind="ghost" onClick={() => go(0)}>{t('common.back')}</Btn><Btn kind="accent" icon="arrow" onClick={() => go(2)}>{t('lesson.toExamples')}</Btn></div>
        </div>
      )}

      {step === 2 && (<><Examples lesson={lesson} /><div className="row gap"><Btn kind="ghost" onClick={() => go(1)}>{t('common.back')}</Btn><Btn kind="accent" icon="arrow" onClick={() => go(3)}>{t('lesson.toPractice')}</Btn></div></>)}

      {step === 3 && (
        <div className="stack">
          {!practice ? (
            <div className="card">
              <QuizRunner key={practiceRun} questions={lesson.practice} finishLabel={t('lesson.finishPractice')}
                onQuestion={(q: Question) => setTutorCtx({ question: q })}
                onWrong={(q, given) => setTutorCtx({ lastWrong: { q, given } })}
                onFinish={(score, correct) => { setPractice({ score, correct }); setTutorCtx({ question: undefined }); }} />
            </div>
          ) : (
            <div className="card center">
              <h3>{t('lesson.practiceComplete')}</h3>
              <p className="big-number">{practice.correct} / {lesson.practice.length}</p>
              <p className="muted">{practice.score >= 0.8 ? t('lesson.ready') : t('lesson.review')}</p>
              <div className="row gap wrap center"><Btn kind="soft" icon="refresh" onClick={() => { setPractice(null); setPracticeRun((r) => r + 1); }}>{t('lesson.practiseAgain')}</Btn><Btn kind="ghost" onClick={() => go(1)}>{t('lesson.reviewConcept')}</Btn><Btn kind="accent" icon="arrow" onClick={() => go(4)}>{t('lesson.takeAssessment')}</Btn></div>
            </div>
          )}
        </div>
      )}

      {step === 4 && <Assessment lesson={lesson} onPassed={() => go(5)} />}

      {step === 5 && mission && (
        <div className="stack">
          <div className="card mission-unlock">
            <Chip tone="accent">{t('lesson.mission.unlocked')}</Chip>
            <h2>{mission.title}</h2>
            <p><strong>{t('lesson.mission.objective')}</strong> {mission.objective}</p>
            <More label={t('lesson.mission.briefing')} icon="fly" className="inline"><p>{mission.briefing}</p><p><strong>{t('lesson.mission.practise')}</strong> {mission.outcome}</p></More>
            <div className="row gap wrap">
              <Btn kind="accent" icon="fly" href={`fly/${mission.id}/${id}`}>{missionState ? t('lesson.mission.flyAgain') : t('lesson.mission.start')}</Btn>
              <Btn kind="ghost" onClick={() => go(6)}>{missionState ? t('common.continue') : t('lesson.mission.skip')}</Btn>
              {missionState && <Stars n={missionState.stars} size={22} />}
            </div>
            <p className="small muted">{t('lesson.mission.optional')}</p>
          </div>
        </div>
      )}

      {step === 6 && (
        <div className="stack">
          <div className={`card complete${p.settings.reducedMotion ? '' : ' celebrate'}`}>
            <span className="complete-badge"><Icon name="check" size={34} /></span>
            <h2>{t('lesson.done.title')}</h2>
            <p className="muted">{lesson.title}</p>
            <div className="complete-grid">
              <div><span>{t('lesson.done.assessment')}</span><strong>{fmtPct(state?.best ?? 0)}</strong></div>
              <div><span>{t('lesson.done.mission')}</span><strong>{missionState ? t('lesson.done.missionScore', { best: missionState.best }) : t('lesson.done.notFlown')}</strong>{missionState && <Stars n={missionState.stars} />}</div>
              <div><span>{t('lesson.done.xp')}</span><strong>{100 + ((state?.best ?? 0) >= 1 ? 25 : 0) + (missionState && mission ? mission.xp + missionState.stars * 25 : 0)}</strong></div>
              <div><span>{topic ? t('lesson.done.masteryTopic', { topic: topicName(topic) }) : t('lesson.done.mastery')}</span><strong>{mastery !== null ? fmtPct(mastery) : '—'}</strong>{mastery !== null && <Bar value={mastery} color="#12a594" label={t('lesson.done.topicMastery')} />}</div>
            </div>
            {recentBadges.length > 0 && <div className="row gap wrap center">{recentBadges.map((a) => <Chip key={a.id} tone="accent"><Icon name="trophy" size={14} /> {achievementName(a)}</Chip>)}</div>}
            <div className="row gap wrap center">
              {next ? <Btn kind="accent" icon="arrow" href={`lesson/${next.id}`}>{t('lesson.done.next', { title: next.title })}</Btn> : <Btn kind="accent" href="exams">{t('lesson.done.exams')}</Btn>}
              {!missionState && mission && <Btn kind="soft" icon="fly" href={`fly/${mission.id}/${id}`}>{t('lesson.done.fly')}</Btn>}
              <Btn kind="ghost" onClick={() => go(1)}>{t('lesson.done.review')}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
