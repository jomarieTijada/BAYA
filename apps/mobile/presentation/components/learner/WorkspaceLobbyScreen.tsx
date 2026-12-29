import { fitColumns, useContentWidth, useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import React, { useCallback, useContext, useRef, useState } from 'react';
import { WorkspaceContext } from '../../cloud/workspaceStatus';
import { AppState, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { searchWorkspaces } from '../../../application/cloud/workspaceDiscovery';
import { secureId } from '../../../application/secureId';
import { Colors } from '../../../constants/theme';
import { useCloudServices, failureMessage, type LobbyWorkspace, type FailureCode } from '../../cloud/services';
import { Text } from '../../localization/components';
import { useCloudRead } from '../../progress/useCloudRead';
import { FeatureScreen, Notice, s, TextAction } from '../mentor/FeatureScreen';
import { ws } from '../mentor/WorkspaceSection';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppTextInput } from '../ui/AppTextInput';
import { BaseCard } from '../ui/cards/BaseCard';
import { JoinWorkspaceForm } from './LearnerWorkspaceScreens';

const messages = {
  ...failureMessage,
  unavailable: 'Public workspaces are unavailable right now.',
  not_found: 'This workspace is no longer listed.',
  learner_login_required: 'Sign in to explore workspaces.',
  network: 'Connect to the internet and try again.',
  offline: 'Connect to the internet and try again.',
};

function AccountActions({ code }: { code?: FailureCode }) {
  if (code !== 'learner_login_required' && code !== 'unauthorized') return null;
  return <View style={styles.actions}>
    <TextAction label="Set password" onPress={() => router.push('/learner/password?mode=setup')} />
    <TextAction label="Sign in" onPress={() => router.push('/learner/password?reauthenticate=1')} />
  </View>;
}

export function WorkspaceLobbyScreen() {
  const { workspaces } = useCloudServices();
  const session = useContext(WorkspaceContext);
  const { width, inset, gap, chars } = useLayoutMetrics();
  const [available, measure] = useContentWidth(width - 2 * inset);
  const { itemWidth } = fitColumns(available, chars(47), gap, 2);
  const { result, refresh, refreshing } = useCloudRead(useCallback(() => workspaces.discover(), [workspaces]));
  const [search, setSearch] = useState('');
  const [joining, setJoining] = useState(false);
  const [errors, setErrors] = useState(new Map<string, FailureCode>());
  const [stale, setStale] = useState<FailureCode>();
  const [receipts, setReceipts] = useState(new Map<LobbyWorkspace, 'pending' | 'joined'>());
  const operations = useRef(new Map<string, string>());
  const inFlight = useRef(new Set<string>());
  const [sending, setSending] = useState(new Set<string>());
  const refreshAfterSubmit = useRef(false);

  const reload = useCallback(() => {
    setStale(undefined);
    if (inFlight.current.size) {
      refreshAfterSubmit.current = true;
      return;
    }
    setErrors(new Map());
    setReceipts(new Map());
    void refresh();
  }, [refresh]);

  useFocusEffect(useCallback(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') reload();
    });
    return () => sub.remove();
  }, [reload]));

  const submit = async (row: LobbyWorkspace) => {
    const id = row.workspace_id;
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setSending(new Set(inFlight.current));
    setErrors(previous => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
    try {
      const operation = operations.current.get(id) ?? secureId();
      operations.current.set(id, operation);
      const receipt = await workspaces.requestPublic(id, operation);
      if (receipt.ok) {
        operations.current.delete(id);
        setReceipts(previous => new Map(previous).set(row, receipt.data));
        void session?.refresh();
      } else if (receipt.code === 'not_found' || receipt.code === 'already_processed') {
        operations.current.delete(id);
        setStale(receipt.code);
        refreshAfterSubmit.current = true;
      } else {
        setErrors(previous => new Map(previous).set(id, receipt.code));
      }
    } catch {
      setErrors(previous => new Map(previous).set(id, 'network'));
    } finally {
      inFlight.current.delete(id);
      setSending(new Set(inFlight.current));
      if (!inFlight.current.size && refreshAfterSubmit.current) {
        refreshAfterSubmit.current = false;
        setReceipts(new Map());
        void refresh();
      }
    }
  };

  const rows = result?.ok ? searchWorkspaces(result.data.workspaces, search) : [];
  const joinWithId = <AppButton density="heroCompact" fullWidth={false} icon="lock"
    label="Join with ID" accessibilityLabel="Join with ID" onPress={() => setJoining(true)} />;
  const narrow = width < chars(61);
  return <FeatureScreen card={false} title="Workspace Lobby" action={narrow ? undefined : joinWithId}
    onBack={() => router.canGoBack() ? router.back() : router.replace('/learner/workspaces')}>
    <View style={styles.stack}>
      {narrow && <View style={styles.actions}>{joinWithId}</View>}
      {result?.ok && <View style={styles.actions}>
        <View style={styles.search}>
          <AppTextInput hideLabel density="landscapeCompact" label="Search by workspace name"
            placeholder={available < chars(48) ? 'Workspace name' : 'Search by workspace name'}
            value={search} autoCorrect={false} returnKeyType="search" onChangeText={setSearch}
            trailing={<AppIcon name="search" color="secondaryText" size={18} />} />
        </View>
        <AppButton density="heroCompact" fullWidth={false} tone="outlinePrimary" icon="sync"
          label={narrow ? '' : 'Refresh'} accessibilityLabel="Refresh" onPress={reload}
          style={narrow ? styles.iconButton : undefined} disabled={sending.size > 0 || refreshing} />
      </View>}
      {stale && <Notice text={messages[stale]} />}
      {!result && <Notice busy text="Loading public workspaces…" />}
      {result && !result.ok && <BaseCard size="small" style={styles.panel}>
        <View style={styles.row}>
          <AppIcon name="cloud" color="secondaryText" size={20} />
          <View style={styles.copy}>
            <Notice text={messages[result.code]} />
            <AccountActions code={result.code} />
          </View>
          <AppButton density="heroCompact" fullWidth={false} icon="sync" label="Retry"
            accessibilityLabel="Retry" onPress={reload} />
        </View>
      </BaseCard>}
      {result?.ok && result.data.cached &&
        <Notice text="Saved results may be outdated. Reconnect and refresh to check membership or request to join." />}
      {result?.ok && !rows.length && <Text accessibilityLiveRegion="polite" style={s.subtitle}>
        {result.data.workspaces.length ? 'No workspaces match your search.' : 'No public workspaces are available yet.'}
      </Text>}
      <View onLayout={measure} style={[s.row, { gap }]}>
        {rows.map(row => {
          const id = row.workspace_id;
          const status = receipts.get(row) ?? row.membership;
          const failure = errors.get(id);
          const label = failure ? 'Retry' : 'Request to Join';
          return <BaseCard key={id} size="small" style={[styles.panel, { width: Math.floor(itemWidth), maxWidth: '100%' }]}>
            <View style={styles.row}>
              {!narrow && <View style={ws.icon}><AppIcon name="workspace" color="accent" size={18} /></View>}
              <View style={styles.copy}>
                <View style={styles.actions}>
                  <Text accessibilityRole="header" verbatim style={ws.heading}>{row.workspace_name}</Text>
                  <Text style={[ws.badge, styles.public]}>{status === 'unknown' ? 'Saved' : 'Public'}</Text>
                </View>
                {status === 'rejected' && <Text style={s.notice}>Your mentor declined the last request.</Text>}
                {status === 'inactive' && <Text style={s.notice}>Membership inactive</Text>}
                {failure && <Notice text={messages[failure]} />}
                <AccountActions code={failure} />
              </View>
              {status === 'joined' && <AppButton density="heroCompact" fullWidth={false} tone="outlinePrimary" icon="circleCheck"
                label="Joined" accessibilityLabel="MY WORKSPACES" onPress={() => router.push('/learner/workspaces')} />}
              {status === 'pending' && <Text accessibilityLiveRegion="polite" style={styles.pending}>Pending Approval</Text>}
              {(status === 'none' || status === 'rejected' || status === 'inactive') &&
                <AppButton density="heroCompact" fullWidth={false} label={label} accessibilityLabel={label}
                  onPress={() => void submit(row)} busy={sending.has(id)} disabled={refreshing || sending.has(id)} />}
            </View>
          </BaseCard>;
        })}
      </View>
    </View>
    <JoinWorkspaceForm visible={joining} initialCode="" onClose={() => setJoining(false)} onSubmitted={() => { reload(); void session?.refresh(); }}
      onMember={() => router.replace('/learner/workspaces')} />
  </FeatureScreen>;
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  search: { flex: 1, minWidth: 0 },
  iconButton: { width: 42, paddingHorizontal: 0 },
  stack: { gap: 8 },
  panel: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 155, minWidth: 0 },
  public: { backgroundColor: Colors.goalSurface, color: Colors.goalText },
  pending: { ...ws.heading, fontSize: 13, color: Colors.achievementText, backgroundColor: Colors.achievementSurface,
    borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, textAlign: 'center', overflow: 'hidden' },
});
