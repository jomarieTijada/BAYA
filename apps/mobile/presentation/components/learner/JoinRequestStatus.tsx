import { Text } from '../../localization/components';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { failureMessage } from '../../cloud/services';
import { type WorkspaceView } from '../../cloud/workspaceStatus';
import { WorkspaceApproval } from './WorkspaceApproval';
import { BaseCard } from '../ui/cards/BaseCard';
import { Notice } from '../mentor/FeatureScreen';
import { AppButton } from '../ui/AppButton';
import { ws } from '../mentor/WorkspaceSection';
import { AppIcon } from '../ui/AppIcon';

export function JoinRequestStatus({ view, onPendingChange, onVisibilityChange, hideJoined = false, quietEmpty = false, suppressApprovedDialog = false }: {
  view: WorkspaceView;
  onPendingChange?: (pending: boolean) => void;
  onVisibilityChange?: (visible: boolean) => void;
  hideJoined?: boolean;
  quietEmpty?: boolean;
  suppressApprovedDialog?: boolean;
}) {
  const { status, refresh, refreshing } = view;
  const result = status?.requests;
  useEffect(() => {
    if (result?.ok) onPendingChange?.(result.data.requests.some(r => r.status === 'pending'));
  }, [result, onPendingChange]);
  useEffect(() => {
    onVisibilityChange?.(!result || !result.ok || result.data.requests.some(r => !hideJoined || !result.data.approved.includes(r.request_id)));
  }, [result, onVisibilityChange, hideJoined]);
  return <>
    {(() => {
      if (!result) {
        return !quietEmpty && <Notice busy text="Checking join requests…" />;
      } else {
        if (!result.ok) {
          return !quietEmpty && <Notice text={failureMessage[result.code]} />;
        } else {
          return result.data.requests.filter(r => !hideJoined || !result.data.approved.includes(r.request_id)).map(request => <BaseCard key={request.request_id} style={ws.section}>
      <View style={ws.headingRow}><View style={ws.icon}><AppIcon name={(() => {
        if (result.data.approved.includes(request.request_id)) {
          return 'circleCheck';
        } else {
          return 'workspace';
        }
      })()} color="accent" size={26} /></View><View style={ws.headingCopy}><Text style={ws.eyebrow}>YOUR WORKSPACE</Text><Text style={ws.name} verbatim>{request.workspace_name}</Text></View></View>
      <Text accessibilityRole="header" style={ws.heading}>{(() => {
        if (request.status === 'pending') {
          return 'WAITING FOR APPROVAL';
        } else {
          if (request.status === 'rejected') {
            return 'REQUEST REJECTED';
          } else {
            if (result.data.approved.includes(request.request_id)) {
              return 'WORKSPACE MEMBER';
            } else {
              return 'MEMBERSHIP INACTIVE';
            }
          }
        }
      })()}</Text>
      <Text style={ws.description}>{(() => {
        if (request.status === 'pending') {
          return 'Your mentor hasn’t reviewed your request yet. You can keep learning.';
        } else {
          if (request.status === 'rejected') {
            return 'Ask your mentor for help. You may request again. Your learning is still saved on this device.';
          } else {
            return 'Check Workspace & Sync for your current connection.';
          }
        }
      })()}</Text>
      <View style={[ws.inset, { padding: 6, gap: 2 }]}><Text style={ws.eyebrow}>REQUEST REFERENCE</Text><Text selectable style={ws.reference} verbatim>{request.request_id}</Text></View>
    </BaseCard>);
        }
      }
    })()}
    {((result?.ok && result.data.requests.some(r => !hideJoined || !result.data.approved.includes(r.request_id))) || (!quietEmpty && result && !result.ok)) && <AppButton label={(() => {
      if (refreshing) {
        return 'REFRESHING…';
      } else {
        return 'REFRESH';
      }
    })()} accessibilityLabel="Refresh workspace status" icon="sync" iconPosition="leading" tone="outlinePrimary" compact fullWidth={false} density="compact" labelStyle={{ fontSize: 12 }} style={{ alignSelf: 'center', height: 32, minHeight: 32, paddingVertical: 2 }} disabled={refreshing} onPress={() => { void refresh(); }} />}
    {!suppressApprovedDialog && <WorkspaceApproval status={status} />}
  </>;
}
