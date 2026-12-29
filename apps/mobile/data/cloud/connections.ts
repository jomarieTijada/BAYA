import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';
import { storage, savedOwner } from './sessionStorage';
import { readCloudConfig } from './config';
import { createCloudGateway } from './gateway';

const clients = new Map<string, SupabaseClient>();

export function openCloudConnections() {
  const config = readCloudConfig(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!config) return null;
  const namespace = `baya.${new URL(config.url).hostname}`;
  const getClient = (key: string) => {
    let client = clients.get(key);
    if (!client) {
      client = createClient(config.url, config.key, { auth: { storage, storageKey: `${namespace}.${key}`,
        ...(Platform.OS === 'web' ? {} : { lock: processLock }),
        persistSession: true, autoRefreshToken: Platform.OS === 'web' || AppState.currentState === 'active', detectSessionInUrl: false } });
      clients.set(key, client);
    }
    return client;
  };
  const temporary = (storageKey?: string) => createCloudGateway(createClient(config.url, config.key, {
    auth: { ...(storageKey && { storageKey }), persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }));
  return {
    mentor: createCloudGateway(getClient('mentor.auth')),
    learnerClient: (id: string) => createCloudGateway(getClient(`learner.${id}.auth`)),
    recoveryClient: () => temporary('baya.recovery.ephemeral'),
    temporary: () => temporary(),
    savedLearner: (id: string) => savedOwner(`${namespace}.learner.${id}.auth`),
    savedMentor: () => savedOwner(`${namespace}.mentor.auth`),
  };
}

export function watchMentorSession(changed: () => void) {
  const subscription = clients.get('mentor.auth')?.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') changed();
  }).data.subscription;
  return () => subscription?.unsubscribe();
}

export function watchAppState() {
  if (Platform.OS === 'web') return;
  const subscription = AppState.addEventListener('change', state => {
    for (const client of clients.values()) {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    }
  });
  return () => {
    subscription.remove();
    for (const client of clients.values()) client.auth.stopAutoRefresh();
  };
}
