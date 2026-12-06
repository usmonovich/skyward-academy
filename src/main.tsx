import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initCloud } from './cloud/supabase';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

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
    }).catch(() => { /* offline cache is optional */ });
    // A new version took over while this page was open: offer a reload instead of running old code indefinitely.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || document.getElementById('sw-update')) return;
      const bar = document.createElement('div');
      bar.id = 'sw-update'; bar.className = 'sw-update'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<span>A new version of Skyward Academy is ready.</span><button type="button">Reload</button>';
      bar.querySelector('button')!.addEventListener('click', () => window.location.reload());
      document.body.appendChild(bar);
    });
  });
}
