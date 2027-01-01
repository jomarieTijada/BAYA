import { configureWritingAudit } from '../application/characterActivities/writingAudit';
import { OfflinePackageProvider } from '../presentation/components/learner/OfflinePackageProvider';
import { OfflineLearningStatus } from '../presentation/components/learner/OfflineLearningStatus';
import { LocalizationProvider } from '../presentation/localization/LocalizationProvider';
import { pronunciation } from '../application/audio/playback';
/**
 * app/_layout.tsx
 *
 * Root Expo Router layout for the BAYA PWA.
 *
 * Responsibilities:
 *   - Wraps all screens in SafeAreaProvider for correct edge inset handling
 *     on both mobile and web (no-op on desktop browsers).
 *   - Configures the Stack navigator shell with a hidden header so each
 *     screen owns its own header presentation.
 *   - Keeps the status bar consistent across platforms.
 */

import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors } from '../constants/theme';
import { useResponsiveLayout } from '../presentation/hooks/useResponsiveLayout';
import { initializeLocalLearning } from '../application/services/localLearning';
import { installLandscapeLock } from '../presentation/components/layout/orientationPolicy';
import { LandscapeGuard } from '../presentation/components/layout/LandscapeGuard';
import { BayaNotifications } from '../presentation/components/ui/BayaNotifications';
import { CloudProvider } from '../presentation/cloud/CloudProvider';

let hasTriggeredMlSmoke = false;
let hasTriggeredMlBenchmark = false;

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const records = configureWritingAudit();
      if (!records) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([records], { type: 'application/json' }));
      link.download = 'baya-local-checks-' + Date.now() + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      // Optional local testing cannot prevent normal startup.
    }
  }, []);
  const { isPhoneLandscape } = useResponsiveLayout();
  useEffect(() => () => pronunciation.stop(), [pathname]);

  useEffect(() => {
    // Non-blocking database initialization on startup
    initializeLocalLearning().catch((err) => {
      console.warn('[BAYA Database] Initialization warning:', err);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') return installLandscapeLock(window);
  }, []);

  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined'
      || hasTriggeredMlBenchmark || new URLSearchParams(window.location.search).get('bayaMlBenchmark') !== '1') return;

    hasTriggeredMlBenchmark = true;
    import('../ml/bayaModel')
      .then(({ runBayaBenchmark }) => runBayaBenchmark())
      .catch((error: unknown) => console.error('[BAYA ML] Browser benchmark failed:', error));
  }, []);

  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined'
      || hasTriggeredMlSmoke || new URLSearchParams(window.location.search).get('bayaMlSmoke') !== '1') return;

    hasTriggeredMlSmoke = true; // React Strict Mode may replay development effects.
    import('../ml/bayaModel')
      .then(({ runBayaSmokeTest }) => runBayaSmokeTest())
      .catch((error: unknown) => console.error(
        '[BAYA ML] Smoke test failed:', error,
        (() => {
          if (error instanceof Error && 'cause' in error) {
            return error.cause;
          } else {
            return undefined;
          }
        })(),
      ));
  }, []);

  return (
    <SafeAreaProvider style={{ backgroundColor: Colors.background, flex: 1 }}>
      <StatusBar
        hidden={isPhoneLandscape}
        style="dark"
      />
      <LocalizationProvider><CloudProvider><BayaNotifications><OfflineLearningStatus /><OfflinePackageProvider
        allowUpdate={['/', '/learner/home', '/mentor/workspaces', '/learner/settings', '/mentor/settings'].includes(pathname)}
      ><LandscapeGuard><Stack
        screenOptions={{
          animation: 'fade',
          contentStyle: { backgroundColor: Colors.background, flex: 1 },
          headerShown: false,
        }}
      /></LandscapeGuard></OfflinePackageProvider></BayaNotifications></CloudProvider></LocalizationProvider>
    </SafeAreaProvider>
  );
}
