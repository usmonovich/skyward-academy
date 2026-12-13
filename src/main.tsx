import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initCloud } from './cloud/supabase';
import { initLocale, loadPack, t } from './i18n/core';
import './styles.css';

// The saved language is applied before the first render (the Russian pack is a separate chunk), so the app never
// shows one language and then switches.
void initLocale().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

initCloud();

// Offline support (production builds only): register the service worker, then hand it every file this page
// has already loaded so the whole app is available offline after the first visit.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(window.location.origin));
      reg.active?.postMessage({ type: 'CACHE_URLS', urls: [window.location.href.split('#')[0], ...urls] });
      // Look for a new deployment whenever the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
      // Both languages work offline: once the app is idle, the other language pack is fetched (and so cached by the
      // service worker) even if this device has not switched to it yet.
      const idle = (fn: () => void) => { if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn); else setTimeout(fn, 4000); };
      idle(() => { void loadPack('ru').then(() => {
        const fresh = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(window.location.origin) && u.includes('/assets/'));
        reg.active?.postMessage({ type: 'CACHE_URLS', urls: fresh });
      }).catch(() => {}); });
    }).catch(() => { /* offline cache is optional */ });
    // A new version took over while this page was open: offer a reload instead of running old code indefinitely.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || document.getElementById('sw-update')) return;
      const bar = document.createElement('div');
      bar.id = 'sw-update'; bar.className = 'sw-update'; bar.setAttribute('role', 'status');
      const text = document.createElement('span'); text.textContent = t('app.update.ready');
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = t('app.update.reload');
      bar.append(text, btn);
      bar.querySelector('button')!.addEventListener('click', () => window.location.reload());
      document.body.appendChild(bar);
    });
  });
}
