import { enterLandscapeFullscreen, installLandscapeLock, isMobileBrowser } from '../orientationPolicy';

it.each([
  ['Android', 'Linux armv8l', 5, true],
  ['iPhone', 'iPhone', 5, true],
  ['iPad', 'iPad', 5, true],
  ['Macintosh', 'MacIntel', 5, true],
  ['Macintosh', 'MacIntel', 0, false],
  ['Windows', 'Win32', 10, false],
])('detects device %s/%s with %i touch points', (userAgent, platform, maxTouchPoints, expected) => {
  expect(isMobileBrowser({ userAgent, platform, maxTouchPoints })).toBe(expected);
});

function browserFixture(standalone = false) {
  const displayMode = { matches: standalone, addEventListener: jest.fn(), removeEventListener: jest.fn() };
  const lock = jest.fn(async () => {});
  const browser = {
    navigator: { userAgent: 'Android', platform: 'Linux', maxTouchPoints: 5 },
    matchMedia: () => displayMode,
    screen: { orientation: { lock } },
    document: { hidden: false, fullscreenEnabled: true, documentElement: { requestFullscreen: jest.fn(async () => {}) }, fullscreenElement: null as unknown, addEventListener: jest.fn(), removeEventListener: jest.fn() },
  };
  return { browser, lock, displayMode, install: () => installLandscapeLock(browser as unknown as Window) };
}

it('keeps every lock request in landscape when the app enters and leaves fullscreen', () => {
  const { browser, lock, install } = browserFixture(true);
  const cleanup = install();
  const change = browser.document.addEventListener.mock.calls[0][1];
  browser.document.fullscreenElement = {};
  change();
  browser.document.fullscreenElement = null;
  change();
  expect(lock.mock.calls).toEqual([['landscape'], ['landscape'], ['landscape']]);
  cleanup();
});

it('leaves ordinary browser tabs alone and attempts once when fullscreen becomes eligible', () => {
  const { browser, lock, install } = browserFixture();
  const cleanup = install();
  expect(lock).not.toHaveBeenCalled();
  const change = browser.document.addEventListener.mock.calls[0][1];
  browser.document.fullscreenElement = {};
  change(); change();
  expect(lock).toHaveBeenCalledTimes(1);
  expect(lock).toHaveBeenCalledWith('landscape');
  cleanup();
  expect(browser.document.removeEventListener).toHaveBeenCalledWith('fullscreenchange', change);
});

it('tolerates unavailable APIs and rejected installed-app locks without a retry loop', async () => {
  const fixture = browserFixture(true);
  fixture.lock.mockRejectedValue(new Error('Not supported'));
  fixture.install();
  await Promise.resolve();
  fixture.displayMode.addEventListener.mock.calls[0][1]();
  expect(fixture.lock).toHaveBeenCalledTimes(1);
  (fixture.browser.screen as any).orientation = undefined;
  expect(fixture.install).not.toThrow();
});

it('locks at standalone startup and again once on resume, without waiting for a route change', () => {
  const { browser, install, lock } = browserFixture(true);
  const dispose = install();
  const visibility = browser.document.addEventListener.mock.calls.find(([name]) => name === 'visibilitychange')![1];
  expect(lock).toHaveBeenCalledWith('landscape');
  browser.document.hidden = true;
  visibility();
  expect(lock).toHaveBeenCalledTimes(1);
  browser.document.hidden = false;
  visibility();
  visibility();
  expect(lock).toHaveBeenCalledTimes(2);
  dispose();
  expect(browser.document.removeEventListener).toHaveBeenCalledWith('visibilitychange', visibility);
});

it('retries the lock when an installed app enters fullscreen', () => {
  const { browser, install, lock } = browserFixture(true);
  install();
  browser.document.fullscreenElement = {};
  browser.document.addEventListener.mock.calls[0][1]();
  expect(lock).toHaveBeenCalledTimes(2);
});

it('offers fullscreen on a mobile gesture and applies the lock on fullscreenchange', () => {
  const { browser, lock, install } = browserFixture();
  install();
  enterLandscapeFullscreen(browser as unknown as Window);
  expect(browser.document.documentElement.requestFullscreen).toHaveBeenCalledWith({navigationUI:'hide'});
  expect(lock).not.toHaveBeenCalled();
  browser.document.fullscreenElement = {};
  browser.document.addEventListener.mock.calls[0][1]();
  expect(lock).toHaveBeenCalledWith('landscape');
});
