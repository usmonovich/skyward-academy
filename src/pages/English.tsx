import { useEffect, useMemo, useRef, useState } from 'react';
import { actions, useProgress } from '../store/progress';
import { ATC_SCENARIOS, CALLSIGN, EN_EXERCISES, EN_STAGES, ICAO_DIMENSIONS, LISTENING, PHONETIC, type AtcScenario, type EnglishExercise } from '../content';
import { controllerTurn, dimensionFeedback, evaluate, languageNotes, type TurnLog } from '../engine/atc';
import { parseNum, shuffle } from '../engine/assessment';
import { XP } from '../engine/gamification';
import { audio } from '../engine/audio';
import { canListen, canSpeak, listen, speak, stopSpeaking } from '../engine/speech';
import { Bar, Btn, Chip, Icon, More, PageHead, PathHead, Slider } from '../components/ui';
import { QuizRunner } from '../components/Quiz';
import { fmtPct, t, useLocale } from '../i18n/core';
import type { TKey } from '../i18n/types';
import { lzAtc, lzExercise, lzListening, lzQuestion, lzStage } from '../i18n/content';

// Language rule: page chrome, instructions and feedback follow the app language. Everything the learner hears, says,
// reads back or is assessed on stays English: ATC transmissions, model answers, transcripts, phonetic words, numbers
// read aloud and answer options.

function Done({ id, score, detail, onAgain }: { id: string; score: number; detail: string; onAgain: () => void }) {
  const passed = score >= 0.6;
  return (
    <div className="card center">
      <h3>{passed ? t('english.done.complete') : t('english.done.keepPractising')}</h3>
      <p className="big-number">{fmtPct(score)}</p>
      <p className="muted">{detail}</p>
      {passed && id.startsWith('en-') && <div className="unlock-banner"><Icon name="fly" size={18} /> <span><strong>{t('english.done.flightUnlocked')}</strong> {t('english.done.flightText')}</span><Btn kind="accent" icon="fly" href={`fly/e-${id.replace(/^en-/, '')}`}>{t('english.done.flyIt')}</Btn></div>}
      <div className="row gap wrap center"><Btn kind="soft" icon="refresh" onClick={onAgain}>{t('common.retry')}</Btn><Btn kind="accent" href="english">{t('english.backToEnglish')}</Btn></div>
      <p className="small muted">{t('english.done.idNote', { id })}</p>
    </div>
  );
}

/* ------------------------------------------------------ Phonetic alphabet */
function Alphabet({ ex }: { ex: EnglishExercise }) {
  const p = useProgress();
  const [run, setRun] = useState(0);
  const rounds = useMemo(() => shuffle(PHONETIC).slice(0, 12).map(([letter, word]) => ({ letter, word, options: shuffle([word, ...shuffle(PHONETIC.filter((x) => x[1] !== word)).slice(0, 3).map((x) => x[1])]) })), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  if (rounds.length <= i) return <Done id={ex.id} score={correct / rounds.length} detail={t('english.alphabet.detail', { c: correct, n: rounds.length })} onAgain={() => { setRun(run + 1); setI(0); setCorrect(0); setPicked(null); }} />;
  const r = rounds[i];
  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    const ok = o === r.word;
    if (ok) setCorrect(correct + 1);
    audio.sfx(ok ? 'ok' : 'bad');
    if (p.settings.voice) speak(r.word, { rate: p.settings.speechRate });
    if (i + 1 === rounds.length) actions.english(ex.id, (correct + (ok ? 1 : 0)) / rounds.length, XP.englishExercise);
  };
  return (
    <div className="card center">
      <span className="small muted">{t('english.alphabet.progress', { i: i + 1, n: rounds.length })}</span>
      <Bar value={i / rounds.length} label={t('english.progressLabel')} />
      <div className="big-letter" aria-label={t('english.alphabet.letterAria', { letter: r.letter })}>{r.letter}</div>
      <p>{t('english.alphabet.question')}</p>
      <div className="options two">{r.options.map((o) => <button key={o} type="button" className={`option${picked ? (o === r.word ? ' right' : o === picked ? ' wrong' : '') : ''}`} disabled={!!picked} onClick={() => pick(o)}><span className="option-dot" />{o}</button>)}</div>
      {picked && <div className="row gap center"><span className={picked === r.word ? 'ok-text' : 'bad-text'}>{picked === r.word ? t('english.correct') : t('english.alphabet.wordIs', { word: r.word })}</span><Btn onClick={() => { setI(i + 1); setPicked(null); }} icon="arrow">{t('common.next')}</Btn></div>}
    </div>
  );
}

/* --------------------------------------------------------- Numbers by ear */
const D = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
const say = (s: string) => s.split('').map((c) => (c === '.' ? 'decimal' : D[Number(c)])).join(' ');
// `spoken` is the English radio transmission; `label` is the instruction key, translated when it is shown.
function makeNumber(kind: number): { label: TKey; spoken: string; answer: number; show: string } {
  const r = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
  switch (kind % 5) {
    case 0: { const h = String(r(1, 36) * 10).padStart(3, '0'); return { label: 'english.numbers.heading', spoken: `Turn left heading ${say(h)}`, answer: Number(h), show: h }; }
    case 1: { const fl = r(5, 39) * 10; return { label: 'english.numbers.flightLevel', spoken: `Climb flight level ${say(String(fl))}`, answer: fl, show: String(fl) }; }
    case 2: { const f = `1${r(18, 35)}.${r(0, 9)}`; return { label: 'english.numbers.frequency', spoken: `Contact Tower ${say(f)}`, answer: Number(f), show: f }; }
    case 3: { const q = r(985, 1035); return { label: 'english.numbers.qnh', spoken: `QNH ${say(String(q))}`, answer: q, show: String(q) }; }
    default: { const th = r(1, 9); const h = r(0, 1) * 5; return { label: 'english.numbers.altitude', spoken: `Descend to altitude ${D[th]} thousand${h ? ' five hundred' : ''} feet`, answer: th * 1000 + h * 100, show: `${th * 1000 + h * 100}` }; }
  }
}

function Numbers({ ex }: { ex: EnglishExercise }) {
  const p = useProgress();
  const [run, setRun] = useState(0);
  const rounds = useMemo(() => shuffle([0, 1, 2, 3, 4, 0, 1, 2]).map(makeNumber), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [value, setValue] = useState('');
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [text, setText] = useState(false);
  const r = rounds[i];
  const play = () => { audio.sfx('radio'); speak(r.spoken.replace(/niner/g, 'niner'), { rate: p.settings.speechRate * 0.95, voice: i }); };
  useEffect(() => { if (r && canSpeak()) play(); return stopSpeaking; }, [i, run]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Done id={ex.id} score={correct / rounds.length} detail={t('english.numbers.detail', { c: correct, n: rounds.length })} onAgain={() => { setRun(run + 1); setI(0); setCorrect(0); setValue(''); setChecked(false); }} />;
  const ok = checked && Math.abs(parseNum(value) - r.answer) < 0.001;
  const check = () => {
    const right = Math.abs(parseNum(value) - r.answer) < 0.001;
    setChecked(true); audio.sfx(right ? 'ok' : 'bad');
    if (right) setCorrect(correct + 1);
    if (i + 1 === rounds.length) actions.english(ex.id, (correct + (right ? 1 : 0)) / rounds.length, XP.englishExercise);
  };
  return (
    <div className="card">
      <span className="small muted">{t('english.numbers.progress', { i: i + 1, n: rounds.length })}</span>
      <Bar value={i / rounds.length} label={t('english.progressLabel')} />
      <p className="q-prompt">{t(r.label)}</p>
      <div className="row gap wrap">
        <Btn kind="soft" icon="sound" onClick={play} disabled={!canSpeak()}>{t('english.numbers.playAgain')}</Btn>
        <Btn kind="ghost" onClick={() => setText(!text)}>{text ? t('english.numbers.hideText') : t('english.numbers.showText')}</Btn>
      </div>
      {!canSpeak() && <p className="small muted">{t('english.numbers.noSpeech')}</p>}
      {(text || !canSpeak() || checked) && <p className="transcript">“{r.spoken}”</p>}
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (!checked && value) check(); }}>
        <label className="num-input"><span className="sr-only">{t('english.numbers.answer')}</span><input type="text" inputMode="decimal" value={value} disabled={checked} onChange={(e) => setValue(e.target.value)} placeholder={t('english.numbers.placeholder')} /></label>
        {!checked ? <Btn onClick={check} disabled={!value.trim()}>{t('english.numbers.check')}</Btn> : <Btn icon="arrow" onClick={() => { setI(i + 1); setValue(''); setChecked(false); setText(false); }}>{t('common.next')}</Btn>}
      </form>
      {checked && <div className={`feedback ${ok ? 'ok' : 'bad'}`}><strong>{ok ? t('english.correct') : t('english.numbers.notQuite')}</strong> {t('english.numbers.explain', { value: r.show })}</div>}
    </div>
  );
}

/* --------------------------------------------------------------- Listening */
function Listening({ ex }: { ex: EnglishExercise }) {
  const p = useProgress();
  const [idx, setIdx] = useState(0);
  const [rate, setRate] = useState(0.95);
  const [radio, setRadio] = useState(true);
  const [transcript, setTranscript] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [total, setTotal] = useState({ correct: 0, n: 0 });
  const [run, setRun] = useState(0);
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; stopSpeaking(); }, []);
  const passages = ex.passages ? LISTENING.filter((x) => ex.passages!.includes(x.id)) : LISTENING;
  const passage = passages[idx];
  const lp = passage && lzListening(passage); // localized title and question instructions; lines stay English
  if (!passage) {
    const score = total.n ? total.correct / total.n : 0;
    return <Done id={ex.id} score={score} detail={t('english.listening.detail', { c: total.correct, n: total.n })} onAgain={() => { setIdx(0); setTotal({ correct: 0, n: 0 }); setRun(run + 1); }} />;
  }
  const play = () => {
    stop.current = false; setPlaying(true);
    const speakers = [...new Set(passage.lines.map((l) => l.who))];
    const next = (i: number) => {
      if (stop.current || i >= passage.lines.length) { setPlaying(false); return; }
      if (radio) audio.sfx('radio');
      speak(passage.lines[i].text, { rate, voice: speakers.indexOf(passage.lines[i].who) + idx, onEnd: () => setTimeout(() => next(i + 1), 350) });
    };
    next(0);
  };
  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><h3>{t('english.listening.title', { i: idx + 1, n: passages.length, title: lp.title })}</h3><Chip>{passage.lines.length > 1 ? t('english.listening.conversation') : t('english.listening.broadcast')}</Chip></div>
        <div className="row gap wrap">
          {playing ? <Btn kind="soft" icon="pause" onClick={() => { stop.current = true; stopSpeaking(); setPlaying(false); }}>{t('english.listening.stop')}</Btn> : <Btn kind="accent" icon="sound" onClick={play} disabled={!canSpeak()}>{t('english.listening.play')}</Btn>}
          <Btn kind="ghost" onClick={() => setTranscript(!transcript)}>{transcript ? t('english.listening.hideTranscript') : t('english.listening.showTranscript')}</Btn>
          <label className="check"><input type="checkbox" checked={radio} onChange={(e) => setRadio(e.target.checked)} /> {t('english.listening.radioEffect')}</label>
        </div>
        <Slider label={t('english.listening.rate')} value={rate} min={0.7} max={1.3} step={0.05} onChange={setRate} format={(v) => fmtPct(v)} />
        {!canSpeak() && <p className="small muted">{t('english.listening.noSpeech')}</p>}
        {(transcript || !canSpeak()) && <div className="transcript">{passage.lines.map((l, i) => <p key={i}><strong>{l.who}:</strong> {l.text}</p>)}</div>}
      </div>
      <div className="card">
        <QuizRunner key={`${idx}-${run}`} questions={lp.questions} hints={false} finishLabel={idx + 1 < passages.length ? t('english.listening.nextPassage') : t('english.listening.finish')}
          onFinish={(_, c) => {
            const sum = { correct: total.correct + c, n: total.n + passage.questions.length };
            setTotal(sum); stop.current = true; stopSpeaking(); setPlaying(false); setTranscript(false);
            if (idx + 1 >= passages.length) actions.english(ex.id, sum.correct / sum.n, XP.englishExercise);
            setIdx(idx + 1);
          }} />
      </div>
      {p.settings.voice ? null : <p className="small muted">{t('english.listening.voiceOff')}</p>}
    </div>
  );
}

/* ---------------------------------------------------------- ATC simulator */
// `who` is an id (also a class name); its label is translated. `step` lets situations and item labels be shown in the
// current language while evaluation keeps the English scenario.
interface Line { who: 'ATC' | 'You' | 'Coach' | 'Situation'; text: string; step?: number; found?: string[]; missing?: string[]; notes?: string[]; model?: string }
const STYLE_KEY: Record<string, TKey> = { 'Standard phraseology': 'english.atc.style.standard', 'Plain language': 'english.atc.style.plain', 'Phraseology with plain language': 'english.atc.style.mixed' };

function AtcSession({ scn, onExit }: { scn: AtcScenario; onExit: () => void }) {
  const p = useProgress();
  const [stepIdx, setStepIdx] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [turns, setTurns] = useState<TurnLog[]>([]);
  const [text, setText] = useState('');
  const [meta, setMeta] = useState<{ spoken: boolean; confidence?: number; seconds?: number }>({ spoken: false });
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const stopListen = useRef<() => void>(() => {});
  const started = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const step = scn.steps[stepIdx];
  const finished = stepIdx >= scn.steps.length;
  const lz = lzAtc(scn); // display text only: title, intro, situations, item labels
  const itemLabel = (si: number, label: string) => { const j = scn.steps[si]?.required.findIndex((r) => r.label === label) ?? -1; return j >= 0 ? lz.steps[si].required[j]?.label ?? label : label; };
  const lineText = (l: Line) => (l.who === 'Situation' && l.step !== undefined ? lz.steps[l.step]?.situation ?? l.text : l.who === 'You' && !l.text ? t('english.atc.noTransmission') : l.text);

  const atcSay = (t: string) => { if (p.settings.voice && canSpeak()) { audio.sfx('radio'); speak(t, { rate: p.settings.speechRate, voice: 1 }); } };
  useEffect(() => {
    const first = scn.steps[0];
    setLines(first.kind === 'readback' ? [{ who: 'ATC', text: first.atc! }] : [{ who: 'Situation', text: first.situation!, step: 0 }]);
    if (first.kind === 'readback') atcSay(first.atc!);
    return () => { stopSpeaking(); stopListen.current(); };
  }, [scn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lines]);

  const transmit = () => {
    if (!step) return;
    const ev = evaluate(step, text);
    const notes = languageNotes(text, step);
    const turn = controllerTurn(step, ev, attempt);
    actions.atcTransmission();
    setTurns((t) => [...t, { step: stepIdx, attempt, text, spoken: meta.spoken, confidence: meta.confidence, seconds: meta.seconds, ev, notes }]);
    const add: Line[] = [{ who: 'You', text: text.trim(), step: stepIdx, found: ev.found, missing: ev.missing, notes, model: turn.advance ? step.model : undefined }];
    let spoken = turn.atc;
    add.push({ who: 'ATC', text: turn.atc });
    if (turn.coach) add.push({ who: 'Coach', text: turn.coach });
    if (turn.advance) {
      const next = scn.steps[stepIdx + 1];
      if (next?.kind === 'readback' && next.atc !== turn.atc) { add.push({ who: 'ATC', text: next.atc! }); spoken += ' ' + next.atc; }
      if (next?.kind === 'request') add.push({ who: 'Situation', text: next.situation!, step: stepIdx + 1 });
      setStepIdx(stepIdx + 1); setAttempt(0);
      if (!next) {
        const all = [...turns, { step: stepIdx, attempt, text, spoken: meta.spoken, ev, notes } as TurnLog];
        const firsts = all.filter((t) => t.attempt === 0);
        actions.english(`atc:${scn.id}`, firsts.filter((t) => t.ev.complete || t.ev.onlyCallsignMissing).length / scn.steps.length, XP.atcScenario);
        actions.english('en-atc', 1, XP.englishExercise);
      }
    } else setAttempt(attempt + 1);
    setLines((l) => [...l, ...add]);
    atcSay(spoken);
    setText(''); setMeta({ spoken: false }); setError('');
  };

  const mic = () => {
    if (listening) { stopListen.current(); return; }
    setError(''); setListening(true); started.current = Date.now(); stopSpeaking();
    stopListen.current = listen({
      onResult: (t, confidence) => { setText((prev) => (prev ? prev + ' ' : '') + t); setMeta({ spoken: true, confidence, seconds: (Date.now() - started.current) / 1000 }); },
      onError: setError,
      onEnd: () => setListening(false),
    });
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><div><h3>{lz.title}</h3><p className="small muted">{t('english.atc.levelCallsign', { level: lz.level, callsign: CALLSIGN })}</p></div><Btn small kind="ghost" onClick={onExit} icon="back">{t('english.atc.scenarios')}</Btn></div>
        <p>{lz.intro}</p>
        <div className="radio-log" aria-live="polite">
          {lines.map((l, i) => (
            <div key={i} className={`radio-line who-${l.who.toLowerCase()}`}>
              <span className="radio-who">{t(`english.atc.who.${l.who}`)}</span>
              <div>
                <p>{lineText(l)}</p>
                {l.who === 'You' && (
                  <div className="radio-fb">
                    {l.found?.map((f) => <Chip key={f} tone="ok">✓ {itemLabel(l.step ?? 0, f)}</Chip>)}
                    {l.missing?.map((f) => <Chip key={f} tone="warn">{t('english.atc.missing', { item: itemLabel(l.step ?? 0, f) })}</Chip>)}
                    {l.notes?.map((n) => <p key={n} className="small">{t('english.atc.languageNote', { note: n })}</p>)}
                    {l.model && <p className="small"><strong>{t('english.atc.suggested')}</strong> “{l.model}”</p>}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>

        {!finished && step && (
          <div className="radio-input">
            <div className="row between wrap"><Chip tone="navy">{STYLE_KEY[step.style] ? t(STYLE_KEY[step.style]) : step.style}</Chip><span className="small muted">{t(step.kind === 'readback' ? 'english.atc.readbackPrompt' : 'english.atc.requestPrompt', { i: stepIdx + 1, n: scn.steps.length })}</span></div>
            <label className="field"><span>{t('english.atc.yourTransmission')}</span>
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={canListen() ? t('english.atc.placeholderSpeak') : t('english.atc.placeholderType')} /></label>
            {meta.spoken && <p className="small muted">{meta.confidence ? t('english.atc.transcribedConf', { pct: fmtPct(meta.confidence) }) : t('english.atc.transcribed')}</p>}
            {error && <p className="bad-text" role="alert">{error}</p>}
            <div className="row gap wrap">
              {canListen() && <Btn kind={listening ? 'danger' : 'soft'} icon="mic" onClick={mic}>{listening ? t('english.atc.listening') : t('english.atc.speak')}</Btn>}
              <Btn kind="accent" onClick={transmit} icon="arrow">{t('english.atc.transmit')}</Btn>
              {step.kind === 'readback' && <Btn kind="ghost" icon="sound" onClick={() => atcSay(step.atc!)} disabled={!canSpeak()}>{t('english.atc.replay')}</Btn>}
            </div>
            <More label={canListen() ? t('english.atc.micLabel') : t('english.atc.typeOnlyLabel')} icon="mic" className="inline"><p className="small">{canListen() ? t('english.atc.micText') : t('english.atc.typeOnlyText')}</p></More>
          </div>
        )}
      </div>

      {finished && (
        <div className="card">
          <div className="card-head"><h3>{t('english.atc.completeTitle')}</h3><Chip tone="warn">{t('english.atc.provisional')}</Chip></div>
          <div className="dims">{dimensionFeedback(turns, scn.steps.length).map((d) => <div key={d.dim} className="dim"><strong>{d.dim}</strong><p>{d.note}</p></div>)}</div>
          <More label={t('english.atc.howLabel')} className="inline"><p className="small">{t('english.atc.howText')}</p></More>
          <div className="row gap wrap"><Btn kind="accent" icon="fly" href="fly/e-atc">{t('english.atc.flyReward')}</Btn><Btn kind="soft" onClick={onExit}>{t('english.atc.another')}</Btn><Btn kind="ghost" href="english">{t('english.backToEnglish')}</Btn></div>
        </div>
      )}
    </div>
  );
}

function Atc() {
  const p = useProgress();
  const [scn, setScn] = useState<AtcScenario | null>(null);
  if (scn) return <AtcSession key={scn.id} scn={scn} onExit={() => setScn(null)} />;
  return (
    <div className="stack">
      <More label={t('english.atc.controllerLabel')} icon="mic"><p>{t('english.atc.controllerText')}</p><p className="small muted">{t('english.atc.controllerNote')}</p></More>
      <div className="mission-grid">
        {ATC_SCENARIOS.map((s) => {
          const st = p.english[`atc:${s.id}`];
          const ls = lzAtc(s);
          return (
            <div key={s.id} className="mission-card plain">
              <div className="mission-body">
                <div className="row between"><strong>{ls.title}</strong>{st && <Chip tone="ok">{t('english.atc.best', { pct: fmtPct(st.best) })}</Chip>}</div>
                <p className="small">{ls.intro}</p>
                <p className="small muted">{t('english.atc.meta', { level: ls.level, n: s.steps.length })}</p>
                <Btn small kind="accent" icon="play" onClick={() => setScn(s)}>{t('english.atc.start')}</Btn>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function QuizExercise({ ex }: { ex: EnglishExercise }) {
  const [res, setRes] = useState<{ score: number; correct: number } | null>(null);
  const [run, setRun] = useState(0);
  if (res) return <Done id={ex.id} score={res.score} detail={t('english.quiz.detail', { c: res.correct, n: ex.questions!.length })} onAgain={() => { setRes(null); setRun(run + 1); }} />;
  return <div className="card"><QuizRunner key={run} questions={ex.questions!.map(lzQuestion)} onFinish={(score, correct) => { actions.english(ex.id, score, XP.englishExercise); setRes({ score, correct }); }} /></div>;
}

export function English({ exerciseId }: { exerciseId?: string }) {
  const p = useProgress();
  useLocale(); // re-render when the language changes
  const ex = EN_EXERCISES.find((e) => e.id === exerciseId);
  if (exerciseId && !ex) return <div className="card"><h2>{t('english.notFound')}</h2><Btn href="english">{t('english.backToEnglish')}</Btn></div>;
  if (ex) {
    return (
      <div className="stack">
        <PageHead title={lzExercise(ex).title} sub={t('english.exerciseSub', { stage: ex.stage, title: lzStage(EN_STAGES[ex.stage - 1]).title, n: ex.minutes })} back="english" />
        {ex.kind === 'quiz' && <QuizExercise key={ex.id} ex={ex} />}
        {ex.kind === 'alphabet' && <Alphabet key={ex.id} ex={ex} />}
        {ex.kind === 'numbers' && <Numbers key={ex.id} ex={ex} />}
        {ex.kind === 'listening' && <Listening key={ex.id} ex={ex} />}
        {ex.kind === 'atc' && <Atc />}
      </div>
    );
  }
  const done = EN_EXERCISES.filter((e) => p.english[e.id]?.done).length;
  return (
    <div className="stack">
      <PathHead eyebrow={t('english.eyebrow')} title={t('english.courseTitle')} done={done} total={EN_EXERCISES.length} unit={t('english.unit', { n: EN_EXERCISES.length })} color="#12a594" />
      <p className="small muted">{t('app.language.englishCourseNote')}</p>
      <More label={t('english.aboutIcao.label')}><p>{t('english.aboutIcao.text', { dims: ICAO_DIMENSIONS.map((d) => t(`engine.atc.dim.${d}`)).join(', ') })}</p><p className="small muted">{t('english.aboutIcao.note')}</p></More>
      {EN_STAGES.map((stage) => {
        const s = lzStage(stage);
        const list = EN_EXERCISES.filter((e) => e.stage === s.n);
        return (
          <section key={s.n} className="module-block" aria-label={t('english.stage.aria', { n: s.n, title: s.title })}>
            <div className="module-head">
              <h3><span className="code">{t('english.stage.code', { n: s.n })}</span>{s.title}</h3>
              <span className="module-count">{list.filter((e) => p.english[e.id]?.done).length}/{list.length}</span>
            </div>
            <p className="module-sub" title={s.topics.join(', ')}>{s.focus} · {s.topics.join(' · ')}</p>
            {list.length ? (
              <ul className="lessons">
                {list.map((e) => { const st = p.english[e.id]; const le = lzExercise(e); return (
                  <li key={e.id}><a className={`lesson-row ${st?.done ? 'done' : 'open'}`} href={`#/english/${e.id}`} title={le.blurb}>
                    <span className={`lesson-state ${st?.done ? 'done' : 'open'}`}><Icon name={st?.done ? 'check' : e.kind === 'atc' ? 'mic' : e.kind === 'listening' || e.kind === 'numbers' ? 'sound' : 'play'} size={st?.done ? 16 : 14} /></span>
                    <span className="lesson-main"><span className="lesson-title">{le.title}</span><span className="lesson-meta">{st ? t('english.stage.metaBest', { n: e.minutes, pct: fmtPct(st.best) }) : t('english.stage.meta', { n: e.minutes })}</span></span>
                    {st?.done && <span className="tag fly-tag" title={t('english.stage.rewardUnlocked')}><Icon name="fly" size={13} /><span className="sr-only">{t('english.stage.rewardUnlocked')}</span></span>}
                  </a></li>
                ); })}
              </ul>
            ) : <p className="lesson-row planned"><span className="lesson-state"><Icon name="clock" size={16} /></span><span className="lesson-main"><span className="lesson-title">{t('english.stage.planned')}</span><span className="lesson-meta">{t('english.stage.inDevelopment')}</span></span></p>}
          </section>
        );
      })}
    </div>
  );
}
