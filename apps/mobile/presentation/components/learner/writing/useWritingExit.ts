import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import { hasOpenDialog } from '../../../hooks/useDialogBack';

/** Handle only a focused activity. A modal gets first refusal of Back. */
export function useWritingExit(needsConfirmation: () => boolean, leave: () => void) {
  const navigation = useContext(NavigationContext);
  const [confirm, setConfirm] = useState(false);
  const leaving = useRef(false);
  const accept = () => {
    if (leaving.current) return;
    leaving.current = true;
    setConfirm(false);
    leave();
  };
  const request = () => {
    if (needsConfirmation()) setConfirm(true);
    else accept();
  };
  const action = useRef({ request, needsConfirmation });
  useLayoutEffect(() => { action.current = { request, needsConfirmation }; });

  useEffect(() => {
    const focused = () => !leaving.current && (!navigation || navigation.isFocused());
    const back = () => {
      if (!focused() || hasOpenDialog()) return false;
      action.current.request();
      return true;
    };
    if (Platform.OS !== 'web') {
      const subscription = BackHandler.addEventListener('hardwareBackPress', back);
      return () => subscription.remove();
    }
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const browser = (window as unknown as { navigation?: EventTarget }).navigation;
    let restoring = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const parent = (url?: string) => url && new URL(url).pathname === '/learner/lessons';
    const afterTraversal = () => {
      clearTimeout(timer);
      timer = setTimeout(back, 0);
    };
    const traverse = (event: Event) => {
      if (restoring || !focused() || hasOpenDialog() || event.defaultPrevented ||
          (event as Event & { navigationType?: string }).navigationType !== 'traverse' || !event.cancelable) return;
      const url = (event as Event & { destination?: { url?: string } }).destination?.url;
      // Expo already owns this traversal. Starting a second history.go() inside
      // navigate can skip the parent even when the original event is cancelled.
      if (parent(url) && !action.current.needsConfirmation()) return;
      event.preventDefault();
      afterTraversal();
    };
    // Older browsers only report a same-document traversal after the URL changes.
    // Restore the activity entry before asking, without pushing any new entries.
    const pop = (event: PopStateEvent) => {
      if (!focused() || hasOpenDialog()) return;
      if (!restoring && parent(window.location.href) && !action.current.needsConfirmation()) return;
      event.stopImmediatePropagation();
      if (restoring) {
        restoring = false;
        afterTraversal();
      } else {
        restoring = true;
        window.history.forward();
      }
    };
    browser?.addEventListener('navigate', traverse);
    window.addEventListener('popstate', pop, true);
    return () => {
      clearTimeout(timer);
      browser?.removeEventListener('navigate', traverse);
      window.removeEventListener('popstate', pop, true);
    };
  }, [navigation]);
  return { request, confirm, accept, cancel: () => setConfirm(false) };
}
