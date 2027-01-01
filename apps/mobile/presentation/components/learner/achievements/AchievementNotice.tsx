import { playCue } from '../../../../application/audio/effects';
import {metalName} from '../../../../content/achievements/tiers';
import {useEffect, useRef} from 'react';
import {usePathname} from 'expo-router';
import { pendingNotices, subscribeAchievements, type NoticeCursor } from '../../../../application/achievements/service';
import {achievementCatalog} from '../../../../content/achievements/achievementCatalog';
import {useLocalization} from '../../../localization/LocalizationProvider';
import { useBayaToast } from '../../ui/BayaNotifications';

export function AchievementNotice() {
  const {language}=useLocalization(), tl=language==='tl';
  const path=usePathname();
  const toast = useBayaToast();
  const last=useRef<NoticeCursor | null>(null);
  useEffect(()=>{
    let live=true;
    let pending=Promise.resolve();
    const refresh=()=>{
      pending=pending.then(async()=>{
        if(!live)return;
        const notice = await pendingNotices(last.current);
        if (!live) return;
        last.current = notice?.cursor ?? null;
        if (!notice) return;
        const { ids, upgrades, coins } = notice;
        if (!ids.length && !upgrades.length && !coins) return;
        const upgrade = upgrades.at(-1);
        const upgradedTitle = upgrade && achievementCatalog.find(a => a.id===upgrade.entity_id)?.title[language];
        const title = ids.length === 1 ? achievementCatalog.find(a => a.id === ids[0])?.title[language] : undefined;
        const message = title ? (tl ? 'Bagong nakamit' : 'Achievement unlocked') + ' · ' + title
          : ids.length ? (tl ? ids.length + ' bagong nakamit' : ids.length + ' new achievements unlocked!')
          : upgrades.length>1 ? (tl ? `${upgrades.length} bagong antas ng nakamit` : `${upgrades.length} achievement tiers unlocked`)
          : upgrade && upgradedTitle ? metalName(upgrade.event_type.endsWith('silver')?'silver':'bronze',tl)+' · '+upgradedTitle
          : (tl ? 'Mga baryang nakuha' : 'Coins earned');
        if (ids.length || upgrades.length) playCue('achievement');
        toast(message, 'success', coins);
        if (ids.length) await notice.acknowledge();
      }).catch(error=>console.warn('[BAYA] Reward popup unavailable',error));
    };
    refresh();
    const unsubscribe=subscribeAchievements(refresh);
    return ()=>{live=false;unsubscribe();};
  },[path, language, tl, toast]);
  return null;
}
