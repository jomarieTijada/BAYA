import { Platform } from 'react-native';

import { workerMessage, type OfflineManifest } from '../application/offline/package';

/** Detect releases without downloading the learning package or restarting a lesson. */
export function registerBayaPwa(available: (worker: ServiceWorker) => void) {
  if (__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined'
    || typeof navigator === 'undefined' || !navigator.serviceWorker) return;

  let stopped = false;
  let registration: ServiceWorkerRegistration | undefined;
  let installing: ServiceWorker | null = null;
  const report = () => {
    // The first installation also passes through "installed" briefly.
    if (!stopped && registration?.active && registration.waiting
      && registration.waiting !== navigator.serviceWorker.controller) available(registration.waiting);
  };
  const observe = () => {
    installing?.removeEventListener('statechange', report);
    installing = registration?.installing ?? null;
    installing?.addEventListener('statechange', report);
    report();
  };
  async function check() {
    if (stopped || document.hidden) return;
    try {
      if (!registration) {
        const current = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        if (stopped) return;
        registration = current;
        registration.addEventListener('updatefound', observe);
        observe();
        const controller = navigator.serviceWorker.controller;
        if (controller && !registration.waiting) {
          void workerMessage<OfflineManifest>(controller, 'BAYA_PACKAGE_MANIFEST').then(info => {
            if (!stopped && info.previous && !registration?.waiting) available(controller);
          }).catch(() => {});
        }
      }
      if (navigator.onLine !== false && !registration.installing) await registration.update();
      report();
    } catch { /* Keep using the installed version. Recheck on resume or reconnect. */ }
  }
  void check();
  const timer = setInterval(check, 15 * 60 * 1000);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    stopped = true;
    clearInterval(timer);
    window.removeEventListener('online', check);
    document.removeEventListener('visibilitychange', check);
    registration?.removeEventListener('updatefound', observe);
    installing?.removeEventListener('statechange', report);
  };
}
