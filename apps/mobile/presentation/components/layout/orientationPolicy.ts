/** iPadOS may identify as a Mac. Touch-enabled desktop Windows is still desktop. */
export function isMobileBrowser(navigatorInfo: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>) {
  return /Android|iPhone|iPad|iPod/i.test(navigatorInfo.userAgent)
    || (navigatorInfo.platform === 'MacIntel' && navigatorInfo.maxTouchPoints > 1);
}

/** Ordinary browser tabs can enter fullscreen from an explicit user gesture. */
export function enterLandscapeFullscreen(browser: Window) {
  const doc = browser.document;
  if (!isMobileBrowser(browser.navigator) || !doc.fullscreenEnabled || doc.fullscreenElement) return;
  // The fullscreenchange listener below requests landscape once the transition completes.
  void doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

/** Restore the route's orientation policy when returning from the background. */
export function installLandscapeLock(browser: Window, allowRotation = false) {
  if (!isMobileBrowser(browser.navigator)) return () => {};
  const displayMode = browser.matchMedia?.('(display-mode: standalone)');
  let previousMode = '';
  const request = () => {
    const standalone = displayMode?.matches || (browser.navigator as Navigator & { standalone?: boolean }).standalone;
    let mode = '';
    if (!browser.document.hidden) {
      if (browser.document.fullscreenElement) mode = 'fullscreen';
      else if (standalone) mode = 'standalone';
    }
    if (mode && mode !== previousMode) {
      const orientation = browser.screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void> };
      try { void orientation?.lock?.(allowRotation ? 'any' : 'landscape').catch(() => {}); } catch { /* Unsupported environments keep the rotate prompt. */ }
    }
    previousMode = mode;
  };
  request();
  displayMode?.addEventListener?.('change', request);
  browser.document.addEventListener('fullscreenchange', request);
  browser.document.addEventListener('visibilitychange', request);
  return () => {
    browser.document.removeEventListener('visibilitychange', request);
    displayMode?.removeEventListener?.('change', request);
    browser.document.removeEventListener('fullscreenchange', request);
  };
}
