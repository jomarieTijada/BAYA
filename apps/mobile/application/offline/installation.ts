import { type OfflineManifest, type OfflineState, validateRuntime, workerMessage } from './package';
import { browserChoice, readyHint, rememberBrowserChoice, rememberReadiness } from '../../data/offline/preferences';

// These preferences only affect the launch UI. The worker still verifies each resource.
export function launchPreferences(enabled: boolean) {
  return {
    continueBrowser: enabled && browserChoice(),
    showSetup: enabled && !readyHint(),
  };
}

export function continueInBrowser() {
  rememberBrowserChoice();
}

export async function preparePackage(repair: boolean, events: {
  preparing(): void;
  connected(worker: ServiceWorker): void;
  inventory(manifest: OfflineManifest): void;
  progress(state: OfflineState): void;
}) {
  if (!navigator.serviceWorker || !window.isSecureContext) throw new Error('Offline storage is unavailable in this browser.');
  events.preparing();
  const registration = await navigator.serviceWorker.getRegistration()
    ?? await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const worker = await new Promise<ServiceWorker>((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (navigator.serviceWorker.controller) { clearInterval(timer); resolve(navigator.serviceWorker.controller); }
      else if (Date.now() - started > 90000) { clearInterval(timer); reject(new Error('Preparation interrupted. Please retry.')); }
    }, 100);
  });
  events.connected(worker);
  const inventory = await workerMessage<OfflineManifest>(worker, 'BAYA_PACKAGE_MANIFEST');
  // An update can already control navigation after all the old windows closed.
  // Don't ask the previous version to repair files removed from the server.
  if (registration.waiting || inventory.previous) {
    return { update: registration.waiting ?? worker };
  }
  events.inventory(inventory);
  if (repair) await navigator.storage?.persist?.().catch(() => false);
  // PREPARE already verifies existing files. Do not run two scans/reset
  // progress twice on every first launch or reconnection.
  let result = await workerMessage<OfflineState>(worker, repair ? 'BAYA_PREPARE' : 'BAYA_VERIFY');
  if (result.phase === 'validating') {
    events.progress(result);
    try { await validateRuntime(inventory); }
    catch (error) {
      console.warn('[BAYA] Offline tools could not start', error);
      throw new Error('RUNTIME_CHECK_FAILED');
    }
    result = await workerMessage<OfflineState>(worker, 'BAYA_CONFIRM_READY');
    if (!result.ready) throw new Error(result.error === 'STORAGE_FULL' ? result.error : 'RUNTIME_CHECK_FAILED');
  }
  if (!result.ready && registration.waiting) return { update: registration.waiting };
  events.progress(result);
  rememberReadiness(result.ready, result.version);
  const estimate = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  return { estimate, persisted, update: registration.waiting };
}

export async function installUpdate(worker: ServiceWorker, progress: (state: OfflineState) => void) {
  const workers = navigator.serviceWorker;
  const receive = (event: MessageEvent) => {
    if (event.source === worker && event.data?.type === 'BAYA_PACKAGE_PROGRESS') progress(event.data);
  };
  workers.addEventListener('message', receive);
  try {
    const result = await workerMessage<OfflineState>(worker, 'BAYA_PREPARE');
    if (!result.ready && result.phase !== 'validating') throw new Error(result.error || 'INCOMPLETE');
    const receipt = await workerMessage<{ applied?: boolean; error?: string }>(worker, 'BAYA_APPLY_UPDATE');
    if (!receipt.applied) throw new Error(receipt.error || 'INCOMPLETE');
    if (workers.controller !== worker) await new Promise<void>((resolve, reject) => {
      const cleanup = () => { clearTimeout(timer); workers.removeEventListener('controllerchange', changed); };
      const changed = () => { if (workers.controller === worker) { cleanup(); resolve(); } };
      const timer = setTimeout(() => { cleanup(); reject(new Error('ACTIVATION_TIMEOUT')); }, 15000);
      workers.addEventListener('controllerchange', changed);
      changed();
    });
    window.location.reload();
  } finally {
    workers.removeEventListener('message', receive);
  }
}
