import { useEffect, useState } from 'react';
import { Btn, Chip } from '../components/ui';
import { fmtDate, t } from '../i18n/core';
import { cloudConfigured, deleteCloudData, sendPasswordReset, setNewPassword, signIn, signOut, signUp, syncNow, useCloud } from './supabase';

/* ------------------------------------------------------------- Account */
export function AccountPanel() {
  const cloud = useCloud();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string | null>, ok: string) => { setBusy(true); setMsg(''); const err = await fn(); setBusy(false); setMsg(err ?? ok); }; // i18n-ignore: TypeScript generic, not text

  if (!cloudConfigured) {
    return (
      <section className="card">
        <div className="card-head"><h2>{t('cloud.title')}</h2><Chip tone="warn">{t('cloud.notConfigured')}</Chip></div>
        <p>{t('cloud.offText')}</p>
        <p className="small muted">{t('cloud.offHelp')}</p>
      </section>
    );
  }
  if (cloud.recovery) {
    return (
      <section className="card">
        <h2>{t('cloud.newPasswordTitle')}</h2>
        <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); void run(() => setNewPassword(password), t('cloud.passwordChanged')); }}>
          <label className="field inline"><span>{t('cloud.newPassword')}</span><input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button type="submit" className="btn btn-accent" disabled={busy || password.length < 8}>{t('cloud.savePassword')}</button>
        </form>
        {msg && <p className="feedback ok" role="status">{msg}</p>}
      </section>
    );
  }
  if (cloud.email) {
    // The address is shown in bold inside the translated sentence.
    const signedIn = t('cloud.signedInAs', { email: '\u0000' }).split('\u0000');
    return (
      <section className="card">
        <div className="card-head"><h2>{t('cloud.title')}</h2><Chip tone={cloud.status === 'error' ? 'warn' : 'ok'}>{cloud.status === 'syncing' ? t('cloud.syncing') : cloud.status === 'error' ? t('cloud.syncProblem') : t('cloud.synced')}</Chip></div>
        <p>{signedIn[0]}<strong>{cloud.email}</strong>{signedIn[1]}</p>
        {cloud.lastSync && <p className="small muted">{t('cloud.lastSync', { time: fmtDate(cloud.lastSync, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })}</p>}
        {cloud.message && <p className="bad-text" role="alert">{cloud.message}</p>}
        {msg && <p className="feedback ok" role="status">{msg}</p>}
        <div className="row gap wrap">
          <Btn kind="soft" disabled={busy} onClick={() => void syncNow()}>{t('cloud.syncNow')}</Btn>
          <Btn kind="ghost" disabled={busy} onClick={() => void signOut()}>{t('cloud.signOut')}</Btn>
          <Btn kind="danger" disabled={busy} onClick={() => { if (window.confirm(t('cloud.confirmDelete'))) void run(deleteCloudData, t('cloud.deleted')); }}>{t('cloud.deleteData')}</Btn>
        </div>
      </section>
    );
  }
  return (
    <section className="card">
      <div className="card-head"><h2>{t('cloud.title')}</h2><Chip>{t('cloud.signedOut')}</Chip></div>
      <p>{t('cloud.intro')}</p>
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); void run(() => signIn(email, password), t('cloud.signedIn')); }}>
        <label className="field"><span>{t('cloud.email')}</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span>{t('cloud.password')}</span><input type="password" autoComplete="current-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <div className="row gap wrap field wide">
          <button type="submit" className="btn btn-accent" disabled={busy}>{t('cloud.signIn')}</button>
          <Btn kind="soft" disabled={busy || !email || password.length < 8} onClick={() => void run(() => signUp(email, password), t('cloud.created'))}>{t('cloud.create')}</Btn>
          <Btn kind="ghost" disabled={busy || !email} onClick={() => void run(() => sendPasswordReset(email), t('cloud.resetSent'))}>{t('cloud.forgot')}</Btn>
        </div>
      </form>
      {msg && <p className="feedback ok" role="status">{msg}</p>}
      <p className="small muted">{t('cloud.passwordNote')}</p>
    </section>
  );
}

/* ------------------------------------------------------------- Install */
interface InstallEvent extends Event { prompt: () => Promise<void> }
let deferred: InstallEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; installListeners.forEach((l) => l()); });
  window.addEventListener('appinstalled', () => { deferred = null; installListeners.forEach((l) => l()); });
}

export function InstallPanel() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); installListeners.add(l); return () => { installListeners.delete(l); }; }, []);
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
  return (
    <section className="card">
      <div className="card-head"><h2>{t('cloud.install.title')}</h2>{standalone ? <Chip tone="ok">{t('cloud.install.installed')}</Chip> : <Chip>{t('cloud.install.webApp')}</Chip>}</div>
      <p>{t('cloud.install.text')}</p>
      {deferred && <div><Btn kind="accent" onClick={() => { void deferred?.prompt(); }}>{t('cloud.install.button')}</Btn></div>}
      <div className="grid-3">
        <div className="mini"><strong>{t('cloud.install.ios')}</strong><ul><li>{t('cloud.install.ios1')}</li><li>{t('cloud.install.ios2')}</li><li>{t('cloud.install.ios3')}</li></ul></div>
        <div className="mini"><strong>{t('cloud.install.android')}</strong><ul><li>{t('cloud.install.android1')}</li><li>{t('cloud.install.android2')}</li><li>{t('cloud.install.android3')}</li></ul></div>
        <div className="mini"><strong>{t('cloud.install.desktop')}</strong><ul><li>{t('cloud.install.desktop1')}</li><li>{t('cloud.install.desktop2')}</li></ul></div>
      </div>
      <p className="small muted">{t('cloud.install.note')}</p>
    </section>
  );
}
