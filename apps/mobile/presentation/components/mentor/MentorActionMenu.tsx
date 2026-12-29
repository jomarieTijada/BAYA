import { leaveSession } from '../../../application/cloud/learnerEntry';
import React, { useState } from 'react';
import { router } from 'expo-router';
import { useCloudServices } from '../../cloud/services';
import { useOperation } from '../../cloud/useOperation';
import { BayaActionMenu, type MenuGroup } from '../ui/BayaActionMenu';
import { AppButton } from '../ui/AppButton';
import { BayaDialog } from '../ui/BayaDialog';

export function MentorActionMenu({ logoutOnly, groups = [], label = 'Settings' }: { logoutOnly?: boolean; groups?: MenuGroup[]; label?: string }) {
  const services = useCloudServices();
  const op = useOperation();
  const [confirm, setConfirm] = useState(false);
  const ask = () => { op.setMessage(''); setConfirm(true); };
  return <>
    {logoutOnly ? <AppButton label="Log Out" accessibilityLabel="Log Out" compact tone="outlinePrimary"
      disabled={!services.auth.signOut || op.busy} onPress={ask} /> : <BayaActionMenu label={label} groups={[...groups, { label: 'Account', actions: [
      { label: 'Profile', icon: 'profile', onPress: () => router.push('/mentor/profile') },
      { label: 'Settings', icon: 'settings', onPress: () => router.push('/mentor/settings') },
      { label: 'Log Out', icon: 'arrowRight', disabled: !services.auth.signOut || op.busy, onPress: ask },
    ] }]} />}
    <BayaDialog visible={confirm} title="Log out of BAYA?" description="You can log in again to manage your workspaces."
      detail={op.message || 'Learning progress saved on this device stays here when you log out.'}
      onDismiss={() => { if (!op.busy) setConfirm(false); }}
      primaryAction={{ label: 'YES, LOG OUT', loading: op.busy, disabled: !services.auth.signOut, onPress: () => {
        if (!services.auth.signOut) return;
        void op.run(() => leaveSession('mentor', services), () => { setConfirm(false); router.replace('/mentor'); });
      } }}
      secondaryAction={{ label: 'CANCEL', onPress: () => setConfirm(false) }} />
  </>;
}
