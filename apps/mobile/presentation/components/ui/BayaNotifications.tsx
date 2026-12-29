import {CoinIcon} from '../learner/rewards/CoinIcon';
import { useLocalization } from '../../localization/LocalizationProvider';
import { Pressable, Text } from '../../localization/components';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, Shadows } from '../../../constants/theme';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { AppIcon } from './AppIcon';

type Tone = 'success' | 'information' | 'warning' | 'error';
type Toast = { message: string; tone: Tone; coins?: number; id: number };
const Context = createContext<(message: string, tone?: Tone, coins?: number) => void>(() => undefined);
export const useBayaToast = () => useContext(Context);

/** One nonblocking live region persists across navigation; repeated messages coalesce. */
export function BayaNotifications({ children }: React.PropsWithChildren) {
  const { text } = useLocalization();
  const [toast, setToast] = useState<Toast>();
  const sequence = useRef(0);
  const reduced = useReducedMotionPreference();
  const [opacity] = useState(() => new Animated.Value(1));
  const last = useRef({ message: '', at: 0 });
  const insets = useSafeAreaInsets();
  const dismiss = useCallback((id: number) => {
    if (reduced) {
      setToast(current => {
        if (current?.id === id) {
          return undefined;
        } else {
          return current;
        }
      });
      return;
    }
    Animated.timing(opacity, { toValue: 0, duration: (() => {
      if (reduced) {
        return 0;
      } else {
        return 220;
      }
    })(), useNativeDriver: Platform.OS !== 'web' }).start(({ finished }) => {
      if (finished) setToast(current => {
        if (current?.id === id) {
          return undefined;
        } else {
          return current;
        }
      });
    });
  }, [opacity, reduced]);
  const show = useCallback((message: string, tone: Tone = 'success', coins?: number) => {
    const now = Date.now();
    if (last.current.message === message && now - last.current.at < 1500) return;
    last.current = { message, at: now };
    setToast({ message, tone, coins, id: ++sequence.current });
    AccessibilityInfo.announceForAccessibility(text(message) + (coins ? ' +' + coins : ''));
  }, [text]);
  useEffect(() => {
    if (!toast) return;
    opacity.setValue((() => {
      if (reduced) {
        return 1;
      } else {
        return 0;
      }
    })());
    const opening = Animated.timing(opacity, {toValue:1,duration:(() => {
      if (reduced) {
        return 0;
      } else {
        return 260;
      }
    })(),useNativeDriver:Platform.OS !== 'web'});
    opening.start();
    const timer = setTimeout(() => dismiss(toast.id), reduced ? 2000 : 1780);
    return () => { clearTimeout(timer); opening.stop(); };
  }, [toast, reduced, opacity, dismiss]);
  return <Context.Provider value={show}>
    {children}
    {!!toast && <View pointerEvents="box-none" style={[styles.host, { top: Math.max(12, insets.top) }]}>
      <Animated.View testID="baya-notification" accessibilityLiveRegion="polite" style={[styles.toast, {opacity, transform: [{translateY: reduced ? 0 : opacity.interpolate({inputRange:[0,1],outputRange:[-26,0]})}] }]}>
        <AppIcon name={(() => {
          if (toast.tone === 'success') {
            return 'check';
          } else {
            return 'help';
          }
        })()} color={(() => {
          if (toast.tone === 'success') {
            return 'success';
          } else {
            if (toast.tone === 'error') {
              return 'error';
            } else {
              return 'accent';
            }
          }
        })()} size={24} />
        <Text style={styles.text}>{toast.message}</Text>
        {!!toast.coins && <View style={styles.reward}><Text style={styles.text}>+{toast.coins}</Text><CoinIcon size={22} /></View>}
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={() => dismiss(toast.id)} style={styles.close}><AppIcon name="close" size={20} /></Pressable>
      </Animated.View>
    </View>}
  </Context.Provider>;
}
const styles = StyleSheet.create({
  reward: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  host: { position: 'absolute', left: 12, right: 12, zIndex: 1000, alignItems: 'center' },
  toast: { maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 18, paddingVertical: 6, paddingRight: 6, backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, borderRadius: 20, ...Shadows.card },
  text: { flexShrink: 1, fontFamily: FontFamily.body, fontSize: 16, lineHeight: 23, color: Colors.textPrimary },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
