import { rewardRepository } from '../../data/database/repositories/rewardRepository';
import { activeLearnerId } from '../services/localLearnerService';
import type {DatabaseConnection} from '../../data/database/types';
import {getReadyDatabase} from '../services/localDatabase';
export type { LedgerRow } from '../../data/database/repositories/rewardRepository';
export async function requireOwner(db:DatabaseConnection, id:string) {
  const owner = await activeLearnerId(db);
  if(!id || owner!==id) throw Error('Active learner changed');
}

export async function readWallet(learner:string, override?:DatabaseConnection){
  const db=override??await getReadyDatabase();await requireOwner(db,learner);
  const rows = await rewardRepository.ledger(db, learner);
  const earned=rows.reduce((sum,r)=>sum+Math.max(0,r.amount),0);
  const spent=rows.reduce((sum,r)=>sum-Math.min(0,r.amount),0);
  const best:Record<string,number>={};
  for(const r of rows) if(r.policy_version===2 && r.checkpoint_id && (r.kind==='topic'||r.kind==='checkpoint')) {
    best[r.checkpoint_id]=Math.max(best[r.checkpoint_id]??0, Number(r.source_id.split(':').pop()));
  }
  return {balance:earned-spent,earned,spent,rows,best,stars:Object.values(best).reduce((a,b)=>a+b,0)};
}
export type Wallet = Awaited<ReturnType<typeof readWallet>>;
