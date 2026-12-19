// Aviation tutor. Two modes:
//  1. Curriculum tutor (always available, offline): answers only from verified lesson, formula and glossary data.
//  2. AI tutor (optional): if VITE_TUTOR_ENDPOINT is configured, free-text questions are sent to the
//     server-side proxy in server/tutor-proxy.mjs together with the lesson context. No API key lives in the browser.
import type { Lesson, Progress, Question } from '../types';
import { APP } from '../config';
import { FORMULAS, findLesson, getTerms, liveLessons } from '../content';
import { correctAnswerText } from './assessment';
import { studyPlan, weakTopics } from './personalize';
import { fmtPct, getLocale, t } from '../i18n/core';
import { lzFormula, lzQuestion } from '../i18n/content';
import { topicName } from '../i18n/names';
import { expandQuery, fold, stem } from '../i18n/search';

export interface TutorCtx { lesson?: Lesson; question?: Question; lastWrong?: { q: Question; given: string } }
export type TutorAction = 'simple' | 'example' | 'steps' | 'hint' | 'another' | 'why' | 'plan' | 'prereq';
/** `source` is an id; show it with tutorSourceName(). */
export interface TutorReply { text: string; question?: Question; source: 'Curriculum tutor' | 'AI tutor' }

/** The reply's source label in the current language. */
export const tutorSourceName = (source: TutorReply['source']) => t(source === 'AI tutor' ? 'tutor.source.ai' : 'tutor.source.curriculum');

// The context is published by the page in the language it was rendered in; re-read it so the tutor always answers
// in the current language (ids are the same in every language).
const lessonNow = (l?: Lesson) => (l ? findLesson(l.id)?.lesson ?? l : undefined);
const questionNow = (q?: Question) => (q ? lzQuestion(q) : undefined);

export function tutorAction(action: TutorAction, ctx: TutorCtx, p: Progress, n = 0): TutorReply {
  const src = 'Curriculum tutor' as const;
  const l = lessonNow(ctx.lesson);
  const noLesson = t('tutor.reply.noLesson');
  switch (action) {
    case 'simple': return { source: src, text: l ? t('tutor.reply.simple', { text: l.simple }) : noLesson };
    case 'example': {
      if (!l) return { source: src, text: noLesson };
      const ex = l.examples[n % l.examples.length];
      return { source: src, text: t('tutor.reply.example', { title: ex.title, step: ex.steps[0], button: t('tutor.buttons.steps') }) };
    }
    case 'steps': {
      if (!l) return { source: src, text: noLesson };
      const ex = l.examples[n % l.examples.length];
      return { source: src, text: `${ex.title}\n${ex.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` };
    }
    case 'hint': {
      const q = questionNow(ctx.question);
      if (!q) return { source: src, text: t('tutor.reply.hintNoQuestion') };
      const raw = l?.sections.map((s) => s.formula).filter(Boolean).map((id) => FORMULAS.find((x) => x.id === id)).find(Boolean);
      const f = raw ? lzFormula(raw) : undefined;
      return { source: src, text: q.hint ? t('tutor.reply.hint', { hint: q.hint }) : f ? t('tutor.reply.hintFormula', { name: f.name, expr: f.expr }) : t('tutor.reply.hintGeneric') };
    }
    case 'another': {
      const pool = (l ? [...l.practice] : liveLessons().flatMap((x) => x.practice)).filter((q) => q.id !== ctx.question?.id);
      const q = pool[Math.floor(Math.random() * pool.length)];
      return q ? { source: src, text: t('tutor.reply.another'), question: q } : { source: src, text: t('tutor.reply.noMore') };
    }
    case 'why': {
      const w = ctx.lastWrong;
      if (!w) return { source: src, text: t('tutor.reply.whyNone') };
      const q = lzQuestion(w.q);
      return { source: src, text: t('tutor.reply.why', { given: w.given || t('tutor.reply.noAnswer'), correct: correctAnswerText(q), explain: q.explain }) };
    }
    case 'prereq': {
      if (!l?.prereqs?.length) return { source: src, text: l ? t('tutor.reply.noPrereqs', { button: t('tutor.buttons.simple') }) : noLesson };
      const list = l.prereqs.map((id) => { const f = findLesson(id); return f ? t(p.lessons[id]?.passed ? 'tutor.reply.prereqPassed' : 'tutor.reply.prereqFirst', { title: f.lesson.title }) : null; }).filter(Boolean);
      return { source: src, text: t('tutor.reply.buildsOn', { list: list.join('\n') }) };
    }
    case 'plan': {
      const plan = studyPlan(p);
      const weak = weakTopics(p).slice(0, 3).map((x) => t('tutor.reply.weakItem', { topic: topicName(x.topic), pct: fmtPct(x.pct) }));
      const text = t('tutor.reply.plan', { n: p.settings.dailyMinutes, list: plan.map((i) => t('tutor.reply.planItem', { n: i.minutes, text: i.text })).join('\n') });
      return { source: src, text: weak.length ? `${text}\n\n${t('tutor.reply.weakest', { list: weak.join(', ') })}` : text };
    }
  }
}

/** Question words that say nothing about the topic, in both languages (folded). */
const STOP = new Set([
  'what', 'does', 'the', 'how', 'why', 'mean', 'explain', 'about', 'tell', 'are', 'and', 'for', 'is',
  'что', 'такое', 'как', 'почему', 'зачем', 'объясни', 'объясните', 'расскажи', 'расскажите', 'про', 'это', 'мне', 'для', 'значит', 'означает', 'чем', 'где', 'когда', 'или',
]);

/** Keyword search over verified curriculum data, in the current language. Never invents content. */
export function tutorSearch(text: string, ctx: TutorCtx): TutorReply {
  const words = fold(text).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
  if (!words.length) return { source: 'Curriculum tutor', text: t('tutor.reply.askAbout') };
  // Abbreviations and other-language names of glossary terms the question mentions (QNH, ВПП ↔ runway …) count once.
  const syn = getLocale() === 'en' ? [] : expandQuery(text).filter((x) => !words.includes(x));
  const score = (hay: string) => {
    const h = ` ${fold(hay)}`;
    return words.reduce((n, w) => n + (h.includes(w) ? 1 : 0), 0) + (syn.some((x) => h.includes(` ${x}`)) ? 1 : 0);
  };
  const out: string[] = [];
  const terms = getTerms().map((x) => ({ x, s: score(x.term) * 3 + score(x.def) })).filter((x) => x.s >= 3).sort((a, b) => b.s - a.s).slice(0, 2);
  for (const { x } of terms) out.push(`${x.term}: ${x.def} ${x.tech}`);
  const formulas = FORMULAS.map(lzFormula).map((f) => ({ f, s: score(f.name) * 3 + score(f.topic) })).filter((x) => x.s >= 3).sort((a, b) => b.s - a.s).slice(0, 1);
  for (const { f } of formulas) out.push(t('tutor.reply.formula', { name: f.name, expr: f.expr, plain: f.plain, valid: f.valid }));
  const current = lessonNow(ctx.lesson);
  const lessons = (current ? [current, ...liveLessons()] : liveLessons());
  for (const l of lessons) {
    const sec = l.sections.map((s) => ({ s, n: score(s.h) * 2 + score(s.body.join(' ')) })).sort((a, b) => b.n - a.n)[0];
    if (sec && sec.n >= 2 && out.length < 3) { out.push(t('tutor.reply.fromLesson', { title: l.title, heading: sec.s.h, text: sec.s.body[0].replace(/[*`]/g, '') })); break; }
  }
  if (!out.length) return { source: 'Curriculum tutor', text: t('tutor.reply.notFound') };
  return { source: 'Curriculum tutor', text: out.join('\n\n') };
}

/** Free-text question: AI tutor when configured, otherwise curriculum search. */
export async function tutorAsk(text: string, ctx: TutorCtx): Promise<TutorReply> {
  if (!APP.tutorEndpoint) return tutorSearch(text, ctx);
  try {
    const res = await fetch(APP.tutorEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text.slice(0, 2000),
        language: getLocale(),
        lesson: ctx.lesson ? { title: ctx.lesson.title, objectives: ctx.lesson.objectives, summary: ctx.lesson.simple, sections: ctx.lesson.sections.map((s) => ({ heading: s.h, text: s.body.join(' '), limitation: s.note })) } : null,
        question: ctx.question ? { prompt: ctx.question.prompt } : null,
      }),
    });
    if (!res.ok) throw new Error(`Tutor service returned ${res.status}`);
    const data = (await res.json()) as { reply?: string };
    if (!data.reply) throw new Error('Empty reply');
    return { source: 'AI tutor', text: data.reply };
  } catch {
    const local = tutorSearch(text, ctx);
    return { ...local, text: `${t('tutor.reply.aiFailed')}\n\n${local.text}` };
  }
}
