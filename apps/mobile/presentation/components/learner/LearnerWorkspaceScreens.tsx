import { useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import { secureId } from '../../../application/secureId';
import { Text } from '../../localization/components';
import { useWorkspaceStatus } from '../../cloud/workspaceStatus';
import { JoinRequestStatus } from './JoinRequestStatus';
import React, { useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import {
  type JoinedWorkspace,
  useCloudServices,
  failureMessage,
} from '../../cloud/services';
import { useOperation } from '../../cloud/useOperation';
import { codeError, normalizeCode } from '../../../application/cloud/validation';
import { AppTextInput } from '../ui/AppTextInput';
import { AppButton } from '../ui/AppButton';
import { FeatureScreen, Notice, TextAction, s } from '../mentor/FeatureScreen';
import { BaseCard } from '../ui/cards/BaseCard';
import { useBayaToast } from '../ui/BayaNotifications';
import { BayaDialog } from '../ui/BayaDialog';
const joinMessages = {
  ...failureMessage,
  network: "Can't connect right now. Please try again.",
  offline: "Can't connect right now. Please try again.",
  unavailable: 'Joining is not ready yet. Ask your mentor for help. You can keep learning.',
  invalid_code: 'Workspace not found. Check the code and try again.',
  not_found: 'Workspace not found. Check the code and try again.',
};
export function LearnerJoinWorkspaceScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return <Redirect href={(() => {
    if (typeof code === 'string') {
      return { pathname: '/learner/workspaces', params: { code } };
    } else {
      return '/learner/workspaces';
    }
  })()} />;
}
export function JoinWorkspaceForm({ visible, onClose, onSubmitted, initialCode, onMember }: {
  onMember?: () => void; visible: boolean; onClose: () => void; onSubmitted: () => void; initialCode: string;
}) {
  const { compact } = useLayoutMetrics();
  const services = useCloudServices();
  const op = useOperation(joinMessages);
  const [code, setCode] = useState(initialCode);
  const operation=useRef<{code:string;id:string} | null>(null);
  const [error, setError] = useState<string>();
  const [confirmation, setConfirmation] = useState<'sent' | 'pending' | 'member'>();
  const close = () => { if (!op.busy) { operation.current=null;setConfirmation(undefined); onClose(); } };
  const submit = () => {
      const issue = codeError(code, services.policy); setError(issue); if (issue) return;
      void op.run(() => {
        if (services.workspaces.requestJoin) {
          const normalized=normalizeCode(code);
          if(operation.current?.code!==normalized) operation.current={code:normalized,id:secureId()};
          return services.workspaces.requestJoin(normalized,operation.current.id);
        } else {
          return Promise.resolve({ ok: false as const, code: 'unavailable' as const });
        }
      }, result => {
        setConfirmation((() => {
          if (result.kind === 'already_member') {
            return 'member';
          } else {
            if (result.kind === 'already_pending') {
              return 'pending';
            } else {
              return 'sent';
            }
          }
        })());
        setCode(''); onSubmitted();
      });
  };
  return <BayaDialog visible={visible} variant={(() => {
    if (!confirmation) {
      return 'form';
    } else {
      if (confirmation === 'member') {
        return 'success';
      } else {
        return 'information';
      }
    }
  })()} icon="workspace"
    title={(() => {
      if (!confirmation) {
        return 'JOIN WORKSPACE';
      } else {
        if (confirmation === 'member') {
          return 'WORKSPACE JOINED!';
        } else {
          if (confirmation === 'pending') {
            return 'WAITING FOR APPROVAL';
          } else {
            return 'JOIN REQUEST SENT!';
          }
        }
      }
    })()}
    description={(() => {
      if (!confirmation) {
        return 'Enter the workspace code given by your mentor.';
      } else {
        if (confirmation === 'member') {
          return 'You are now connected to your mentor’s workspace.';
        } else {
          return 'Your mentor will review your request.';
        }
      }
    })()}
    detail={(() => {
      if (confirmation) {
        if (confirmation === 'member') {
          return 'Your workspace is available in My Workspaces.';
        } else {
          return 'You can keep learning while you wait.';
        }
      } else {
        return undefined;
      }
    })()}
    closeLabel={(() => {
      if (!confirmation) {
        return 'Close join workspace';
      } else {
        return undefined;
      }
    })()} onDismiss={close}
    secondaryAction={confirmation ? {
      label: 'Join another workspace',
      onPress: () => { operation.current = null; setConfirmation(undefined); },
    } : undefined}
    primaryAction={(() => {
      if (confirmation) {
        return { label: (() => {
      if (confirmation === 'member') {
        return 'MY WORKSPACES';
      } else {
        return 'CONTINUE LEARNING';
      }
    })(), onPress: () => { close(); if (confirmation === 'member') onMember?.(); else router.replace('/learner/home'); } };
      } else {
        return { label: 'JOIN WORKSPACE', loading: op.busy, onPress: submit };
      }
    })()}>
    {!confirmation && <View style={{ gap: 10 }}>
      <AppTextInput density={(() => {
        if (compact) {
          return 'compact';
        } else {
          return 'form';
        }
      })()} label="WORKSPACE CODE" required placeholder="Code from your mentor" autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={submit} value={code} onChangeText={value => { setCode(value); setError(undefined); op.setMessage(''); }} error={error} editable={!op.busy} />
      {op.message === joinMessages.learner_login_required && <>
        <TextAction label="Set password" onPress={()=>{onClose();router.push('/learner/password?mode=setup');}} />
        <TextAction label="Sign in" onPress={()=>{onClose();router.push('/learner/password?reauthenticate=1');}} />
      </>}
      <Notice busy={op.busy} text={(() => {
        if (op.busy) {
          return 'Sending your request…';
        } else {
          return op.message;
        }
      })()} />
    </View>}
  </BayaDialog>;
}
export function LearnerMembershipScreen() {
  const { workspaces } = useCloudServices();
  const params = useLocalSearchParams<{ code?: string }>();
  const [joining, setJoining] = useState(false);
  const [selected, setSelected] = useState<JoinedWorkspace>();
  const [pending, setPending] = useState(false);
  const view = useWorkspaceStatus();
  const result = view.status?.memberships;
  const { refresh } = view;
  const leave = useOperation();
  const toast = useBayaToast();
  const updated = () => { void refresh(); };
  const cancel = () => { if (!leave.busy) setSelected(undefined); };
  const confirm = () => {
    if (!selected) return;
    void leave.run(() => workspaces.leave(selected.membership), () => {
      setSelected(undefined);
      toast('You left the workspace.');
      updated();
    });
  };
  return (
    <FeatureScreen card={false} title="MY WORKSPACES" onBack={() => router.replace('/learner/home')}>
      <View style={[s.row, { gap: 8 }]}>
        <AppButton density="heroCompact" fullWidth={false} label="Explore Workspaces"
          accessibilityLabel="Explore Workspaces" icon="search" onPress={() => router.push('/learner/workspaces/lobby')} />
        <AppButton density="heroCompact" fullWidth={false} tone="outlinePrimary" label="JOIN WORKSPACE"
          accessibilityLabel="Join workspace" icon="add" onPress={() => setJoining(true)} />
      </View>
      {!result && <Notice busy text="Checking your workspaces…" />}
      {result && !result.ok && <>
        <Notice text={failureMessage[result.code]} />
        {result.code === 'learner_login_required' && <TextAction label="Recover existing profile" onPress={() => router.push('/learner/recovery')} />}
        <AppButton density="heroCompact" fullWidth={false} label="TRY AGAIN" accessibilityLabel="Retry memberships" onPress={refresh} />
      </>}
      {result?.ok && result.data.length === 0 && !pending &&
        <Text style={s.notice}>Explore a public workspace or enter your mentor’s workspace ID.</Text>}
      {result?.ok && result.data.map(item => {
        const { workspace, membership } = item;
        const status = workspace.status !== 'active' ? 'Workspace inactive' :
          membership.is_active ? 'Joined' : 'Membership inactive';
        return <BaseCard key={membership.membership_id} size="small" style={{ padding: 10, borderRadius: 14 }}>
          <View style={[s.row, { gap: 8, alignItems: 'center' }]}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170 }}>
              <Text style={[s.title, { fontSize: 16 }]} verbatim>{workspace.workspace_name}</Text>
              <View style={[s.row, { gap: 10 }]}>
                <Text selectable style={s.subtitle} verbatim>{workspace.workspace_code}</Text>
                <Text style={s.notice}>{status}</Text>
              </View>
            </View>
            {membership.is_active && <AppButton density="heroCompact" fullWidth={false}
              tone="outlinePrimary" label="Leave Workspace" accessibilityLabel="Leave Workspace"
              onPress={() => { leave.setMessage(''); setSelected(item); }} />}
          </View>
        </BaseCard>;
      })}
      <JoinRequestStatus hideJoined view={view} onPendingChange={setPending}
        suppressApprovedDialog={joining || !!selected} />
      <JoinWorkspaceForm visible={joining} onClose={() => setJoining(false)}
        initialCode={typeof params.code === 'string' ? params.code : ''} onSubmitted={updated} />
      {selected && <BayaDialog visible title="Leave this workspace?" variant="confirmation" icon="workspace"
        description="Your progress stays saved. Your other workspaces won’t change."
        detail={leave.message || undefined} onDismiss={cancel}
        primaryAction={{ label: 'Leave Workspace', loading: leave.busy, onPress: confirm }}
        secondaryAction={{ label: 'Cancel', onPress: cancel }}>
        <Text style={[s.title, { fontSize: 16 }]} verbatim>{selected.workspace.workspace_name}</Text>
        <Text style={s.subtitle} verbatim>{selected.workspace.workspace_code}</Text>
      </BayaDialog>}
    </FeatureScreen>
  );
}
