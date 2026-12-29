// Optional development-only receiver for browsers that suppress downloads.
export function sendDiagnosticCapture(capture: unknown) {
  if (!__DEV__) return;
  void fetch('http://127.0.0.1:8765/capture', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(capture),
  }).catch((error: unknown) => console.warn('[BAYA CAPTURE] Local receiver failed', error));
}
