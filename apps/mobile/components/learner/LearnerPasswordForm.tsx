import { AccountFeedbackDialog } from '../ui/AccountFeedbackDialog';
import type { FailureCode } from '../../modules/cloud/services';
import { rememberEntry } from '../../modules/cloud/learnerEntry';
import React, { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { localLearnerService } from '../../database/services/localLearnerService';
import { useCloudServices, failureMessage } from '../../modules/cloud/services';
import { AppTextInput } from '../ui/AppTextInput';
import { PasswordField } from '../mentor/PasswordField';
import { AppButton } from '../ui/AppButton';
import { TextAction, Notice, s } from '../mentor/FeatureScreen';

export type PasswordMode = 'create'|'setup'|'change'|'login'|'reset';
export function LearnerPasswordForm({mode}:{mode:PasswordMode}) {
  const {width}=useWindowDimensions();
  const {learnerAuth}=useCloudServices();
  const [name,setName]=useState('');
  const [code,setCode]=useState('');
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [proof,setProof]=useState('');
  const [current,setCurrent]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [accountError,setAccountError]=useState<FailureCode>();
  const lock=useRef(false);
  const [saved,setSaved]=useState<string|null>(null);
  const [ready,setReady]=useState(mode!=='create');
  useEffect(()=>{
    if(mode!=='create')return;
    let active=true;
    void localLearnerService.pendingRegistration().then(profile=>{
      if(active && profile){setSaved(profile.profile_id);setName(profile.display_name);}
    }).catch(()=>{}).finally(()=>{if(active)setReady(true);});
    return ()=>{active=false;};
  },[mode]);
  async function submit() {
    if(lock.current)return;
    if(mode==='create'&&!name.trim()){setMessage('Please enter your name.');return;}
    if(mode!=='login' && (password.length<8 || password!==confirm)){
      setMessage(password.length<8?'Use at least 8 characters.':'The passwords must match.');return;
    }
    if(mode==='login' && !/^[a-z][a-z0-9_]{2,23}$/i.test(code.trim())){setMessage('Check your username and password.');return;}
    if(mode==='create' && !/^[a-z][a-z0-9_]{2,23}$/i.test(code.trim())){
      setMessage('Use 3 to 24 letters, numbers, or underscores. Start with a letter.');return;
    }
    lock.current=true;setBusy(true);setMessage('');
    try {
      let localId=saved;
      if(mode==='create' && !localId){
        const profile=await localLearnerService.saveProfile(name.trim(),'',undefined,true,true);
        localId=profile.profile_id;setSaved(localId);
      }
      const result=mode==='login'?await learnerAuth?.loginPassword?.(code,password):
        mode==='reset'?await learnerAuth?.resetPassword?.(code,password,proof.trim()):
        await learnerAuth?.setPassword?.(password,current || undefined,mode==='create'?code.trim():undefined);
      if (!result?.ok) {
        const reason = result?.code ?? 'unavailable';
        if (mode === 'login' || mode === 'create') setAccountError(reason);
        else setMessage(failureMessage[reason]);
        return;
      }
      const accountId = mode === 'login' ? result.data : mode === 'create' ? localId : null;
      if (typeof accountId === 'string') {
        await localLearnerService.finishRegistration(accountId);
        await rememberEntry('learner', accountId);
      }
      setPassword('');setConfirm('');setCurrent('');setProof('');
      router.replace(mode === 'reset' ? '/learner/password' : '/learner/home');
    } catch {setMessage('Could not save your profile. Please try again.');}
    finally{lock.current=false;setBusy(false);}
  }
  const register = mode === 'create';
  const login = mode === 'login';
  const fieldRow = register && width >= 600 ? s.row : { gap: 8 };
  const label = { create: 'CREATE ACCOUNT', login: 'LOG IN', reset: 'Reset password', change: 'Change password', setup: 'Set password' }[mode];
  const usernameField = (
    <AppTextInput density="landscapeCompact" label="USERNAME" required placeholder="e.g. maya_01"
      value={code} onChangeText={setCode} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
  );
  return <>
    {register && <View style={fieldRow}>
      <View style={s.field}><AppTextInput density="landscapeCompact" label="FULL NAME" required placeholder="e.g. Maria Santos"
        value={name} editable={!saved && !busy && ready} onChangeText={setName} autoCapitalize="words" autoComplete="name" /></View>
      <View style={s.field}>{usernameField}</View>
    </View>}
    {login && usernameField}
    {mode==='reset' && <>
      <AppTextInput density="landscapeCompact" label="BAYA Learner ID" value={code} onChangeText={setCode} autoCorrect={false} />
      <AppTextInput density="landscapeCompact" label="Private recovery code" value={proof} onChangeText={setProof} secureTextEntry />
    </>}
    {mode==='change' && <AppTextInput density="landscapeCompact" label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />}
    <View style={fieldRow}>
      <View style={s.field}><PasswordField label={login || register ? 'PASSWORD' : 'Create password'} value={password} onChangeText={setPassword}
        disabled={busy} newPassword={!login}
        labelAction={login && <TextAction label="Forgot Password?" onPress={()=>router.push('/learner/password?mode=reset')} />} /></View>
      {!login && <View style={s.field}><PasswordField label="CONFIRM PASSWORD" value={confirm} onChangeText={setConfirm} disabled={busy} /></View>}
    </View>
    {accountError && <AccountFeedbackDialog code={accountError} learner
      onDismiss={() => setAccountError(undefined)}
      onSwitch={toLogin => { setAccountError(undefined); router.replace(toLogin ? '/learner/password' : '/learner/setup'); }} />}
    <Notice busy={busy} text={message} />
    <AppButton compact density="heroCompact" style={s.action} icon="arrowRight" label={busy?'PLEASE WAIT…':label}
      accessibilityLabel={label} disabled={busy || !ready} onPress={()=>void submit()} />
    {register && <TextAction label="Already have a learner account? Log in" disabled={busy} onPress={()=>router.replace('/learner/password')} />}
  </>;
}
