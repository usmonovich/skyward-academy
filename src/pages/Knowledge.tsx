import { useMemo, useState } from 'react';
import type { Question, Term } from '../types';
import { actions, useProgress } from '../store/progress';
import { ENCYCLOPEDIA, FORMULAS, GAME_AIRCRAFT, GLOSSARY, LIVERIES, findLesson, getTerms, questionById } from '../content';
import { GRADES, gradeName, gradeWhen, isDue } from '../engine/srs';
import { dueCards, revisionLessons, weakTopics } from '../engine/personalize';
import { canSpeak, speak } from '../engine/speech';
import { AircraftArt, Bar, Btn, Chip, Empty, Icon, More, PageHead, Tabs } from '../components/ui';
import { FormulaLab } from '../components/Labs';
import { QuizRunner } from '../components/Quiz';
import { fmtDate, fmtFixed, fmtPct, t as tr } from '../i18n/core';
import { lzEncyclopedia, lzFormula } from '../i18n/content';
import { levelName, poolName, subjectName, topicName } from '../i18n/names';
import { matches } from '../i18n/search';
import { lzUnit } from '../i18n/units';

const TAB_IDS = ['dictionary', 'flashcards', 'formulas', 'aircraft', 'cockpit', 'revision'] as const;
type Tab = (typeof TAB_IDS)[number];

/** The English glossary entry of a term (custom CMS terms have none: they are their own source). */
const EN_TERMS = new Map(GLOSSARY.map((x) => [x.id, x]));
const enTerm = (x: Term): Term => EN_TERMS.get(x.id) ?? x;
/** Search in both languages: the plain substring match, plus folded/stemmed words and glossary synonyms (ВПП ↔ runway). */
const formulaById = (id: string) => FORMULAS.find((x) => x.id === id);
const found = (text: string, q: string) => q === '' || text.toLowerCase().includes(q.toLowerCase()) || matches(text, q);

/* -------------------------------------------------------------- Dictionary */
function Dictionary() {
  const p = useProgress();
  const terms = getTerms();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState<string | null>(null);
  const cats = ['All', 'Favourites', ...new Set(terms.map((t) => t.cat))];
  const termById = (id: string) => terms.find((x) => x.id === id);
  const catLabel = (c: string) => (c === 'All' ? tr('knowledge.dict.all') : c === 'Favourites' ? tr('knowledge.dict.favourites') : c);
  const list = terms.filter((t) => {
    const en = enTerm(t);
    const text = en === t ? `${t.term} ${t.def}` : `${t.term} ${t.def} ${en.term} ${en.def}`;
    return (cat === 'All' || (cat === 'Favourites' ? p.favTerms.includes(t.id) : t.cat === cat)) && found(text, q);
  });
  return (
    <div className="stack">
      <div className="toolbar">
        <label className="search"><Icon name="search" size={18} /><span className="sr-only">{tr('knowledge.dict.searchLabel')}</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('knowledge.dict.placeholder', { n: terms.length })} /></label>
        <label><span className="sr-only">{tr('knowledge.dict.category')}</span><select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select></label>
      </div>
      {list.length === 0 && <Empty>{tr('knowledge.dict.empty')}</Empty>}
      <ul className="terms">
        {list.map((t) => {
          const fav = p.favTerms.includes(t.id); const card = !!p.cards[t.id]; const isOpen = open === t.id;
          return (
            <li key={t.id} className={`term${isOpen ? ' open' : ''}`}>
              <button type="button" className="term-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.id)}>
                <span><strong>{t.term}</strong><span className="small muted"> · {t.cat}</span></span><span className="term-def">{t.def}</span>
              </button>
              {isOpen && (
                <div className="term-body">
                  <p><strong>{tr('knowledge.dict.tech')}</strong> {t.tech}</p>
                  <p><strong>{tr('knowledge.dict.example')}</strong> {tr('knowledge.quote', { text: t.example })}</p>
                  <p><strong>{tr('knowledge.dict.context')}</strong> {t.context}</p>
                  {t.related.length > 0 && <p className="row gap wrap"><strong>{tr('knowledge.dict.related')}</strong>{t.related.map((r) => { const rt = termById(r); return rt ? <button key={r} type="button" className="pill" onClick={() => { setQ(''); setCat('All'); setOpen(r); }}>{rt.term}</button> : null; })}</p>}
                  <div className="row gap wrap">
                    {/* The speech voice is English, so it pronounces the English term. */}
                    {canSpeak() && <Btn small kind="soft" icon="sound" onClick={() => speak(enTerm(t).term.replace(/\(.*\)/, ''), { rate: 0.9 })}>{tr('knowledge.dict.pronounce')}</Btn>}
                    <Btn small kind={fav ? 'accent' : 'soft'} icon="heart" onClick={() => actions.toggle('favTerms', t.id)}>{fav ? tr('knowledge.dict.saved') : tr('knowledge.dict.save')}</Btn>
                    <Btn small kind={card ? 'ghost' : 'soft'} icon="cards" onClick={() => (card ? actions.removeCard(t.id) : actions.addCard(t.id))}>{card ? tr('knowledge.dict.removeCard') : tr('knowledge.dict.addCard')}</Btn>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------- Flashcards */
function Flashcards() {
  const p = useProgress();
  const terms = getTerms();
  const cats = [...new Set(terms.map((t) => t.cat))];
  const [deck, setDeck] = useState('due');
  const [queue, setQueue] = useState<string[] | null>(null);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const due = dueCards(p);
  const mine = Object.keys(p.cards);
  const deckIds = (d: string) => d === 'due' ? due : d === 'mine' ? mine : d === 'fav' ? p.favTerms : terms.filter((t) => t.cat === d).map((t) => t.id);
  const start = () => { setQueue(deckIds(deck).slice(0, 20)); setI(0); setFlipped(false); };

  if (queue) {
    const term = terms.find((t) => t.id === queue[i]);
    if (!term) return (
      <div className="card center"><h3>{tr('knowledge.cards.complete')}</h3><p className="muted">{tr('knowledge.cards.reviewed', { n: queue.length })}</p><Btn kind="accent" onClick={() => setQueue(null)}>{tr('knowledge.cards.backToDecks')}</Btn></div>
    );
    const en = enTerm(term);
    return (
      <div className="stack">
        <div className="row between"><span className="small muted">{tr('knowledge.cards.cardOf', { i: i + 1, n: queue.length })}</span><Btn small kind="ghost" onClick={() => setQueue(null)}>{tr('knowledge.cards.end')}</Btn></div>
        <Bar value={i / queue.length} label={tr('knowledge.cards.progress')} />
        <button type="button" className={`flashcard${flipped ? ' flipped' : ''}`} onClick={() => setFlipped(!flipped)} aria-label={flipped ? tr('knowledge.cards.showTerm') : tr('knowledge.cards.showExpl')}>
          <span className="flash-inner">
            <span className="flash-face flash-front"><span className="small">{term.cat}</span><strong>{term.term}</strong><span className="small">{tr('knowledge.cards.reveal')}</span></span>
            <span className="flash-face flash-back"><strong>{term.term}</strong><span>{term.def}</span><span className="small">{term.tech}</span><span className="small">{tr('knowledge.quote', { text: term.example })}</span></span>
          </span>
        </button>
        <div className="row gap wrap center">
          {canSpeak() && <Btn small kind="ghost" icon="sound" onClick={() => speak(flipped ? `${en.term}. ${en.def}` : en.term, { rate: 0.95 })}>{tr('knowledge.cards.listen')}</Btn>}
          <Btn small kind="ghost" icon="heart" onClick={() => actions.toggle('favTerms', term.id)}>{p.favTerms.includes(term.id) ? tr('knowledge.cards.favouriteOn') : tr('knowledge.cards.favourite')}</Btn>
        </div>
        {flipped ? (
          <div className="grades" role="group" aria-label={tr('knowledge.cards.rateGroup')}>
            {GRADES.map((g) => <button key={g.label} type="button" className={`grade grade-${g.label.toLowerCase()}`} onClick={() => { actions.reviewCard(term.id, g.q); setI(i + 1); setFlipped(false); }}>{gradeName(g.label)}<span className="small">{gradeWhen(g.q)}</span></button>)}
          </div>
        ) : <p className="small muted center">{tr('knowledge.cards.recallFirst')}</p>}
      </div>
    );
  }

  const decks: [string, string][] = [
    ['due', tr('knowledge.cards.deckDue', { n: due.length })], ['mine', tr('knowledge.cards.deckMine', { n: mine.length })], ['fav', tr('knowledge.cards.deckFav', { n: p.favTerms.length })],
    ...cats.map((c): [string, string] => [c, tr('knowledge.cards.deckCat', { name: c, n: terms.filter((t) => t.cat === c).length })]),
  ];
  return (
    <div className="stack">
      <div className="stats">
        <div className="stat"><Icon name="cards" /><div><strong>{mine.length}</strong><span>{tr('knowledge.cards.statCollection')}</span></div></div>
        <div className="stat"><Icon name="clock" /><div><strong>{due.length}</strong><span>{tr('knowledge.cards.statDue')}</span></div></div>
        <div className="stat"><Icon name="check" /><div><strong>{p.cardReviews}</strong><span>{tr('knowledge.cards.statReviews')}</span></div></div>
        <div className="stat"><Icon name="star" /><div><strong>{mine.filter((id) => p.cards[id].reps >= 3).length}</strong><span>{tr('knowledge.cards.statLearned')}</span></div></div>
      </div>
      <div className="card">
        <h3>{tr('knowledge.cards.chooseDeck')}</h3>
        <div className="pill-row" role="group" aria-label={tr('knowledge.cards.decks')}>
          {decks.map(([id, name]) => <button key={id} type="button" className={`pill${deck === id ? ' on' : ''}`} aria-pressed={deck === id} onClick={() => setDeck(id)}>{name}</button>)}
        </div>
        {deckIds(deck).length === 0 ? <Empty>{deck === 'due' ? tr('knowledge.cards.emptyDue') : tr('knowledge.cards.emptyDeck')}</Empty>
          : <Btn kind="accent" icon="play" onClick={start}>{tr('knowledge.cards.study', { n: Math.min(20, deckIds(deck).length) })}</Btn>}
        <More label={tr('knowledge.cards.howTitle')} icon="clock" className="inline"><p className="small">{tr('knowledge.cards.howText')}</p></More>
      </div>
      {mine.length > 0 && (
        <div className="card">
          <h3>{tr('knowledge.cards.schedule')}</h3>
          <ul className="schedule">{mine.slice(0, 12).map((id) => {
            const t = terms.find((x) => x.id === id); const c = p.cards[id];
            const dueText = isDue(c) ? tr('knowledge.cards.dueNow') : tr('knowledge.cards.dueOn', { date: fmtDate(c.due, { day: 'numeric', month: 'short' }) });
            return t ? <li key={id}><span>{t.term}</span><span className="small muted">{tr('knowledge.cards.schedLine', { due: dueText, interval: c.interval, ease: fmtFixed(c.ef, 2) })}</span></li> : null;
          })}</ul>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Formulas */
function Formulas() {
  const p = useProgress();
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('All');
  const [level, setLevel] = useState(0);
  const [favOnly, setFavOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // Filters use the English formula (ids, subject, level); the search covers the localized and the English text.
  const list = FORMULAS.filter((f) => {
    const l = lzFormula(f);
    const text = l === f ? `${f.name} ${f.topic} ${f.expr} ${f.aviation}` : `${l.name} ${l.topic} ${f.expr} ${l.aviation} ${f.name} ${f.topic} ${f.aviation}`;
    return (subject === 'All' || f.subject === subject) && (!level || f.level === level) && (!favOnly || p.favFormulas.includes(f.id)) && found(text, q);
  });
  return (
    <div className="stack">
      <div className="toolbar">
        <label className="search"><Icon name="search" size={18} /><span className="sr-only">{tr('knowledge.formulas.searchLabel')}</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('knowledge.formulas.placeholder')} /></label>
        <label><span className="sr-only">{tr('knowledge.formulas.subject')}</span><select value={subject} onChange={(e) => setSubject(e.target.value)}>{['All', 'Mathematics', 'Physics', 'Aviation'].map((s) => <option key={s} value={s}>{s === 'All' ? tr('common.all') : subjectName(s)}</option>)}</select></label>
        <label><span className="sr-only">{tr('knowledge.formulas.difficulty')}</span><select value={level} onChange={(e) => setLevel(Number(e.target.value))}><option value={0}>{tr('knowledge.formulas.anyDifficulty')}</option>{[1, 2, 3].map((n) => <option key={n} value={n}>{levelName(n)}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> {tr('knowledge.formulas.favourites')}</label>
      </div>
      {list.length === 0 && <Empty>{tr('knowledge.formulas.empty')}</Empty>}
      {list.map((source) => {
        const f = lzFormula(source);
        const isOpen = open === f.id; const fav = p.favFormulas.includes(f.id); const lesson = f.lessonId ? findLesson(f.lessonId)?.lesson : undefined;
        return (
          <div key={f.id} className="card formula-item">
            <button type="button" className="formula-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.id)}>
              <span><strong>{f.name}</strong><span className="small muted"> · {subjectName(f.subject)} · {f.topic}</span></span><code className="fx big">{f.expr}</code>
            </button>
            {isOpen && (
              <div className="stack-sm">
                <p>{f.plain}</p>
                <ul className="vars"><li><code className="fx">{f.out.sym}</code> = {f.out.name}{f.out.unit && ` — ${lzUnit(f.out.unit)}`}</li>{f.vars.map((v) => <li key={v.sym}><code className="fx">{v.sym}</code> = {v.name}{v.unit && ` — ${lzUnit(v.unit)}`}</li>)}</ul>
                {f.altUnits && <p className="small"><strong>{tr('knowledge.formulas.otherUnits')}</strong> {f.altUnits}</p>}
                <p className="small"><strong>{tr('knowledge.formulas.valid')}</strong> {f.valid}</p>
                <div className="grid-3">
                  <div className="mini"><strong>{tr('knowledge.formulas.worked')}</strong><p>{f.example}</p></div>
                  <div className="mini"><strong>{tr('knowledge.formulas.everyday')}</strong><p>{f.real}</p></div>
                  <div className="mini"><strong>{tr('knowledge.formulas.inAviation')}</strong><p>{f.aviation}</p></div>
                </div>
                <p className="small"><strong>{tr('knowledge.formulas.mistakes')}</strong> {f.mistakes.join(' ')}</p>
                <FormulaLab formula={source} />
                <div className="row gap wrap">
                  <Btn small kind={fav ? 'accent' : 'soft'} icon="heart" onClick={() => actions.toggle('favFormulas', f.id)}>{fav ? tr('knowledge.formulas.inFav') : tr('knowledge.formulas.addFav')}</Btn>
                  {lesson && <Btn small kind="soft" icon="book" href={`lesson/${lesson.id}`}>{tr('knowledge.formulas.lesson', { title: lesson.title })}</Btn>}
                  {f.related.map((r) => { const rf = formulaById(r); return rf ? <button key={r} type="button" className="pill" onClick={() => { setQ(''); setSubject('All'); setLevel(0); setFavOnly(false); setOpen(r); }}>{tr('knowledge.formulas.related', { name: lzFormula(rf).name })}</button> : null; })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Aircraft */
function Aircraft() {
  const p = useProgress();
  const livery = LIVERIES.find((l) => l.id === p.livery)?.color ?? LIVERIES[0].color;
  return (
    <div className="stack">
      <p className="muted">{tr('knowledge.aircraft.intro')}</p>
      {ENCYCLOPEDIA.map(lzEncyclopedia).map((e) => (
        <div key={e.id} className="card enc">
          <div className="enc-art"><AircraftArt ac={GAME_AIRCRAFT.find((a) => a.id === e.art) ?? GAME_AIRCRAFT[0]} color={livery} width={190} /><span className="small muted">{tr('knowledge.aircraft.generic')}</span></div>
          <div className="stack-sm grow">
            <div><h3>{e.name}</h3><Chip tone="navy">{e.category}</Chip></div>
            <p>{e.summary}</p>
            <div className="grid-3">
              <div className="mini"><strong>{tr('knowledge.aircraft.specs')}</strong><table className="spec"><tbody>{e.specs.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table></div>
              <div className="mini"><strong>{tr('knowledge.aircraft.components')}</strong><ul>{e.components.map((c) => <li key={c}>{c}</li>)}</ul></div>
              <div className="mini"><strong>{tr('knowledge.aircraft.systems')}</strong><ul>{e.systems.map((c) => <li key={c}>{c}</li>)}</ul></div>
            </div>
            <p className="row gap wrap"><strong className="small">{tr('knowledge.aircraft.lessons')}</strong>{e.lessons.map((id) => { const l = findLesson(id)?.lesson; return l ? <a key={id} className="pill" href={`#/lesson/${id}`}>{l.title}</a> : null; })}</p>
            <p className="small muted">{e.note}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- Cockpit */
// Ids only: names and explanations are looked up in the current language when the panel renders.
const INSTRUMENT_IDS = ['asi', 'ai', 'alt', 'tc', 'hi', 'vsi'] as const;
type InstId = (typeof INSTRUMENT_IDS)[number];
const instrument = (id: InstId) => ({
  id, name: tr(`knowledge.cockpit.inst.${id}.name`), short: tr(`knowledge.cockpit.inst.${id}.short`),
  text: tr(`knowledge.cockpit.inst.${id}.text`), needs: tr(`knowledge.cockpit.inst.${id}.needs`),
});
function Cockpit() {
  const [sel, setSel] = useState<InstId>('asi');
  const ins = instrument(sel);
  return (
    <div className="card">
      <div className="card-head"><h3>{tr('knowledge.cockpit.title')}</h3><Chip>{tr('knowledge.cockpit.chip')}</Chip></div>
      <div className="lab-grid">
        <svg viewBox="0 0 330 230" className="lab-svg" role="group" aria-label={tr('knowledge.cockpit.panel')}>
          <rect width="330" height="230" rx="14" fill="#1b2b3f" />
          {INSTRUMENT_IDS.map(instrument).map((x, i) => {
            const cx = 60 + (i % 3) * 105; const cy = 62 + Math.floor(i / 3) * 106;
            return (
              <g key={x.id} className="inst" tabIndex={0} role="button" aria-label={x.name} aria-pressed={sel === x.id} onClick={() => setSel(x.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(x.id); } }}>
                <circle cx={cx} cy={cy} r="44" fill="#0b1626" stroke={sel === x.id ? '#f58220' : '#56708f'} strokeWidth={sel === x.id ? 5 : 3} />
                {x.id === 'ai' ? <><path d={`M${cx - 38} ${cy} A38 38 0 0 1 ${cx + 38} ${cy} Z`} fill="#3a8dde" /><path d={`M${cx - 38} ${cy} A38 38 0 0 0 ${cx + 38} ${cy} Z`} fill="#8a5a2b" /><line x1={cx - 20} y1={cy} x2={cx + 20} y2={cy} stroke="#ffcf4d" strokeWidth="4" /></> : <line x1={cx} y1={cy} x2={cx + [26, 0, -18, 20, 0, 28][i]} y2={cy + [-20, 0, -26, 16, -30, -6][i]} stroke="#fff" strokeWidth="3" strokeLinecap="round" />}
                <circle cx={cx} cy={cy} r="3.500" fill="#fff" />
                <text x={cx} y={cy + 30} textAnchor="middle" fontSize="11" fontWeight="700" fill="#9fc3ea">{x.short}</text>
              </g>
            );
          })}
        </svg>
        <div className="lab-controls">
          <h4>{ins.name}</h4>
          <p>{ins.text}</p>
          <p className="small"><strong>{tr('knowledge.cockpit.dependsOn')}</strong> {ins.needs}</p>
          <p className="small muted">{tr('knowledge.cockpit.hint')}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Revision */
function Revision() {
  const p = useProgress();
  const [session, setSession] = useState<Question[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const mistakes = useMemo(() => p.mistakes.map((m) => questionById(m.qid)).filter((q): q is Question => !!q), [p.mistakes]);
  const savedQ = p.savedQuestions.map((id) => questionById(id)).filter((q): q is Question => !!q);
  const weak = weakTopics(p);
  const rev = revisionLessons(p);
  const due = dueCards(p).length;
  if (session) return <div className="card"><QuizRunner questions={session} finishLabel={tr('knowledge.revision.finish')} onFinish={(_, c) => { setDone(tr('knowledge.revision.done', { c, n: session.length })); setSession(null); }} /></div>;
  const lastExam = p.exams[0];
  return (
    <div className="stack">
      {done && <div className="feedback ok" role="status">{done}</div>}
      <div className="grid-2">
        <div className="card"><div className="card-head"><h3>{tr('knowledge.revision.mistakes')}</h3><Chip tone={mistakes.length ? 'warn' : 'ok'}>{tr('knowledge.revision.inQueue', { n: mistakes.length })}</Chip></div>
          <p className="muted">{tr('knowledge.revision.mistakesText')}</p>
          {mistakes.length ? <Btn kind="accent" icon="refresh" onClick={() => { setDone(null); setSession(mistakes.slice(0, 10)); }}>{tr('knowledge.revision.retry', { n: Math.min(10, mistakes.length) })}</Btn> : <Empty>{tr('knowledge.revision.noMistakes')}</Empty>}</div>
        <div className="card"><div className="card-head"><h3>{tr('knowledge.revision.cardsDue')}</h3><Chip tone={due ? 'accent' : 'ok'}>{due}</Chip></div>
          <p className="muted">{tr('knowledge.revision.cardsText')}</p>
          <Btn kind="soft" icon="cards" href="knowledge/flashcards">{tr('knowledge.revision.openCards')}</Btn></div>
      </div>
      <div className="grid-2">
        <div className="card"><h3>{tr('knowledge.revision.weak')}</h3>
          {weak.length ? <ul className="weak">{weak.map((t) => <li key={t.topic}><span>{topicName(t.topic)}</span><Bar value={t.pct} color="#f58220" label={tr('knowledge.revision.accuracy', { topic: topicName(t.topic) })} /><span className="small muted">{tr('knowledge.revision.pctOf', { pct: fmtPct(t.pct), n: t.total })}</span></li>)}</ul> : <Empty>{tr('knowledge.revision.noWeak')}</Empty>}</div>
        <div className="card"><h3>{tr('knowledge.revision.recommended')}</h3>
          {rev.length ? <ul className="plan">{rev.map((id) => { const l = findLesson(id)?.lesson; return l ? <li key={id}><a href={`#/lesson/${id}`}><span className="plan-min">{tr('common.minShort', { n: l.minutes })}</span><span>{p.lessons[id]?.passed ? l.title : tr('knowledge.revision.prerequisite', { title: l.title })}</span><Icon name="arrow" size={16} /></a></li> : null; })}</ul> : <Empty>{tr('knowledge.revision.noRec')}</Empty>}</div>
      </div>
      <div className="grid-2">
        <div className="card"><div className="card-head"><h3>{tr('knowledge.revision.saved')}</h3><span className="small muted">{savedQ.length}</span></div>
          {savedQ.length ? <><ul className="schedule">{savedQ.slice(0, 6).map((q) => <li key={q.id}><span>{q.prompt}</span></li>)}</ul><Btn small kind="soft" onClick={() => { setDone(null); setSession(savedQ); }}>{tr('knowledge.revision.practiseSaved')}</Btn></> : <Empty>{tr('knowledge.revision.noSaved')}</Empty>}</div>
        <div className="card"><h3>{tr('knowledge.revision.recent')}</h3>
          {p.recent.length + p.savedLessons.length ? <ul className="plan">{[...new Set([...p.savedLessons, ...p.recent])].slice(0, 7).map((id) => { const l = findLesson(id)?.lesson; return l ? <li key={id}><a href={`#/lesson/${id}`}><span className="plan-min">{p.savedLessons.includes(id) ? tr('knowledge.revision.tagSaved') : tr('knowledge.revision.tagRecent')}</span><span>{l.title}</span><Icon name="arrow" size={16} /></a></li> : null; })}</ul> : <Empty>{tr('knowledge.revision.noRecent')}</Empty>}</div>
      </div>
      <div className="card"><div className="card-head"><h3>{tr('knowledge.revision.practice')}</h3><Btn small kind="accent" href="exams" icon="exam">{tr('knowledge.revision.openExams')}</Btn></div>
        <p className="muted">{lastExam ? tr('knowledge.revision.lastExam', { pool: poolName(lastExam.pool), c: lastExam.correct, n: lastExam.total, date: fmtDate(lastExam.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) }) : tr('knowledge.revision.noExam')}</p></div>
    </div>
  );
}

export function Knowledge({ tab }: { tab?: string }) {
  const current: Tab = TAB_IDS.find((id) => id === tab) ?? 'dictionary';
  const tabs = TAB_IDS.map((id) => [id, tr(`knowledge.tabs.${id}`)] as const);
  return (
    <div className="stack">
      <PageHead title={tr('knowledge.title')} sub={tr('knowledge.sub')} right={<Btn kind="soft" href="exams" icon="exam">{tr('knowledge.examCenter')}</Btn>} />
      <Tabs tabs={tabs} value={current} onChange={(t) => { window.location.hash = `#/knowledge/${t}`; }} />
      {current === 'dictionary' && <Dictionary />}
      {current === 'flashcards' && <Flashcards />}
      {current === 'formulas' && <Formulas />}
      {current === 'aircraft' && <Aircraft />}
      {current === 'cockpit' && <Cockpit />}
      {current === 'revision' && <Revision />}
    </div>
  );
}
