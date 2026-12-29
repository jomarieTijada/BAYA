// A hint only suppresses the returning-launch splash; the worker still verifies
// every cached resource. It never establishes readiness or bypasses repair.
export function readyHint() {
  try { return typeof localStorage !== 'undefined' && !!localStorage.getItem('baya.offline.ready'); }
  catch { return false; }
}
export function browserChoice() {
  try { return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('baya.browser.continue') === '1'; }
  catch { return false; }
}

export function rememberBrowserChoice() {
  try { sessionStorage.setItem('baya.browser.continue', '1'); } catch { /* Optional preference. */ }
}

export function rememberReadiness(ready: boolean, version?: string) {
  try {
    if (ready) localStorage.setItem('baya.offline.ready', version || 'ready');
    else localStorage.removeItem('baya.offline.ready');
  } catch { /* Worker verification remains authoritative. */ }
}
