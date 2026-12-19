import { Component, useEffect, useState, type ReactNode } from 'react';
import { APP } from './config';
import { actions, displayName, takeLoadNotice, toast, useProgress } from './store/progress';
import { audio } from './engine/audio';
import { rankFor } from './engine/gamification';
import { useCms } from './content';
import { Btn, Icon, Toasts } from './components/ui';
import { Tutor } from './components/Tutor';
import { Splash } from './components/Splash';
import { Home } from './pages/Home';
import { Academy, TrackPage } from './pages/Academy';
import { LessonPage } from './pages/Lesson';
import { Fly } from './pages/Fly';
import { English } from './pages/English';
import { Knowledge } from './pages/Knowledge';
import { Exams } from './pages/Exams';
import { Profile } from './pages/Profile';
import { Admin } from './pages/Admin';
import { LanguagePicker, needsLanguageChoice } from './components/LanguagePicker';
import { t, useLocale } from './i18n/core';
import { rankName } from './i18n/names';

const parse = () => (window.location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

export function useRoute(): string[] {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const NAV = [['', 'home', 'home'], ['academy', 'academy', 'academy'], ['fly', 'fly', 'fly'], ['english', 'english', 'english'], ['knowledge', 'knowledge', 'knowledge'], ['profile', 'profile', 'profile']] as const;
const SECTION: Record<string, string> = { track: 'academy', lesson: 'academy', exams: 'knowledge', admin: 'profile' };

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card error-card" role="alert">
        <h2>{t('app.error.title')}</h2>
        <p>{t('app.error.text')}</p>
        <p className="small muted">{this.state.error.message}</p>
        <Btn href="">{t('common.backToDashboard')}</Btn>
      </div>
    );
  }
}

function Welcome({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  return (
    <div className="modal-back">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div className="brand big"><span className="brand-mark"><Icon name="fly" size={26} /></span><div><strong id="welcome-title">{APP.name}</strong><span>{t('common.tagline')}</span></div></div>
        <p>{t('app.welcome.text')}</p>
        <label className="field"><span>{t('app.welcome.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('app.welcome.placeholder')} maxLength={30} autoFocus /></label>
        <div className="row gap wrap">
          <Btn kind="accent" onClick={() => { actions.createProfile(name || t('app.welcome.defaultName')); onDone(); }}>{t('app.welcome.create')}</Btn>
          <Btn kind="ghost" onClick={onDone}>{t('app.welcome.guest')}</Btn>
        </div>
        <p className="small muted">{t('app.welcome.note')} {t('common.disclaimer')}</p>
      </div>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const p = useProgress();
  useCms();
  const [welcomed, setWelcomed] = useState(() => { try { return localStorage.getItem('skyward.welcomed') === '1'; } catch { return true; } });
  const s = p.settings;
  const [splash, setSplash] = useState(true);
  // The language screen comes after the splash and before profile setup, once per device (also for learners who
  // already have progress from a version without languages: their progress is not touched).
  const [chooseLanguage, setChooseLanguage] = useState(needsLanguageChoice);
  const locale = useLocale();
  const reduced = s.reducedMotion || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Shown only once the splash has gone, otherwise the toast would expire behind it.
  useEffect(() => { if (splash) return; const n = takeLoadNotice(); if (n) toast('info', t('app.recovered'), n); }, [splash]);
  useEffect(() => { audio.configure({ sfx: s.sfx, engine: s.engine, volume: s.volume }); }, [s.sfx, s.engine, s.volume]);
  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * s.textScale}px`;
    document.documentElement.dataset.motion = s.reducedMotion ? 'reduced' : 'full';
    document.title = APP.name;
  }, [s.textScale, s.reducedMotion]);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  const [head, a, b] = route;
  const active = head === undefined ? '' : SECTION[head] ?? head;
  const immersive = head === 'fly' && !!a;
  const rank = rankFor(p.xp);

  let page: ReactNode;
  switch (head) {
    case undefined: page = <Home />; break;
    case 'academy': page = <Academy />; break;
    case 'track': page = <TrackPage id={a ?? ''} />; break;
    case 'lesson': page = <LessonPage key={a} id={a ?? ''} view={b} />; break;
    case 'fly': page = <Fly missionId={a} from={b} />; break;
    case 'english': page = <English exerciseId={a} />; break;
    case 'knowledge': page = <Knowledge tab={a} />; break;
    case 'exams': page = <Exams />; break;
    case 'profile': page = <Profile />; break;
    case 'admin': page = <Admin />; break;
    default: page = <div className="card"><h2>{t('app.notFound.title')}</h2><p>{t('app.notFound.text', { app: APP.name })}</p><Btn href="">{t('common.backToDashboard')}</Btn></div>;
  }

  return (
    // Keyed by language: switching remounts every screen, so all text changes at once. Progress lives in the store and the
    // route in the address, so nothing is lost.
    <div key={locale} className={`shell${immersive ? ' immersive' : ''}`}>
      <a className="skip" href="#main">{t('app.skip')}</a>
      <nav className="side" aria-label={t('app.nav.primary')}>
        <a className="brand" href="#/"><span className="brand-mark"><Icon name="fly" size={22} /></span><div><strong>{APP.name}</strong><span>{t('common.tagline')}</span></div></a>
        <div className="side-links">
          {NAV.map(([href, name, icon]) => <a key={name} href={`#/${href}`} className={active === href ? 'side-link on' : 'side-link'} aria-current={active === href ? 'page' : undefined}><Icon name={icon} />{t(`app.nav.${name}`)}</a>)}
          <div className="side-sep" />
          <a href="#/exams" className={head === 'exams' ? 'side-link on' : 'side-link'} aria-current={head === 'exams' ? 'page' : undefined}><Icon name="exam" />{t('app.nav.exams')}</a>
          <a href="#/admin" className={head === 'admin' ? 'side-link on' : 'side-link'} aria-current={head === 'admin' ? 'page' : undefined}><Icon name="admin" />{t('app.nav.admin')}</a>
        </div>
        <a className="side-user" href="#/profile">
          <span className="avatar">{displayName(p.name).slice(0, 1).toUpperCase()}</span>
          <div><strong>{displayName(p.name)}{p.guest ? ` ${t('app.guest')}` : ''}</strong><span>{t('app.userLine', { rank: rankName(rank.name), xp: p.xp })}</span></div>
        </a>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        <div key={immersive ? `fly/${a}` : `${head ?? ''}/${head === 'fly' || head === 'lesson' || head === 'track' ? a ?? '' : ''}`} className={`page-enter${immersive ? ' zoom' : ''}`}><Boundary resetKey={route.join('/')}>{page}</Boundary></div>
        {!immersive && <footer className="foot">{t('common.disclaimer')}</footer>}
      </main>
      <nav className="bottom" aria-label={t('app.nav.primary')}>
        {NAV.map(([href, name, icon]) => <a key={name} href={`#/${href}`} className={active === href ? 'bottom-link on' : 'bottom-link'} aria-current={active === href ? 'page' : undefined}><Icon name={icon} size={22} /><span>{t(`app.nav.${name}`)}</span></a>)}
      </nav>
      {!immersive && <Tutor />}
      <Toasts />
      {splash && <Splash reducedMotion={reduced} onDone={() => setSplash(false)} />}
      {!splash && chooseLanguage && <LanguagePicker reducedMotion={reduced} onDone={() => setChooseLanguage(false)} />}
      {!splash && !chooseLanguage && !welcomed && <Welcome onDone={() => { try { localStorage.setItem('skyward.welcomed', '1'); } catch { /* ignore */ } setWelcomed(true); }} />}
    </div>
  );
}
