import { useMemo, useState } from 'react';
import { useProgress } from '../store/progress';
import { getTracks, isLive, isUnlocked } from '../content';
import { searchLessons, type LessonEntryRef } from '../engine/lessonSearch';
import { Chip, Icon } from './ui';
import { t, useLocale } from '../i18n/core';

/** Search box that jumps straight to any lesson: type a word from the title or topic and open it. */
export function LessonFinder() {
  const p = useProgress();
  const [q, setQ] = useState('');
  const locale = useLocale();
  const entries = useMemo<LessonEntryRef[]>(() => getTracks().flatMap((track) => track.modules.flatMap((module) => module.lessons.filter(isLive).map((lesson) => ({ lesson, track, module })))), [locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = useMemo(() => searchLessons(entries, q), [entries, q]);
  const typed = q.trim().length > 0;
  return (
    <section className="card lesson-finder" aria-label={t('academy.finder.label')}>
      <label className="search"><Icon name="search" size={18} /><span className="sr-only">{t('academy.finder.label')}</span>
        <input type="search" value={q} placeholder={t('academy.finder.placeholder')} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></label>
      {typed && (
        <div role="status" aria-live="polite">
          {hits.length === 0 ? <p className="small muted">{t('academy.finder.none', { q: q.trim() })}</p> : (
            <ul className="finder-list">
              {hits.map(({ lesson, track, module }) => {
                const done = !!p.lessons[lesson.id]?.passed;
                const open = done || isUnlocked(lesson.id, p);
                return (
                  <li key={lesson.id}><a href={`#/lesson/${lesson.id}`}>
                    <span className="grow"><strong>{lesson.title}</strong><span className="small muted"> {t('academy.finder.meta', { track: track.title, module: module.title, n: lesson.minutes })}</span></span>
                    {done ? <Chip tone="ok">{t('academy.finder.passed')}</Chip> : /* i18n-ignore: ternary between elements, not text */ open ? <Chip tone="accent">{t('academy.finder.open')}</Chip> : <Chip><Icon name="lock" size={12} /> {t('academy.finder.locked')}</Chip>}
                  </a></li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
