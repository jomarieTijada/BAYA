import {CoinIcon} from './CoinIcon';
import React,{useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {RewardGuide} from './RewardGuide';
import {AppIcon} from '../../ui/AppIcon';
import {useLocalization} from '../../../localization/LocalizationProvider';
import {achievementCatalog} from '../../../../content/achievements/achievementCatalog';
import {approvedCurriculum} from '../../../../content/approvedCurriculum';
import {findCheckpoint,questionPlacements} from '../../../../content/characterActivities/checkpoints';
import type {LedgerRow,Wallet} from '../../../../application/rewards/wallet';

export function entryLabel(row:LedgerRow,tl:boolean) {
 const lang=tl?'tl':'en';
 if(row.source_id==='wallet:opening') return tl?'Panimulang barya':'Starting coins';
 const activity=row.policy_version===2 ? row.checkpoint_id : row.source_id;
 switch(row.kind){
 case 'achievement':return achievementCatalog.find(a=>a.id===row.source_id)?.title[lang]??row.source_id;
 case 'topic':return approvedCurriculum.flatMap(m=>m.topics).find(t=>t.id===activity)?.title??row.source_id;
 case 'module':return approvedCurriculum.find(m=>m.id===row.source_id)?.title??row.source_id;
 case 'checkpoint':return findCheckpoint(activity??row.source_id)?.title[lang]??row.source_id;
 case 'hint':return (tl?'Pahiwatig':'Hint')+' · '+(findCheckpoint(row.checkpoint_id??'')?.title[lang]??'');
 default:return (row.kind==='writing'?(tl?'Pagsulat':'Writing'):(tl?'Pagtutugma':'Matching'))+' · '+(questionPlacements.find(p=>p.questionId===row.source_id)?.question.prompt??row.source_id);
 }
}
export function WalletButton({wallet}:{wallet:Wallet|null}){
 const [open,setOpen]=useState(false);
 const tl=useLocalization().language==='tl',title=tl?'Iyong mga barya':'Your coins';
 return <><Pressable testID="star-wallet-button" accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityHint={tl?'Buksan ang gabay sa gantimpala':'Open the reward guide'} accessibilityLabel={title+' · '+(wallet?.balance??'…')+(tl?' barya':' coins')+' · '+(wallet?.stars??'…')+(tl?' bituin':wallet?.stars===1?' star':' stars')} onPress={()=>setOpen(true)} style={{flexDirection:'row',alignItems:'center',gap:4,borderRadius:20,backgroundColor:'#FFF1BD',paddingHorizontal:12,paddingVertical:7}}>
 <Text style={{fontWeight:'800',color:'#764800'}}>★ {wallet?.stars??'…'}  </Text><CoinIcon/><Text>{wallet?.balance??'…'}</Text><AppIcon name="help" size={16} color="primaryText" /></Pressable>
 <RewardGuide visible={open} onDismiss={()=>setOpen(false)}>
 {wallet?<View style={{gap:8}}><Text style={{fontSize:22,fontWeight:'800',color:'#855000'}}>{tl?'Magagamit':'Available'} · {wallet.balance}</Text>
 <Text>{tl?'Kabuuang nakuha':'Lifetime earned'} +{wallet.earned}   ·   {tl?'Ginamit':'Spent'} −{wallet.spent}</Text>
 <Text style={{fontWeight:'700'}}>{tl?'Mga huling transaksiyon':'Recent transactions'}</Text>
 {wallet.rows.slice(0,30).map(r=><View key={r.id} style={{flexDirection:'row',gap:8,justifyContent:'space-between'}}><Text style={{flex:1}}>{entryLabel(r,tl)}</Text><Text>{r.amount>0?'+':''}{r.amount}</Text><CoinIcon size={15}/></View>)}</View>:<Text>{tl?'Hindi pa mabasa ang pitaka.':'Wallet data is unavailable.'}</Text>}</RewardGuide></>;
}
