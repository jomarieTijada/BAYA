import { leaveSession } from '../../../application/cloud/learnerEntry';
import { openLearnerSettings } from './settings/LearnerSettingsOverlay';
import React, { useState } from 'react';
import { router } from 'expo-router';
import { useCloudServices } from '../../cloud/services';
import { useOperation } from '../../cloud/useOperation';
import { BayaActionMenu, type MenuGroup } from '../ui/BayaActionMenu';
import { AppButton } from '../ui/AppButton';
import { BayaDialog } from '../ui/BayaDialog';

export function LearnerActionMenu({ logoutOnly, groups = [] }: { logoutOnly?: boolean; groups?: MenuGroup[] }) {
  const services = useCloudServices();
  const op = useOperation();
  const [confirm, setConfirm] = useState(false);
  const ask = () => { op.setMessage(''); setConfirm(true); };
  return <>
    {logoutOnly ? <AppButton label="Log Out" accessibilityLabel="Log Out" compact tone="outlinePrimary"
      disabled={op.busy} onPress={ask} /> : <BayaActionMenu label="Settings" groups={[...groups, { label: 'Settings', actions: [
      { label: 'Language & BAYA Story', icon: 'settings', onPress: () => openLearnerSettings() },
    ] }, { label: 'Session', actions: [
      { label: 'Log Out', icon: 'arrowRight', onPress: ask },
    ] }]} />}
    <BayaDialog visible={confirm} title="Leave your learner session?"
      description="Your learning progress stays saved on this device."
      detail={op.message || 'Learner accounts will be signed out. Device-only learners return to the start screen with workspace access saved on this device.'}
      onDismiss={() => { if (!op.busy) setConfirm(false); }}
      primaryAction={{ label: 'YES, LOG OUT', loading: op.busy, onPress: () => {
        void op.run(() => leaveSession('learner', services), () => { setConfirm(false); router.dismissAll(); router.replace('/'); });
      } }}
      secondaryAction={{ label: 'CANCEL', onPress: () => setConfirm(false) }} />
  </>;
}
