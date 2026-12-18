import 'react-native-url-polyfill/auto';
import { uploadSavedAttempts } from './attemptBackup';
import { recoveryActions } from './learnerRecovery';
import { MentorSessionRevisionContext } from './mentorSessionRevision';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { AppButton } from '../../components/ui/AppButton';
import { Text } from '../../localization/components';
import { storage, savedOwner } from './sessionStorage';
import { restoreEntry } from './learnerEntry';
import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';
import { localLearnerService } from '../../database/services/localLearnerService';
import { CloudServicesContext, pendingCloudServices, type CloudServices } from './services';
import { readCloudConfig } from './config';
import { createSupabaseServices } from './supabaseAdapter';
import { readProgressSnapshot } from '../progress/localProgressSnapshot';

let services: CloudServices | undefined;
let learnerSessionClient: ((id:string) => SupabaseClient) | undefined;
const clients = new Map<string, SupabaseClient>();
function configuredServices(): CloudServices {
  if (services) return services;
  try {
    const config = readCloudConfig(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    if (!config) return pendingCloudServices;
    const namespace = `baya.${new URL(config.url).hostname}`;
    const getClient = (key: string) => {
      let client = clients.get(key);
      if (!client) {
        client = createClient(config.url, config.key, { auth: { storage, storageKey: `${namespace}.${key}`,
          ...((() => {
            if (Platform.OS !== 'web') {
              return { lock: processLock };
            } else {
              return {};
            }
          })()),
          persistSession: true, autoRefreshToken: Platform.OS === 'web' || AppState.currentState === 'active', detectSessionInUrl: false } });
        clients.set(key, client);
      }
      return client;
    };
    learnerSessionClient = id => getClient(`learner.${id}.auth`);
    services = createSupabaseServices({ mentor: getClient('mentor.auth'),
      learnerClient: id => getClient(`learner.${id}.auth`),
      recoveryClient: () => createClient(config.url, config.key, { auth: {
        storageKey: 'baya.recovery.ephemeral', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }),
      activeLearner: () => localLearnerService.getActiveLearner(),
      bindLearner: (id, userId) => localLearnerService.bindCloudIdentity(id, userId),
      progressSnapshot: readProgressSnapshot,
    });
    if (services.learnerAuth) {
      // Read the persisted session without triggering a network token refresh.
      services.learnerAuth.savedSessionOwner = id => savedOwner(`${namespace}.learner.${id}.auth`);
    }
    services.auth.savedSessionOwner = () => savedOwner(`${namespace}.mentor.auth`);
    if (services.learnerAuth) Object.assign(services.learnerAuth,recoveryActions({
      active: () => localLearnerService.getActiveLearner(),
      client: id => getClient(`learner.${id}.auth`),
      temporary: () => createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}),
      bind: (id,user) => localLearnerService.bindCloudIdentity(id,user),
      stage: (id,user,name) => localLearnerService.stageRecoveredProfile(id,user,name),
      activate: (id,user) => localLearnerService.activateRecoveredProfile(id,user),
    }));
    return services;
  } catch {
    // Never print credentials or create a fake fallback session.
    return pendingCloudServices;
  }
}
export function CloudProvider({ children }: React.PropsWithChildren) {
  const value = configuredServices();
  const [startup, setStartup] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function restore() {
      try {
        await restoreEntry(value, signal);
      } catch {
        if (signal.aborted) return;
        // A refresh can overlap the previous page releasing its SQLite handle.
        await new Promise(resolve => setTimeout(resolve, 500));
        if (signal.aborted) return;
        try {
          await restoreEntry(value, signal);
        } catch {
          if (!signal.aborted) setStartup('error');
          return;
        }
      }
      if (!signal.aborted) setStartup('ready');
    }
    void restore();
    return () => controller.abort();
  }, [value, attempt]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // The durable cumulative SQLite snapshot is the retry source. The RPC
    // verifies membership and merges completions idempotently; nothing local
    // is deleted or acknowledged on network failure or authorization denial.
    const recover = () => {
      if (!navigator.onLine) return;
      void localLearnerService.getActiveLearner().then(learner => {
        if (learner?.auth_user_id) return value.progress.sync();
      }).catch(() => undefined);
    };
    let pending = false;
    const backup = async () => {
      if (pending || !navigator.onLine) return;
      pending = true;
      try {
        const profile = await localLearnerService.getActiveLearner();
        const client = profile?.auth_user_id && learnerSessionClient?.(profile.profile_id);
        if (profile?.auth_user_id && client) await uploadSavedAttempts(client,profile.profile_id);
      } catch {
        // Unacknowledged attempts remain eligible after reconnect and restart.
      } finally { pending = false; }
    };
    void backup();
    const timer = setInterval(backup,30000);
    window.addEventListener('online',backup);
    window.addEventListener('online', recover);
    return () => {clearInterval(timer);window.removeEventListener('online',backup);window.removeEventListener('online', recover);};
  }, [value]);
  const [mentorRevision, setMentorRevision] = useState(0);
  useEffect(() => {
    const subscription = clients.get('mentor.auth')?.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') setMentorRevision(n => n + 1);
    }).data.subscription;
    return () => subscription?.unsubscribe();
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', state => {
      for (const client of clients.values()) {
        if (state === 'active') client.auth.startAutoRefresh();
        else client.auth.stopAutoRefresh();
      }
    });
    return () => { subscription.remove(); for (const client of clients.values()) client.auth.stopAutoRefresh(); };
  }, []);
  if (startup === 'error') return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 }}>
    <Text>Could not open your saved session on this device.</Text>
    <AppButton accessibilityLabel="Retry" label="Retry" fullWidth={false} onPress={() => {
      setStartup('loading');
      setAttempt(n => n + 1);
    }} />
  </View>;
  if (startup === 'loading') return null;
  return <CloudServicesContext.Provider value={value}><MentorSessionRevisionContext.Provider value={mentorRevision}>{children}</MentorSessionRevisionContext.Provider></CloudServicesContext.Provider>;
}
