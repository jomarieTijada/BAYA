// Private loopback QA only. Never sync strokes, expose them in learner UI or retain
// them beyond this tab. Storage errors must not affect recognition or awarding.
const key = 'baya.v8.audit';
export function openAudit(mode: string) {
  const store = window.sessionStorage;
  if (mode === '1' && !store.getItem(key)) store.setItem(key, '[]');
  if (mode === '0') store.removeItem(key);
  if (mode === 'export') return store.getItem(key);
}

export function storeWritingAudit(build: () => unknown) {
  try {
    if (typeof window === 'undefined' ||
        !['127.0.0.1', 'localhost'].includes(window.location?.hostname)) return;
    const store = window.sessionStorage;
    const data = store.getItem(key);
    if (!data) return;
    const records: unknown[] = JSON.parse(data);
    records.push(build());
    let retained = records.slice(-100);
    let bytes = JSON.stringify(retained);
    while (bytes.length > 1_500_000 && retained.length > 1) {
      retained = retained.slice(1);
      bytes = JSON.stringify(retained);
    }
    if (bytes.length <= 1_500_000) store.setItem(key, bytes);
  } catch {
    // A full or disabled storage area leaves normal operation unchanged.
  }
}
