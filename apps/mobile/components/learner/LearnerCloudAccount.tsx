import { openLearnerSettings } from './settings/LearnerSettingsOverlay';
import { Text } from '../../localization/components';
import { useBayaToast } from '../ui/BayaNotifications';
import React, { useCallback, useState } from 'react';
import { router } from 'expo-router';

import { useCloudServices, failureMessage, type Challenge } from '../../modules/cloud/services';
import { useCloudRead } from '../../modules/progress/useCloudRead';
import { useOperation } from '../../modules/cloud/useOperation';
import { emailError } from '../../modules/cloud/validation';
import { AppTextInput } from '../ui/AppTextInput';
import { AppButton } from '../ui/AppButton';
import { FeatureScreen, Notice, TextAction, s } from '../mentor/FeatureScreen';

export function LearnerCloudAccount({ children }: React.PropsWithChildren) {
  const toast = useBayaToast();
  const [resendAt,setResendAt] = useState(0);
  const {learnerAuth} = useCloudServices();
  const op = useOperation();
  const [linkEmail,setLinkEmail] = useState(false);
  const [email,setEmail] = useState('');
  const [code,setCode] = useState('');
  const [challenge,setChallenge] = useState<Challenge>();
  const [error,setError] = useState<string>();
  const {result,refresh} = useCloudRead(useCallback(() => {
    if (learnerAuth) {
      return learnerAuth.session();
    } else {
      return Promise.resolve({ok:false as const,code:'unavailable' as const});
    }
  },[learnerAuth]));
  if (result?.ok && result.data && !linkEmail) {
    if (children) return <>{children}</>;
    return <FeatureScreen title="Learner Account" subtitle={result.data.email || undefined} onBack={() => router.replace('/learner/settings')}>
      {result.data.publicId && <><Text style={s.notice}>BAYA Learner ID</Text>
      <Text selectable verbatim style={{fontSize:14,textAlign:'center'}}>{result.data.publicId}</Text></>}
      {!result.data.email && <TextAction label="Link an email" onPress={() => setLinkEmail(true)} />}
      <AppButton compact density="compact" style={{ minHeight: 36, height: 36, paddingVertical: 4 }} labelStyle={{ fontSize: 13 }} label="MY WORKSPACES" accessibilityLabel="My workspaces" onPress={() => router.push('/learner/workspaces')} />
      <TextAction label="Account settings" onPress={() => openLearnerSettings()} />
      <Notice text={op.message} busy={op.busy} />
    </FeatureScreen>;
  }
  return <FeatureScreen title="Learner Account" onBack={() => router.replace('/learner/home')}>
    {(() => {
      if (!result) {
        return <Notice busy text="Checking your learner account…" />;
      } else {
        if (!result.ok) {
          return <><Notice text={failureMessage[result.code]} />{learnerAuth && <TextAction label="Clear learner sign-in" disabled={op.busy} onPress={() => {void op.run(() => learnerAuth.signOut(),refresh);}} />}<Notice text={op.message} busy={op.busy} /><TextAction label="Retry account" onPress={refresh} /><TextAction label="Return to learner profile" onPress={() => router.replace('/learner/home')} /></>;
        } else {
          return <>
      {!linkEmail ? <>
        <AppButton compact density="compact" label="My workspaces" accessibilityLabel="My workspaces" onPress={() => router.push('/learner/workspaces')} />
        <TextAction label="Recover existing profile" onPress={() => router.push('/learner/recovery')} />
        <TextAction label="Set password" onPress={() => router.push('/learner/password?mode=setup')} />
      </> : <>
      <AppTextInput density="landscapeCompact" label="LEARNER EMAIL" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} editable={!op.busy && !challenge} error={(() => {
        if (!challenge) {
          return error;
        } else {
          return undefined;
        }
      })()} />
      {challenge && <AppTextInput density="landscapeCompact" label="VERIFICATION CODE" autoComplete="one-time-code" keyboardType="number-pad" value={code} onChangeText={setCode} editable={!op.busy} error={error} />}
      <Notice busy={op.busy} text={op.message} />
      <AppButton compact density="compact" style={{ minHeight: 36, height: 36, paddingVertical: 4 }} labelStyle={{ fontSize: 13 }} label={(() => {
        if (challenge) {
          return 'VERIFY EMAIL';
        } else {
          return 'SEND CODE';
        }
      })()} accessibilityLabel={(() => {
        if (challenge) {
          return 'Verify learner email';
        } else {
          return 'Send learner code';
        }
      })()} disabled={op.busy} onPress={() => {
        let issue;
        if (challenge) {
          if (!code.trim()) {
            issue = 'Enter the code from your email.';
          } else {
            issue = undefined;
          }
        } else {
          issue = emailError(email);
        } setError(issue); if(issue) return;
        if(challenge) void op.run(() => learnerAuth!.verify(challenge.id,code.trim()),() => {toast('Learner account verified.');setCode('');setChallenge(undefined);if (children) refresh(); else router.replace('/learner/workspaces');});
        else void op.run(() => learnerAuth!.request(email),next=>{setChallenge(next);setResendAt(Date.now()+60000);toast('Verification code requested. Check your email.');});
      }} />
      {challenge && <><TextAction label="Resend learner code" disabled={op.busy} onPress={() => {if(Date.now()<resendAt){op.setMessage('Please wait one minute before requesting another code.');return;}void op.run(() => learnerAuth!.request(challenge.email),next => {setChallenge(next);setCode('');setResendAt(Date.now()+60000);toast('Verification code requested. Check your email.');});}} /><TextAction label="Use another email" disabled={op.busy} onPress={() => {setChallenge(undefined);setCode('');setError(undefined);}} /></>}
      <TextAction label="Back" onPress={() => {setLinkEmail(false);setChallenge(undefined);setCode('');setError(undefined);}} />
      </>}
    </>;
        }
      }
    })()}
  </FeatureScreen>;
}
