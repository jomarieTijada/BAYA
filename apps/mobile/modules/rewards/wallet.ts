import type {DatabaseConnection} from '../../database/types';
import {getReadyDatabase} from '../../database/lifecycle';
type Kind = 'topic'|'module'|'matching'|'writing'|'checkpoint'|'achievement'|'hint';
export type LedgerRow = {assistance?:string;id:number;kind:Kind;source_id:string;amount:number;policy_version:number;created_at:string;attempt_id:string|null;checkpoint_id:string|null};
export async function requireOwner(db:DatabaseConnection, id:string) {
  const owner=await db.getFirstAsync<{state_value:string}>("SELECT state_value FROM local_app_state WHERE state_key='active_learner_profile_id'");
  if(!id || owner?.state_value!==id) throw Error('Active learner changed');
}

export async function readWallet(learner:string, override?:DatabaseConnection){
  const db=override??await getReadyDatabase();await requireOwner(db,learner);
  const rows=await db.getAllAsync<LedgerRow>('SELECT t.*, h.level AS assistance FROM learner_star_transactions t LEFT JOIN learner_hint_usage h ON h.transaction_id=t.id WHERE t.learner_id=? ORDER BY t.id DESC',[learner]);
  const earned=rows.reduce((sum,r)=>sum+Math.max(0,r.amount),0);
  const spent=rows.reduce((sum,r)=>sum-Math.min(0,r.amount),0);
  const best:Record<string,number>={};
  for(const r of rows) if(r.policy_version===2 && r.checkpoint_id && (r.kind==='topic'||r.kind==='checkpoint')) {
    best[r.checkpoint_id]=Math.max(best[r.checkpoint_id]??0, Number(r.source_id.split(':').pop()));
  }
  return {balance:earned-spent,earned,spent,rows,best,stars:Object.values(best).reduce((a,b)=>a+b,0)};
}
export type Wallet = Awaited<ReturnType<typeof readWallet>>;
