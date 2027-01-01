import { playCue } from '../../../../application/audio/effects';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { characterLabel } from '../../../../content/traditionalCharacters';
import {RewardCelebration,EarnedCoins} from '../rewards/RewardCelebration';
import {performanceRating} from '../../../../application/rewards/policy';
import {checkpointRating} from '../../../../application/rewards/awards';
import {readWallet,type Wallet} from '../../../../application/rewards/wallet';
import {approvedCurriculum} from '../../../../content/approvedCurriculum';
import React, { useState,useEffect } from 'react';
import { Text, View } from 'react-native';
import { type CharacterActivity, type CharacterSet } from '../../../../content/characterActivities';
import { getAssessmentSet, findCheckpoint } from '../../../../content/characterActivities/checkpoints';
import { matchingPair } from '../../../../content/characterActivities/matching';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { attemptedCount, score, type SetAttempt } from '../../../../application/characterActivities/assessment';
import { completionTotals } from '../../../../application/characterActivities/completion';
import { CompletionDialog, type CompletionMetric } from '../../ui/CompletionDialog';
import { Glyph, s } from './QuestionParts';
import { presentation } from './ActivityPresentation';
import { useCharacterCopy } from './copy';

// A matching response can include both the reading and the selected symbol.
function ReviewValue({ value = '' }: { value?: string }) {
  return <>{value.split(/([ᜀ-ᜌᜎ-ᜑ][ᜒᜓ᜔]?)/u).map((part, index) =>
    !part ? null : index % 2 ? <Glyph key={index} glyph={part} label={part} size={30} />
      : <Text key={index} style={[s.body, { flexShrink: 1 }]}>{part}</Text>)}</>;
}

export function AttemptReview({attempts,history,wallet}: {wallet?:Wallet|null;attempts: readonly SetAttempt[];history: readonly SetAttempt[]}) {
  const copy=useCharacterCopy();
  const { language } = useLocalization();
  return <View testID="completion-review" style={{gap:8}}>{attempts.map(attempt=><View key={attempt.id} testID={`review-attempt-${attempt.id}`} style={{gap:8}}>
    <Text style={s.heading}>{findCheckpoint(attempt.setId)?.title[language === 'tl' ? 'tl' : 'en'] ?? `${copy.set} ${getAssessmentSet(attempt.setId).set.number}`} · {score(attempt)} / {attemptedCount(attempt)} {copy.scored}</Text>
    <Text>{new Date(attempt.updatedAt).toLocaleString()} · {approvedCurriculum.flatMap(m=>m.topics).find(t=>t.id===findCheckpoint(attempt.setId)?.topicId)?.title}</Text>
    {attempt.responses.map((r, index)=>{
      const q=getAssessmentSet(attempt.setId).set.questions.find(q=>q.id===r.questionId)!;
      const alternative = r.answer.kind === 'mascot-match-v3' ? r.answer.alternativeGlyph : undefined;
      const label=(r.answer.kind==='matching-v2'||r.answer.kind==='mascot-match-v3') ? `${matchingPair(r.questionId).reading} → ${alternative ?? matchingPair(r.answer.targetQuestionId).glyph}` : r.answer.kind==='choice'&&q.type==='multiple-choice' ? q.options.find(o=>r.answer.kind==='choice'&&o.id===r.answer.optionId)?.label : r.answer.kind==='writing' ? characterLabel(r.answer.prediction.label) : '';
      const hint=wallet?.rows.find(row=>row.kind==='hint' && row.source_id===attempt.id+':'+r.questionId);
      const expected=q.type==='handwriting'?q.expectedGlyph:q.options.find(o=>o.letter===q.correctLetter)?.label;
      const pair=q.type==='multiple-choice'?matchingPair(q.id):null;
      const help = hint?.assistance === 'answer-revealed' ? (language === 'tl' ? 'Ipinakita ang sagot' : 'Answer revealed')
        : hint ? (language === 'tl' ? 'May pahiwatig' : 'Hint used') : (language === 'tl' ? 'Walang pahiwatig' : 'Unaided');
      const outcome = r.correct === null ? copy.deferred : r.correct ? copy.correctCount : copy.incorrectCount;
      return <View key={r.questionId} style={[presentation.reviewRow,{flexDirection:'row',alignItems:'center',gap:8}]}>
        {pair && <Glyph glyph={pair.glyph} label={pair.reading} size={34} />}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
          <Text style={s.body}>{copy.question} {findCheckpoint(attempt.setId) ? index + 1 : q.number}:</Text>
          <ReviewValue value={q.prompt} />
          <Text style={s.body}>·</Text>
          <ReviewValue value={label} />
          <Text style={s.body}>· {language === 'tl' ? 'Tamang sagot' : 'Expected'}</Text>
          <ReviewValue value={expected} />
          <Text style={s.body}>· {help} · {outcome}</Text>
        </View>
      </View>;
    })}
    <Text style={s.eyebrow}>{copy.history}: {history.filter(a=>a.setId===attempt.setId&&a.cursor===getAssessmentSet(a.setId).set.questions.length).map(a=>`${score(a)}/${attemptedCount(a)} ${copy.scored}`).join(' · ')}</Text>
  </View>)}</View>;
}
const encouragement = {
  en: [
    ['Try another round!', 'Take it one step at a time!'],
    ['Try another round!', 'Take it one step at a time!'],
    ['Nice progress!', 'You’re getting the hang of it!'],
    ['Excellent work!', 'Strong performance!'],
  ],
  tl: [
    ['Tapos na ang pagsasanay!', 'Salamat sa pagsubok!'],
    ['Subukan mo ulit!', 'Dahan-dahan lang, kaya mo ito!'],
    ['Mahusay ang progreso mo!', 'Nakukuha mo na!'],
    ['Mahusay!', 'Napakagaling!'],
  ],
};

function AssessmentCompletion({activity,selected,onBack,set,busy,error,onNext,onRetry}: {
  activity: CharacterActivity; selected: readonly SetAttempt[]; onBack:()=>void; set?: CharacterSet;
  busy:boolean; error?:string;onNext:()=>void;onRetry:()=>void;
}) {
  const copy=useCharacterCopy();
  const { language } = useLocalization();
  const checkpoint=findCheckpoint(activity.id);
  const name=checkpoint ? checkpoint.title[language === 'tl' ? 'tl' : 'en'] : copy.names[activity.number-1];
  const totals=completionTotals(selected);
  const tl=language==='tl', {compact}=useLayoutMetrics();
  const account=selected[0]?.profileId, attemptKey=selected.map(a=>a.id).join(',');
  const [wallet,setWallet]=useState<Wallet|null>(null),[walletError,setWalletError]=useState(false);
  useEffect(()=>{let live=true;if(account)void readWallet(account).then(w=>{if(live)setWallet(w)}).catch(()=>{if(live)setWalletError(true)});return()=>{live=false}},[account,attemptKey]);
  const rows=wallet?.rows.filter(r=>r.policy_version===2 && selected.some(a=>a.id===r.attempt_id))??[];
  const earned=rows.reduce((n,r)=>n+Math.max(0,r.amount),0);
  const rating=totals.pending ? 0 : checkpoint && selected.length===1 ? checkpointRating(selected[0]) : performanceRating(totals.correct,totals.scored);
  useEffect(() => {
    playCue('finish');
    if (!rating) return;
    const timer = setTimeout(() => playCue('star'), 370);
    return () => clearTimeout(timer);
  }, [attemptKey, rating]);
  const variants = encouragement[tl ? 'tl' : 'en'][totals.pending && rating === 3 ? 2 : rating];
  const variant = Array.from(attemptKey).reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0)) >>> 0, 0) % variants.length;
  const label=language === 'tl' ? 'Iskor' : 'Score';
  const overall = set?.questions.length ?? selected.reduce((sum, attempt) => sum + getAssessmentSet(attempt.setId).set.questions.length, 0);
  const metrics: CompletionMetric[]=[
    {label,value:`${totals.correct} / ${overall - totals.pending}`,icon:'check',tone:'green'},
    ...(totals.pending?[{label:copy.pendingValidation,value:String(totals.pending),icon:'help' as const,tone:'blue' as const}]:[]),
    {label:set?(totals.pending?copy.questionsVisited:activity.number===4?copy.writingCompleted:copy.questionsCompleted):(totals.pending?copy.setsReviewed:copy.setsCompleted),value:set?`${totals.visited} / ${set.questions.length}`:`${totals.sets} / 5`,icon:'checkboxChecked',tone:'blue'},
    {label:tl?'Pagganap':'Performance',value:totals.scored?`${Math.round(totals.correct*100/totals.scored)}%`:'—',icon:'check',tone:'green'},
    ...(checkpoint ? [{label:tl?'Ngayon / Pinakamahusay':'This attempt / Best stars',value:`${rating}★ / ${(wallet ? wallet.best[checkpoint.id]??0 : '…')}★`,icon:'star' as const,tone:'orange' as const}] : []),
    {label:tl?'Baryang nakuha':'Coins earned',value:<EarnedCoins earned={wallet?earned:null}/>,tone:'orange',icon:'check'},
  ];
  return <View testID={set?'set-result':'activity-result'}>
    <CompletionDialog badge={checkpoint ? (language === 'tl' ? 'NATAPOS ANG PAGSASANAY' : 'PRACTICE COMPLETE') : totals.pending?copy.reviewedBadge:set?copy.setBadge:copy.activityBadge}
      title={variants[variant]}
      description={checkpoint ? name : set?copy.setDescription(set.number,name):copy.activityDescription(name)}
      celebration={<RewardCelebration rating={rating} compact={compact} tl={tl}/>} metrics={metrics} busy={busy} error={error || (walletError?(tl?'Hindi mabasa ang pitaka.':'Wallet unavailable.'):undefined)}
      back={{label:copy.completionReturn,onPress:onBack}} next={{label:copy.completionNext,onPress:onNext}} retry={{label:copy.completionRetry,onPress:onRetry}} />
  </View>;
}
export function SetResultStage({attempt,set,onBack,busy,error,onRepeat,onNext}: {
  attempt:SetAttempt;set:CharacterSet;onBack:()=>void;busy:boolean;error?:string;onRepeat:()=>void;onNext:()=>void;
}) {
  return <AssessmentCompletion activity={getAssessmentSet(set.id).activity} selected={[attempt]} onBack={onBack} set={set} busy={busy} error={error} onNext={onNext} onRetry={onRepeat}/>;
}
export function ActivityFinishStage({activity,latest,busy,error,onRetry,onHub}: {
  activity:CharacterActivity;latest:SetAttempt[];attempts:SetAttempt[];busy:boolean;error?:string;onRetry:()=>void;onHub:()=>void;
}) {
  return <AssessmentCompletion activity={activity} selected={latest} onBack={onHub} busy={busy} error={error} onNext={onHub} onRetry={onRetry}/>;
}
