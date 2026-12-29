import { preparePackage, continueInBrowser, launchPreferences } from '../../../application/offline/installation';
import { registerBayaPwa } from '../../../ml/registerBayaPwa';
import { UpdatePrompt } from '../../offline/UpdatePrompt';
import { LaunchReadyContext } from '../../offline/launchReady';
import { usePwaInstall } from '../../offline/usePwaInstall';
import { enterLandscapeFullscreen } from '../layout/orientationPolicy';
import { PwaLaunchScreen } from './PwaLaunchScreen';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Text } from '../../localization/components';
import { useLocalization } from '../../localization/LocalizationProvider';
import { Colors, FontFamily } from '../../../constants/theme';
import { initialState, OfflineManifest, OfflineState } from '../../../application/offline/package';

const enabled = Platform.OS === 'web' && !__DEV__;
const Context = createContext({ state: initialState, manifest: undefined as OfflineManifest | undefined,
  storage: '', run: (_repair = true) => {} });
export const useOfflinePackage = () => useContext(Context);
const mb = (bytes: number) => (bytes / 1048576).toFixed(1);

export function OfflinePackageProvider({ children, allowUpdate }: React.PropsWithChildren<{ allowUpdate: boolean }>) {
  const install = usePwaInstall();
  const [launch] = useState(() => launchPreferences(enabled));
  const [continueBrowser, setContinueBrowser] = useState(launch.continueBrowser);
  const [state, setState] = useState<OfflineState>(() => ({ ...initialState, phase: install.standalone ? 'preparing' : 'not-started' }));
  const [manifest, setManifest] = useState<OfflineManifest>();
  const [storage, setStorage] = useState('');
  const [candidate, setCandidate] = useState<ServiceWorker>();
  const [deferred, setDeferred] = useState<ServiceWorker>();
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [online, setOnline] = useState(() => !enabled || navigator.onLine !== false);
  const [setupComplete, setSetupComplete] = useState(false);
  const busy = useRef(false);
  const preparationRequested = useRef(false);
  const resumeRequested = useRef(false);
  const currentWorker = useRef<ServiceWorker | undefined>(undefined);
  useEffect(() => registerBayaPwa(setCandidate), []);

  const run = useCallback(async (repair = true) => {
    if (!enabled || busy.current) return;
    if (repair) preparationRequested.current = true;
    busy.current = true;
    setChecking(true);
    try {
      const { estimate, persisted, update } = await preparePackage(repair, {
        preparing: () => setState(s => ({ ...s, phase: 'preparing', error: undefined })),
        connected: worker => { currentWorker.current = worker; },
        inventory: setManifest,
        progress: result => {
          setState(result);
          if (result.ready) setSetupComplete(true);
        },
      });
      if (estimate) setStorage(`${mb(estimate.usage || 0)} / ${mb(estimate.quota || 0)} MB · ${persisted ? 'Persistent storage granted' : 'Storage may be cleared by the browser'}`);
      if (update) setCandidate(update);
    } catch (error) {
      setState(s => ({ ...s, ready: false, phase: navigator.onLine === false ? 'interrupted' : 'failed', error: error instanceof Error ? error.message : String(error) }));
    } finally {
      busy.current = false;
      setChecking(false);
      if (resumeRequested.current) {
        resumeRequested.current = false;
        void run();
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const progress = (event: MessageEvent) => {
      if (event.data?.type === 'BAYA_PACKAGE_PROGRESS' && event.source === currentWorker.current) {
        setState(event.data);
      }
    };
    const resume = () => {
      setOnline(true);
      if (candidate || (!install.standalone && !preparationRequested.current)) return;
      if (busy.current) resumeRequested.current = true;
      else void run();
    };
    const offline = () => setOnline(false);
    navigator.serviceWorker?.addEventListener('message', progress);
    window.addEventListener('online', resume);
    window.addEventListener('offline', offline);
    if (install.standalone && !candidate) void run();
    return () => {
      navigator.serviceWorker?.removeEventListener('message', progress);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', offline);
    };
  }, [run, install.standalone, candidate]);

  const welcome = enabled && !install.standalone && !continueBrowser;
  const preparing = enabled && install.standalone && !setupComplete;
  const paused = ['failed', 'interrupted', 'incomplete'].includes(state.phase);
  const setup = preparing && (launch.showSetup || (paused && allowUpdate && !candidate));
  const offer = candidate && candidate !== deferred && !welcome && !checking && (setup || (allowUpdate && online) || updating);
  const later = () => {
    setDeferred(candidate);
    setSetupComplete(true);
  };
  const proceed = () => {
    if (welcome) {
      if (Platform.OS === 'web' && window.innerHeight > window.innerWidth) enterLandscapeFullscreen(window);
      continueInBrowser();
      setContinueBrowser(true);
    } else setSetupComplete(true);
  };
  return <Context.Provider value={{ state, manifest, storage, run }}>
    {welcome || setup
      ? <PwaLaunchScreen install={welcome ? install : undefined} state={state}
          onRetry={() => { void run(); }} onContinue={proceed} />
      : <LaunchReadyContext.Provider value={(!preparing || !!candidate) && !offer}>{children}</LaunchReadyContext.Provider>}
    {offer && <UpdatePrompt worker={candidate} later={later} onBusy={setUpdating} />}
  </Context.Provider>;
}

export function OfflinePackageDetails({ compact = false, metadata = true, hideStatus = false }: { compact?: boolean; metadata?: boolean; hideStatus?: boolean }) {
  const { state, manifest, storage } = useOfflinePackage();
  const { text, date } = useLocalization();
  const percent = state.totalBytes ? Math.floor(state.verifiedBytes * 100 / state.totalBytes) : 0;
  const categories = [...new Set(manifest?.assets.map(a => a.category) || [])];
  return <View style={{ gap: 8 }} testID="offline-package-details">
    {!hideStatus && <Text style={styles.description}>{state.ready ? 'Ready for Offline Learning!' : state.phase === 'not-started' ? 'Offline files are not downloaded yet.' : state.phase === 'validating' ? 'Checking learning resources' : state.phase === 'verifying' ? 'Verifying offline files' : 'Downloading offline files'}</Text>}
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
    <Text style={styles.caption}>{`${percent}% · ${mb(state.verifiedBytes)} / ${mb(state.totalBytes)} MB · ${state.verifiedFiles} / ${state.totalFiles} ${text('files verified')}`}</Text>
    {!compact && categories.map(category => {
      const assets = manifest!.assets.filter(a => a.category === category);
      const verified = assets.filter(a => state.files[a.url] === 'verified').length;
      return <Text key={category} style={styles.caption}>{`${verified === assets.length ? '✓' : '○'} ${text(category)} (${verified}/${assets.length})`}</Text>;
    })}
    {metadata && state.version && <Text style={styles.caption}>{state.version}</Text>}
    {metadata && state.lastVerified && <Text style={styles.caption}>{`${text('Last verified')}: ${date(state.lastVerified)}`}</Text>}
    {metadata && !!storage && <Text style={styles.caption}>{storage.split(' · ').map(text).join(' · ')}</Text>}
    {!!state.missing.length && ['incomplete', 'failed', 'interrupted'].includes(state.phase) && <Text style={styles.caption}>{`${text('Files needing repair')}: ${state.missing.length}`}</Text>}
    {!!state.error && <Text style={styles.caption}>{text(state.error)}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background, padding: 20 },
  card: { width: '100%', maxWidth: 620, padding: 24, borderRadius: 24, backgroundColor: Colors.surface, gap: 16, borderWidth: 1, borderColor: Colors.border },
  title: { fontFamily: FontFamily.body, fontSize: 25, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center' },
  description: { fontFamily: FontFamily.body, fontSize: 16, color: Colors.textPrimary, textAlign: 'center' },
  caption: { fontFamily: FontFamily.body, fontSize: 13, color: Colors.textPrimary },
  track: { height: 12, borderRadius: 6, backgroundColor: '#F4E5D5', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#E97828' },
});
