import { useEffect, useRef, useState } from 'react';
import { APP } from '../config';
import { getLocale, loadPack, savedLocale, setLocale, t, useLocale, type Locale } from '../i18n/core';
import { Icon } from './ui';

// The first-launch language screen shows both languages at once, so its few words are written here in both
// (they are needed before the Russian pack has loaded). Everything after it uses the dictionaries.
const TEXT: Record<Locale, { sub: string; cont: string; later: string; name: string; hint: string; failed: string }> = {
  en: { sub: 'Lessons, exams, flights and the whole interface will use it.', cont: 'Continue', later: 'You can change the language at any time in Profile → Settings → Language. Your progress is shared between languages.', name: 'English', hint: 'Lessons and interface in English', failed: 'The Russian language pack could not be loaded. Check your connection and try again.' },
  ru: { sub: 'На нём будут уроки, экзамены, полёты и весь интерфейс.', cont: 'Продолжить', later: 'Язык можно сменить в любой момент: Профиль → Настройки → Язык. Прогресс общий для обоих языков.', name: 'Русский', hint: 'Уроки и интерфейс на русском языке', failed: 'Не удалось загрузить русский языковой пакет. Проверьте подключение и попробуйте снова.' },
};

/** True when this device has not chosen a language yet: a first launch, or an update from a version without languages. */
export const needsLanguageChoice = () => savedLocale() === null;

function guess(): Locale {
  try { return (navigator.languages ?? [navigator.language]).some((l) => /^(ru|be|uk|kk|ky|uz|tg|hy|az|ka)\b/i.test(l)) ? 'ru' : 'en'; } catch { return 'en'; }
}

/**
 * First-launch language selection, shown after the splash and before profile setup. Existing learners see it once
 * after the update; their progress is untouched (the language is stored separately from progress).
 */
export function LanguagePicker({ onDone, reducedMotion }: { onDone: () => void; reducedMotion: boolean }) {
  const [choice, setChoice] = useState<Locale>(() => (savedLocale() ?? guess()));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cards = useRef<HTMLDivElement>(null);
  const tx = TEXT[choice];

  // Start loading the Russian pack early so Continue is instant, and put keyboard focus on the selected card.
  useEffect(() => {
    void loadPack('ru').catch(() => {});
    cards.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, []);

  const confirm = async () => {
    setBusy(true); setFailed(false);
    try { await setLocale(choice); onDone(); } catch { setFailed(true); setBusy(false); }
  };

  // Arrow keys move between the two cards, as in any radio group.
  const onKey = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next: Locale = choice === 'en' ? 'ru' : 'en';
    setChoice(next);
    cards.current?.querySelector<HTMLButtonElement>(`[data-lang="${next}"]`)?.focus();
  };

  return (
    <div className={`lang-screen${reducedMotion ? ' still' : ''}`} role="dialog" aria-modal="true" aria-labelledby="lang-title">
      <div className="lang-sky" aria-hidden="true"><i className="splash-cloud c1" /><i className="splash-cloud c2" /></div>
      <div className="lang-panel" lang={choice}>
        <div className="brand big lang-brand"><span className="brand-mark"><Icon name="fly" size={26} /></span><div><strong>{APP.name}</strong><span lang="en">Learn. Fly. Advance.</span></div></div>{/* i18n-ignore: brand tagline on the bilingual language screen, shown before any language is chosen */}
        <h1 id="lang-title"><span lang="en">Choose your language</span><span lang="ru">Выберите язык обучения</span></h1>{/* i18n-ignore: deliberately bilingual heading (English and Russian side by side) */}
        <p className="muted">{tx.sub}</p>
        <div className="lang-cards" role="radiogroup" aria-labelledby="lang-title" ref={cards} onKeyDown={onKey}>
          {(['en', 'ru'] as Locale[]).map((l) => {
            const on = choice === l;
            return (
              <button key={l} data-lang={l} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} lang={l} className={`lang-card${on ? ' on' : ''}`} onClick={() => setChoice(l)}>
                <span className="lang-code" aria-hidden="true">{l.toUpperCase()}</span>
                <span className="lang-text"><strong>{TEXT[l].name}</strong><span>{TEXT[l].hint}</span></span>
                <span className="lang-check" aria-hidden="true">{on && <Icon name="check" size={18} />}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-accent lang-go" disabled={busy} onClick={confirm}>{busy ? '…' : tx.cont}</button>
        {failed && <p className="small lang-error" role="alert">{tx.failed}</p>}
        <p className="small muted">{tx.later}</p>
      </div>
    </div>
  );
}

/** Settings → Language: switches the whole app instantly; progress is shared between languages. */
export function LanguageSetting() {
  const locale = useLocale();
  const [busy, setBusy] = useState<Locale | null>(null);
  const [failed, setFailed] = useState(false);
  const pick = async (l: Locale) => {
    if (l === getLocale()) return;
    setBusy(l); setFailed(false);
    try { await setLocale(l); } catch { setFailed(true); }
    setBusy(null);
  };
  return (
    <div className="lang-setting">
      <div className="lang-cards compact" role="radiogroup" aria-label={t('app.language.label')}>
        {(['en', 'ru'] as Locale[]).map((l) => (
          <button key={l} type="button" role="radio" aria-checked={locale === l} lang={l} className={`lang-card${locale === l ? ' on' : ''}`} disabled={busy !== null} onClick={() => pick(l)}>
            <span className="lang-code" aria-hidden="true">{l.toUpperCase()}</span>
            <span className="lang-text"><strong>{l === 'en' ? t('app.language.english') : t('app.language.russian')}</strong></span>
            <span className="lang-check" aria-hidden="true">{locale === l && <Icon name="check" size={18} />}</span>
          </button>
        ))}
      </div>
      {busy && <p className="small muted" role="status">{t('app.language.switching')}</p>}
      {failed && <p className="small lang-error" role="alert">{t('app.language.failed')}</p>}
      <p className="small muted">{t('app.language.note')}</p>
    </div>
  );
}
