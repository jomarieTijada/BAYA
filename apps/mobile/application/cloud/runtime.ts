import { workspaceRepository } from '../../data/database/repositories/workspaceRepository';
import { openCloudConnections } from '../../data/cloud/connections';
import type { CloudGateway } from '../../data/cloud/gateway';
import { uploadSavedAttempts } from './attemptBackup';
import { recoveryActions } from './learnerRecovery';
import { AppState } from 'react-native';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { activeMembership, readWorkspaceStatus, type WorkspaceStatus } from './workspaceStatus';
import { hasEnteredLearnerAccount } from './learnerEntry';
import { createSyncTasks } from './sync';
import { localLearnerService, subscribeTopicCompletions } from '../services/localLearnerService';
import { pendingCloudServices, type CloudServices } from './contracts';
import { createCloudServices } from './cloudServices';
import { readProgressSnapshot } from '../progress/localProgressSnapshot';
export { watchMentorSession, watchAppState } from '../../data/cloud/connections';

let services: CloudServices | undefined;
let learnerSessionClient: ((id:string) => CloudGateway) | undefined;
export function configuredServices(): CloudServices {
  if (services) return services;
  try {
    const connections = openCloudConnections();
    if (!connections) return pendingCloudServices;
    const { mentor, learnerClient, recoveryClient, temporary } = connections;
    learnerSessionClient = learnerClient;
    services = createCloudServices({
      mentor, learnerClient, recoveryClient,
      activeLearner: () => localLearnerService.getActiveLearner(),
      bindLearner: (id, userId) => localLearnerService.bindCloudIdentity(id, userId),
      progressSnapshot: readProgressSnapshot,
      lobbyCache: {
        async owner() {
          const local = await localLearnerService.getActiveLearner();
          return local?.auth_user_id && await connections.savedLearner(local.profile_id) === local.auth_user_id
            ? local.profile_id : null;
        },
        readLobby: workspaceRepository.readLobby,
        saveLobby: workspaceRepository.saveLobby,
      },
    });
    if (services.learnerAuth) {
      services.learnerAuth.savedSessionOwner = connections.savedLearner;
    }
    services.auth.savedSessionOwner = connections.savedMentor;
    if (services.learnerAuth) Object.assign(services.learnerAuth,recoveryActions({
      active: () => localLearnerService.getActiveLearner(),
      client: learnerClient, temporary,
      bind: (id,user) => localLearnerService.bindCloudIdentity(id,user),
      stage: (id,user,name) => localLearnerService.stageRecoveredProfile(id,user,name),
      activate: (id,user) => localLearnerService.activateRecoveredProfile(id,user),
    }));
    return services;
  } catch {
    return pendingCloudServices;
  }
}

// every 30 secs
export function startCloudSync(value: CloudServices, publish: (status: WorkspaceStatus) => void) {
  let stopped = false;
  let foreground = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
  let connected = false;
  let checking = false;
  let queued = false;
  let dirty = true;
  let lastMemberships = '';
  let poll: ReturnType<typeof setTimeout> | undefined;
  const online = () => !stopped && foreground && connected && hasEnteredLearnerAccount();
  const { backup, recover } = createSyncTasks({
    active: () => localLearnerService.getActiveLearner(),
    online,
    progress: value.progress,
    async upload(id) {
      const client = learnerSessionClient?.(id);
      if (client) await uploadSavedAttempts(client, id);
    },
  });
  async function check() {
    if (!online()) return;
    if (checking) { queued = true; return; }
    checking = true;
    clearTimeout(poll);
    let delay = 30000;
    try {
      const status = await readWorkspaceStatus(value.workspaces);
      if (!online()) return;
      publish(status);
      if (status.requests.ok && status.requests.data.requests.some(r => r.status === 'pending')) delay = 10000;
      if (!status.memberships.ok) return;
      const memberships = status.memberships.data;
      const active = memberships.filter(activeMembership);
      const key = active.map(m => m.membership.membership_id + ':' + m.membership.joined_at).sort().join(',');
      if (key !== lastMemberships) dirty = true;
      lastMemberships = key;
      if (!key || !dirty) return;
      dirty = false;
      const result = await recover();
      if (!result?.ok) { dirty = true; return; }
      if (online()) publish({ ...status, memberships: { ok: true, data: memberships.map(m =>
        activeMembership(m) ? { ...m, membership: { ...m.membership, last_synced_at: result.data.syncedAt } } : m
      ) } });
    } catch {
      dirty = true;
    } finally {
      checking = false;
      const again = queued;
      queued = false;
      if (online()) poll = setTimeout(check, again ? 0 : delay);
    }
  }

  function sync() {
    dirty = true;
    void backup();
    void check();
  }
  let revision = 0;
  function network(state: NetworkState) {
    revision++;
    const wasOnline = connected;
    connected = state.isConnected !== false && state.isInternetReachable !== false;
    if (connected && !wasOnline) sync();
    else if (!connected && foreground && !stopped) {
      const offline = { ok: false as const, code: 'offline' as const };
      publish({ memberships: offline, requests: offline });
    }
  }
  function resume() {
    connected = false;
    const current = ++revision;
    void getNetworkStateAsync().catch(() => ({})).then(state => {
      if (!stopped && current === revision) network(state);
    });
  }
  const connection = addNetworkStateListener(network);
  const lifecycle = AppState.addEventListener('change', state => {
    foreground = state === 'active';
    if (foreground) resume();
  });
  const unsubscribe = subscribeTopicCompletions(sync);
  const timer = setInterval(backup, 30000);
  if (foreground) resume();
  function stop() {
    stopped = true;
    clearTimeout(poll);
    clearInterval(timer);
    unsubscribe();
    connection.remove();
    lifecycle?.remove();
  }
  return { stop, refresh: check };
}
