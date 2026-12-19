import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Answer, Question } from '../types';
import { APP } from '../config';
import { tutorAction, tutorAsk, tutorSourceName, type TutorAction, type TutorCtx, type TutorReply } from '../engine/tutor';
import { isAnswered, isCorrect } from '../engine/assessment';
import { actions, useProgress } from '../store/progress';
import { Btn, Icon } from './ui';
import { Feedback, QuestionView, answerText } from './Quiz';
import { t, useLocale } from '../i18n/core';
import { findLesson } from '../content';

// Pages publish what the learner is looking at so the tutor can answer in context.
let ctx: TutorCtx = {};
const subs = new Set<() => void>();
export function setTutorCtx(next: Partial<TutorCtx>, replace = false) { ctx = replace ? next : { ...ctx, ...next }; subs.forEach((s) => s()); }
const useTutorCtx = () => useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => ctx);

interface Msg { who: 'you' | 'tutor'; text: string; source?: TutorReply['source']; question?: Question }

const BUTTONS: TutorAction[] = ['simple', 'example', 'steps', 'hint', 'another', 'why', 'prereq', 'plan'];

function MiniQuestion({ q }: { q: Question }) {
  const [value, setValue] = useState<Answer>(undefined);
  const [checked, setChecked] = useState(false);
  return (
    <div className="mini-q">
      <QuestionView q={q} value={value} onChange={setValue} disabled={checked} reveal={checked} seed={q.prompt.length} />
      {checked ? <Feedback q={q} ok={isCorrect(q, value)} /> : <Btn small disabled={!isAnswered(q, value)} onClick={() => { const ok = isCorrect(q, value); setChecked(true); actions.answer(q, ok); if (!ok) setTutorCtx({ lastWrong: { q, given: answerText(q, value) } }); }}>{t('quiz.check')}</Btn>}
    </div>
  );
}

export function Tutor() {
  const p = useProgress();
  const c = useTutorCtx();
  useLocale();
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log, open]);

  const run = (a: TutorAction, label: string) => {
    const r = tutorAction(a, c, p, n);
    if (a === 'example' || a === 'steps') setN(n + (a === 'steps' ? 1 : 0));
    setLog((l) => [...l, { who: 'you', text: label }, { who: 'tutor', text: r.text, source: r.source, question: r.question }]);
  };
  const ask = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setText(''); setBusy(true);
    setLog((l) => [...l, { who: 'you', text: q }]);
    const r = await tutorAsk(q, c);
    setLog((l) => [...l, { who: 'tutor', text: r.text, source: r.source }]);
    setBusy(false);
  };

  return (
    <>
      <button type="button" className="tutor-fab" onClick={() => setOpen(true)} aria-label={t('tutor.openLabel')}><Icon name="tutor" size={22} /><span>{t('tutor.fab')}</span></button>
      {open && (
        <aside className="tutor" role="dialog" aria-label={t('tutor.dialog')}>
          <div className="tutor-head">
            <div><strong>{t('tutor.title')}</strong><div className="small">{APP.tutorEndpoint ? t('tutor.aiMode') : t('tutor.curriculumMode')}</div></div>
            <button type="button" className="icon-btn light" onClick={() => setOpen(false)} aria-label={t('tutor.close')}><Icon name="close" /></button>
          </div>
          <div className="tutor-body">
            <div className="msg tutor-msg">{c.lesson ? t('tutor.greetingLesson', { title: findLesson(c.lesson.id)?.lesson.title ?? c.lesson.title }) : t('tutor.greeting')}</div>
            {log.map((m, i) => (
              <div key={i} className={`msg ${m.who === 'you' ? 'you-msg' : 'tutor-msg'}`}>
                {m.text.split('\n').map((line, j) => <p key={j}>{line}</p>)}
                {m.question && <MiniQuestion q={m.question} />}
                {m.source && <div className="msg-src">{tutorSourceName(m.source)}</div>}
              </div>
            ))}
            {busy && <div className="msg tutor-msg">{t('tutor.thinking')}</div>}
            <div ref={end} />
          </div>
          <div className="tutor-actions">{BUTTONS.map((a) => { const label = t(`tutor.buttons.${a}`); return <button key={a} type="button" className="pill" onClick={() => run(a, label)}>{label}</button>; })}</div>
          <form className="tutor-input" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
            <label className="sr-only" htmlFor="tutor-q">{t('tutor.askLabel')}</label>
            <input id="tutor-q" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('tutor.placeholder')} autoComplete="off" />
            <Btn small disabled={!text.trim() || busy} onClick={() => void ask()} icon="arrow" label={t('tutor.send')} />
          </form>
        </aside>
      )}
    </>
  );
}
