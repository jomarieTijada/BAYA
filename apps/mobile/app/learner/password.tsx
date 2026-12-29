import React from 'react';
import { router,useLocalSearchParams } from 'expo-router';
import { LearnerPasswordForm,type PasswordMode } from '../../presentation/components/learner/LearnerPasswordForm';
import { FeatureScreen, TextAction } from '../../presentation/components/mentor/FeatureScreen';
export default function LearnerPassword(){
  const param=useLocalSearchParams().mode;
  const mode:PasswordMode=param==='change'||param==='setup'||param==='reset'?param:'login';
  const title={login:'LEARNER LOGIN',setup:'Set password',reset:'Reset password',change:'Change password'}[mode];
  const parent = mode === 'login' ? '/' : mode === 'reset' ? '/learner/password' : '/learner/workspaces';
  return <FeatureScreen title={title}
    subtitle={mode==='login'?'Access your lessons and learning progress.':undefined}
    footer={mode==='login'?<TextAction label="Don’t have a learner account? Create Account" onPress={()=>router.replace('/learner/setup')}/>:undefined}
    onBack={()=>router.dismissTo(parent)}><LearnerPasswordForm key={mode} mode={mode}/></FeatureScreen>;
}
