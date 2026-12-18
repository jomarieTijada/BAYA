import {metalName} from '../../../content/achievements/tiers';
import {useEffect, useRef} from 'react';
import {usePathname} from 'expo-router';
import {getReadyDatabase} from '../../../database/lifecycle';
import {achievementOwner, subscribeAchievements} from '../../../modules/achievements/service';
import {achievementCatalog} from '../../../content/achievements/achievementCatalog';
import {useLocalization} from '../../../localization/LocalizationProvider';
import { useBayaToast } from '../../ui/BayaNotifications';

export function AchievementNotice() {
  const {language}=useLocalization(), tl=language==='tl';
  const path=usePathname();
  const toast = useBayaToast();
  const last=useRef<{owner:string;id:number;eventId:number} | null>(null);
  useEffect(()=>{
    let live=true;
    let pending=Promise.resolve();
    const refresh=()=>{
      pending=pending.then(async()=>{
        if(!live)return;
        const db=await getReadyDatabase(), owner=await achievementOwner(db);
        if(!live)return;
        if(!owner){last.current=null;return;}
        const previous=last.current?.owner===owner?last.current.id:null;
        const result=await db.getFirstAsync<{id:number;coins:number}>(
          'SELECT COALESCE(MAX(id),0) id, COALESCE(SUM(CASE WHEN id>? AND amount>0 THEN amount ELSE 0 END),0) coins FROM learner_star_transactions WHERE learner_id=?',
          [previous??Number.MAX_SAFE_INTEGER,owner]);
        const rows=await db.getAllAsync<{achievement_id:string}>('SELECT achievement_id FROM learner_achievements WHERE learner_id=? AND notified=0 ORDER BY unlocked_at',[owner]);
        const previousEvent = last.current?.owner===owner ? last.current.eventId : null;
        const tiers = await db.getAllAsync<{id:number;entity_id:string;event_type:string}>(
          "SELECT rowid AS id,entity_id,event_type FROM achievement_events WHERE learner_id=? AND event_type IN ('achievement-tier:bronze','achievement-tier:silver') AND rowid>? ORDER BY rowid",
          [owner,previousEvent??0]);
        if(!live || !result)return;
        last.current={owner,id:result.id,eventId:tiers.at(-1)?.id??previousEvent??0};
        const ids=rows.map(r=>r.achievement_id);
        const upgrades = new Map(previousEvent===null ? [] : tiers.map(row=>[row.entity_id,row] as const));
        for (const id of ids) upgrades.delete(id);
        if(!ids.length&&!upgrades.size&&!result.coins)return;
        const upgrade = [...upgrades.values()].at(-1);
        const upgradedTitle = upgrade && achievementCatalog.find(a => a.id===upgrade.entity_id)?.title[language];
        const title = ids.length === 1 ? achievementCatalog.find(a => a.id === ids[0])?.title[language] : undefined;
        const message = title ? (tl ? 'Bagong nakamit' : 'Achievement unlocked') + ' · ' + title
          : ids.length ? (tl ? ids.length + ' bagong nakamit' : ids.length + ' new achievements unlocked!')
          : upgrades.size>1 ? (tl ? `${upgrades.size} bagong antas ng nakamit` : `${upgrades.size} achievement tiers unlocked`)
          : upgrade && upgradedTitle ? metalName(upgrade.event_type.endsWith('silver')?'silver':'bronze',tl)+' · '+upgradedTitle
          : (tl ? 'Mga baryang nakuha' : 'Coins earned');
        toast(message, 'success', result.coins);
        if(ids.length)await db.runAsync('UPDATE learner_achievements SET notified=1 WHERE learner_id=? AND achievement_id IN ('+ids.map(()=>'?').join(',')+')',[owner,...ids]);
      }).catch(error=>console.warn('[BAYA] Reward popup unavailable',error));
    };
    refresh();
    const unsubscribe=subscribeAchievements(refresh);
    return ()=>{live=false;unsubscribe();};
  },[path, language, tl, toast]);
  return null;
}
