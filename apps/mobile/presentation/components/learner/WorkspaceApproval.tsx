import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { LaunchReadyContext } from '../../offline/launchReady';
import { useOrientationBlocked } from '../layout/OrientationVisibility';
import { acknowledgeApproval, nextApproval, type WorkspaceStatus } from '../../../application/cloud/workspaceStatus';
import { BayaDialog } from '../ui/BayaDialog';

export function WorkspaceApproval({ status }: { status?: WorkspaceStatus }) {
  const ready = useContext(LaunchReadyContext);
  const blocked = useOrientationBlocked();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  // A native modal can cover the launch or rotation UI even when its screen is hidden.
  if (!ready || blocked || !focused) return null;
  return <ApprovalDialog status={status} />;
}

function ApprovalDialog({ status }: { status?: WorkspaceStatus }) {
  const [id, setId] = useState<string>();
  const approved = status?.requests.ok ? status.requests.data.approved : undefined;
  useEffect(() => {
    if (!approved?.length || (id && approved.includes(id))) return;
    let live = true;
    void nextApproval(approved).then(next => { if (live) setId(next); });
    return () => { live = false; };
  }, [approved, id]);
  const dismiss = () => {
    if (id) void acknowledgeApproval(id);
    setId(undefined);
  };
  if (!id || !approved?.includes(id)) return null;
  return <BayaDialog visible variant="success" title="WORKSPACE JOINED!"
    description="You are now connected to your mentor’s workspace."
    detail="When you’re online, the app automatically syncs the progress you can share with your mentor." onDismiss={dismiss}
    primaryAction={{ label: 'CONTINUE', onPress: dismiss }} />;
}
