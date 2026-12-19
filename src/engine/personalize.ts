// Adaptive recommendations. These only suggest what to study next; they never hide curriculum.
import type { Progress } from '../types';
import { findLesson, isUnlocked, liveLessons, questionById, recommendedLesson } from '../content';
import { isDue } from './srs';
import { t } from '../i18n/core';

export interface TopicStat { topic: string; correct: number; total: number; pct: number }

export function topicStats(p: Progress): TopicStat[] {
  return Object.entries(p.topics).map(([topic, s]) => ({ topic, ...s, pct: s.total ? s.correct / s.total : 0 })).sort((a, b) => a.pct - b.pct);
}
export const weakTopics = (p: Progress) => topicStats(p).filter((t) => t.total >= 3 && t.pct < 0.7);
export const strongTopics = (p: Progress) => topicStats(p).filter((t) => t.total >= 5 && t.pct >= 0.9);
export const dueCards = (p: Progress) => Object.entries(p.cards).filter(([, c]) => isDue(c)).map(([id]) => id);

/** Lessons whose questions the learner keeps missing, with their prerequisites first. */
export function revisionLessons(p: Progress): string[] {
  const counts = new Map<string, number>();
  for (const m of p.mistakes) { const id = questionById(m.qid)?.lessonId; if (id) counts.set(id, (counts.get(id) ?? 0) + 1); }
  const out: string[] = [];
  for (const [id, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    if (n < 2) continue;
    for (const pre of findLesson(id)?.lesson.prereqs ?? []) if (!p.lessons[pre]?.passed && !out.includes(pre)) out.push(pre);
    if (!out.includes(id)) out.push(id);
  }
  return out.slice(0, 4);
}

export interface PlanItem { minutes: number; text: string; link: string }

/** A realistic study session sized to the learner's daily time budget. */
export function studyPlan(p: Progress): PlanItem[] {
  const budget = p.settings.dailyMinutes;
  const items: PlanItem[] = [];
  let used = 0;
  const add = (minutes: number, text: string, link: string) => { if (used + minutes <= budget + 2 || items.length === 0) { items.push({ minutes, text, link }); used += minutes; } };
  const due = dueCards(p).length;
  if (due) add(Math.min(5, Math.ceil(due / 4)), t('home.plan.cards', { n: due }), 'knowledge/flashcards');
  if (p.mistakes.length) add(5, t('home.plan.mistakes', { n: Math.min(p.mistakes.length, 5) }), 'knowledge/revision');
  const rev = revisionLessons(p)[0];
  if (rev) { const l = findLesson(rev)?.lesson; if (l) add(l.minutes, t('home.plan.revise', { title: l.title }), `lesson/${l.id}`); }
  const next = recommendedLesson(p);
  if (next) add(next.minutes, t('home.plan.newLesson', { title: next.title }), `lesson/${next.id}`);
  const strong = strongTopics(p).length >= 3;
  if (strong) add(8, t('home.plan.challenge'), 'exams');
  if (used + 5 <= budget) add(5, t('home.plan.english'), 'english');
  return items;
}

export function weeklyPlan(p: Progress): string {
  const remaining = liveLessons().filter((l) => !p.lessons[l.id]?.passed).length;
  const perWeek = Math.max(1, Math.floor((p.settings.dailyMinutes * 5) / 25));
  if (!remaining) return t('home.plan.allDone');
  const weeks = t('home.plan.weeks', { n: Math.ceil(remaining / perWeek) });
  return `${t('home.plan.pace', { n: perWeek, min: p.settings.dailyMinutes })} ${t('home.plan.remain', { n: remaining, weeks })}`;
}

export const unlockedCount = (p: Progress) => liveLessons().filter((l) => isUnlocked(l.id, p)).length;
