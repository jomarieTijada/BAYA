import React,{useCallback,useState} from 'react';
import {router,useFocusEffect} from 'expo-router';
import {View} from 'react-native';
import {ProgressPage,p} from '../../components/progress/ProgressPage';
import {WalletButton} from '../../components/learner/rewards/WalletButton';
import {Text} from '../../localization/components';
import {localLearnerService} from '../../database/services/localLearnerService';
import {readWallet,type Wallet} from '../../modules/rewards/wallet';

export default function LearnerProfileRoute() {
  const [profile,setProfile]=useState<{name:string;wallet:Wallet}|null>(null);
  const [error,setError]=useState(false);
  useFocusEffect(useCallback(()=>{
    let live=true;
    setProfile(null);setError(false);
    async function load() {
      const owner=await localLearnerService.getActiveLearner();
      if(!owner) throw Error('Missing learner');
      const wallet=await readWallet(owner.profile_id);
      if(live) setProfile({name:owner.display_name,wallet});
    }
    void load().catch(()=>{if(live)setError(true);});
    return ()=>{live=false;};
  },[]));
  return <ProgressPage title="Profile" onBack={()=>router.dismissTo('/learner/home')}>
    {profile ? <View style={p.card}><Text verbatim style={p.name}>{profile.name}</Text>
      <WalletButton wallet={profile.wallet}/></View> : <Text>{error?'Wallet unavailable.':'Loading…'}</Text>}
  </ProgressPage>;
}
