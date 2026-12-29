import { hasEnteredLearnerAccount, rememberEntry } from '../../application/cloud/learnerEntry';
import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from '../../presentation/localization/components';
import { AppTextInput } from '../../presentation/components/ui/AppTextInput';
import { AppButton } from '../../presentation/components/ui/AppButton';
import { FeatureScreen, Notice, TextAction, s } from '../../presentation/components/mentor/FeatureScreen';
import { useCloudServices } from '../../presentation/cloud/services';
import { useOperation } from '../../presentation/cloud/useOperation';

export default function LearnerRecovery() {
  const create = useLocalSearchParams().mode === 'create';
  const {learnerAuth} = useCloudServices();
  const op = useOperation();
  const [emailMode,setEmailMode]=useState(false);
  const [manual,setManual] = useState(typeof document === 'undefined');
  const [sent,setSent]=useState(false);
  const [email,setEmail]=useState('');
  const [id,setId] = useState('');
  const [secret,setSecret] = useState('');
  const [showSecret,setShowSecret] = useState(false);
  const [card,setCard] = useState<{public_id:string;secret:string}>();
  const {width,height} = useWindowDimensions();
  const landscape = width >= 580 && width > height;
  async function openRecoveredProfile(id: string) {
    await rememberEntry('learner', id);
    router.replace('/learner/home');
  }
  function openSavedCard() {
    if (typeof document === 'undefined' || !learnerAuth?.recoverCard) return;
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.txt,text/plain';
    picker.onchange = async () => {
      const file = picker.files?.[0];
      if (!file) return;
      try {
        const match = file.size <= 1024 && /^\s*(BAYA-[A-F0-9]{12})\s+([0-9a-f]{64})\s*$/i.exec(await file.text());
        if (!match) {op.setMessage('Choose the recovery card saved by BAYA.');return;}
        await op.run(() => learnerAuth.recoverCard!(match[1],match[2]),openRecoveredProfile);
      } catch {op.setMessage('Choose the recovery card saved by BAYA.');}
    };
    picker.click();
  }
  return <FeatureScreen title={create ? 'Your recovery card' : 'Recover existing profile'}
    subtitle={create ? 'With a trusted adult, enable backup of lesson and handwriting results. Save the new code privately. It replaces your previous code.' : undefined}
    onBack={() => router.dismissTo(hasEnteredLearnerAccount() ? '/learner/workspaces' : '/learner/password')}>
    {create ? card ? <>
      <Text selectable verbatim style={s.notice}>{card.public_id}</Text>
      <AppButton compact density="compact" accessibilityLabel="Show or hide private code" label={showSecret ? 'Hide code' : 'Show private code'} onPress={() => setShowSecret(!showSecret)} />
      {showSecret && <Text selectable verbatim style={s.notice}>{card.secret}</Text>}
      {typeof document !== 'undefined' && <AppButton compact density="compact" label="Save private recovery card" accessibilityLabel="Save private recovery card" onPress={() => {
        const url=URL.createObjectURL(new Blob([card.public_id+'\n'+card.secret+'\n'],{type:'text/plain'}));
        const a=document.createElement('a');a.href=url;a.download='BAYA-private-recovery-card.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }} />}
      <AppButton compact density="compact" accessibilityLabel="Done" label="Done" onPress={() => router.replace('/learner/workspaces')} />
    </> : <AppButton compact density="compact" accessibilityLabel="Create recovery card" label="Create recovery card" disabled={op.busy || !learnerAuth?.issueCard} onPress={() => void op.run(() => learnerAuth!.issueCard!(),setCard)} />
    : emailMode ? <>
      <AppTextInput density="landscapeCompact" label="Email" value={email} editable={!sent} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      {sent && <AppTextInput density="landscapeCompact" label="Verification code" value={secret} onChangeText={setSecret} secureTextEntry />}
      <AppButton compact density="compact" accessibilityLabel="Verify email recovery" label={sent?'Recover profile':'Send verification code'} disabled={op.busy || !learnerAuth?.startEmailRecovery || !learnerAuth?.finishEmailRecovery}
        onPress={()=>{if(sent)void op.run(()=>learnerAuth!.finishEmailRecovery!(email,secret),openRecoveredProfile);
          else void op.run(()=>learnerAuth!.startEmailRecovery!(email),()=>setSent(true));}} />
      <TextAction label="Use recovery card" onPress={()=>{setSecret('');setSent(false);setEmailMode(false)}} />
    </> : <>
      {!manual && <>
        <AppButton compact density="compact" label="Open saved recovery card" accessibilityLabel="Open saved recovery card" disabled={op.busy} onPress={openSavedCard} />
        <TextAction label="Enter card details" onPress={() => setManual(true)} />
      </>}
      {manual && <>
      <View style={{flexDirection:landscape?'row':'column',gap:8}}>
      <View style={landscape ? {flex:1,minWidth:0} : undefined}><AppTextInput density="landscapeCompact" label="Card ID" value={id} onChangeText={setId} autoCapitalize="characters" /></View>
      <View style={landscape ? {flex:1,minWidth:0} : undefined}><AppTextInput density="landscapeCompact" label="Private recovery code" secureTextEntry value={secret} onChangeText={setSecret} autoCapitalize="none" autoCorrect={false} /></View></View>
      <AppButton compact density="compact" accessibilityLabel="Recover profile" label="Recover profile" disabled={op.busy || !learnerAuth?.recoverCard || !id.trim() || !secret.trim()}
        onPress={() => void op.run(() => learnerAuth!.recoverCard!(id,secret),id => {setSecret('');return openRecoveredProfile(id);})} />
      </>}
      <TextAction label="Recover with verified email" onPress={()=>{setSecret('');setEmailMode(true)}} />
    </>}
    <Notice busy={op.busy} text={op.message} />
  </FeatureScreen>;
}
