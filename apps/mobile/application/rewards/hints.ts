import { rewardRepository } from '../../data/database/repositories/rewardRepository';
import { appState, assessmentPrefix } from '../../data/database/repositories/appStateRepository';
import {getReadyDatabase} from '../services/localDatabase';
import type {DatabaseConnection} from '../../data/database/types';
import {matchingPair} from '../../content/characterActivities/matching';
import {baybayinCharacters} from '../../content/baybayinCharactersData';
import {findCheckpoint,getAssessmentSet} from '../../content/characterActivities/checkpoints';
import type {CharacterQuestion} from '../../content/characterActivities';
import {parseAttempt,type SetAttempt} from '../characterActivities/assessment';
import {questionHintCost,rewardPolicy} from './policy';
import {readWallet, requireOwner} from './wallet';

export type Hint = {level:'clue'|'answer-revealed';en:string;tl:string};
export function resolveHint(q:CharacterQuestion):Hint|null {
  if (!rewardPolicy.hintsEnabled) return null;
  if(q.type==='multiple-choice'){
    const pair=matchingPair(q.id);
    if(pair.pending)return null;
    const link=pair.reading+' → '+pair.glyph;
    return {level:'answer-revealed',en:'Look for this pair: '+link,tl:'Hanapin ang pares na ito: '+link};
  }
  const glyph=q.expectedGlyph;
  if(glyph.endsWith('ᜒ')||glyph.endsWith('ᜓ')){
    const upper=glyph.endsWith('ᜒ');
    return {level:'clue',en:upper?'Start with the base character. The kudlit above changes its vowel to E/I.':'Start with the base character. The kudlit below changes its vowel to O/U.',
      tl:upper?'Isulat ang batayang titik. Ang kudlit sa itaas ay para sa E/I.':'Isulat ang batayang titik. Ang kudlit sa ibaba ay para sa O/U.'};
  }
  if (glyph.endsWith('᜔')) return { level: 'clue',
    en: 'Write the base character, then add a Krus-Kudlit below it to cancel the vowel.',
    tl: 'Isulat ang batayang titik at lagyan ng Krus-Kudlit sa ibaba upang alisin ang patinig.' };
  const example=baybayinCharacters.find(c=>c.unicodeSymbol===glyph)?.example;
  if(!example||example.word.toLowerCase()===q.prompt.toLowerCase())
    return {level:'clue',en:'Follow the tracing guide on the canvas.',tl:'Sundan ang gabay sa pagsulat sa canvas.'};
  return {level:'clue',en:'Think of '+example.highlightedSyllable+' in '+example.word+' ('+example.baybayinWord+'). Write that syllable for this word.',
    tl:'Isipin ang '+example.highlightedSyllable+' sa '+example.word+' ('+example.baybayinWord+'). Isulat ang pantig na iyon.'};
}

export async function savedHint(db:DatabaseConnection,a:SetAttempt,q:string){
  const row = await rewardRepository.hint(db, a.profileId, a.id, q);
  return row?JSON.parse(row.payload) as Hint:null;
}

// unlocks hint with coins
export async function redeemHint(attempt:SetAttempt,questionId:string,override?:DatabaseConnection){
  const db=override??await getReadyDatabase();
  if(!db.withTransactionAsync)throw Error('Transactions required');
  return db.withTransactionAsync(async tx=>{
    await requireOwner(tx,attempt.profileId);
    const row = await appState.read(tx, assessmentPrefix(attempt.profileId) + attempt.id);
    if(!row||!findCheckpoint(attempt.setId)||!rewardPolicy.hintsEnabled)throw Error('Hint unavailable');
    const a=parseAttempt(row,attempt.profileId);
    const q=getAssessmentSet(a.setId).set.questions[a.cursor];
    if(!q||q.id!==questionId||a.responses.some(r=>r.questionId===questionId))throw Error('Question already submitted or changed');
    const existing=await savedHint(tx,a,questionId);
    if(existing)return existing;
    const hint=resolveHint(q);
    if(!hint)throw Error('Hint unavailable');
    await rewardRepository.chargeHint(tx, {
      learner: a.profileId, attempt: a.id, question: q.id, checkpoint: a.setId,
      amount: -questionHintCost(q.type), version: rewardPolicy.version,
      level: hint.level, payload: JSON.stringify(hint),
    });
    return hint;
  });
}

export async function loadHint(attempt: SetAttempt, questionId: string, override?: DatabaseConnection) {
  const db = override ?? await getReadyDatabase();
  const [wallet, hint] = await Promise.all([
    readWallet(attempt.profileId, db), savedHint(db, attempt, questionId),
  ]);
  return { balance: wallet.balance, hint };
}
