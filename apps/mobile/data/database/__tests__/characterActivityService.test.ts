import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditCheck } from '../../../application/characterActivities/writingAudit';
import { isV8 } from '../../../ml/bayaModelConfig';
import { matchedShape } from '../../../test-utils/v4Shape';
import { glyphClass, characterActivities } from '../../../content/characterActivities';
import { writingClassId } from '../../../content/writingMastery';
import { getWritingTopic } from '../../../content/writingLessonData';
import { createCloudGateway } from '../../cloud/gateway';
import {backfillRewards,rewardCheckpoint} from '../../../application/rewards/awards';
import { readWallet } from '../../../application/rewards/wallet';
import { backupRecords, applyLearningRecord } from '../../../application/cloud/learningRecordBackup';
import { approvedCurriculum } from '../../../content/approvedCurriculum';
import { getAssessmentSet, questionPlacements } from '../../../content/characterActivities/checkpoints';
import { achievementCatalog } from '../../../content/achievements/achievementCatalog';
import { redeemHint, resolveHint } from '../../../application/rewards/hints';
import { performanceRating,rewardPolicy,writingPoints } from '../../../application/rewards/policy';
import { matchingBoards, matchingPair } from '../../../content/characterActivities/matching';
import { DatabaseSync } from 'node:sqlite';
import type { DatabaseConnection } from '../types';
import { runMigrations } from '../../../application/services/localDatabase';
import { seedCurriculum } from '../seed';
import { localLearnerService } from '../../../application/services/localLearnerService';
import { characterActivityService as service } from '../../../application/services/characterActivityService';
import { score, attemptedCount, complete } from '../../../application/characterActivities/assessment';
function createInMemoryDatabase(path = ':memory:'): DatabaseConnection {
  const rawDb = new DatabaseSync(path);

  const connection: DatabaseConnection = {
    async execAsync(source: string): Promise<void> {
      rawDb.exec(source);
    },
    async runAsync(source: string, params: unknown[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
      const stmt = rawDb.prepare(source);
      const res = (stmt.run as (...args: unknown[]) => { lastInsertRowid: number | bigint; changes: number | bigint })(...params);
      return {
        lastInsertRowId: Number(res.lastInsertRowid ?? 0),
        changes: Number(res.changes ?? 0),
      };
    },
    async getFirstAsync<T>(source: string, params: unknown[] = []): Promise<T | null> {
      const stmt = rawDb.prepare(source);
      const row = (stmt.get as (...args: unknown[]) => unknown)(...params);
      return (row as T) || null;
    },
    async getAllAsync<T>(source: string, params: unknown[] = []): Promise<T[]> {
      const stmt = rawDb.prepare(source);
      return ((stmt.all as (...args: unknown[]) => unknown[])(...params) as T[]) || [];
    },
    async withTransactionAsync<T>(action: (transactionDb: DatabaseConnection) => Promise<T>): Promise<T> {
      rawDb.exec('BEGIN TRANSACTION;');
      try {
        const result = await action(connection);
        rawDb.exec('COMMIT;');
        return result;
      } catch (err) {
        rawDb.exec('ROLLBACK;');
        throw err;
      }
    },
    async closeAsync(): Promise<void> {
      rawDb.close();
    },
  };

  return connection;
}

describe('Character assessment SQLite persistence', () => {
  let db: DatabaseConnection;
  beforeEach(async () => { db = createInMemoryDatabase(); await runMigrations(db); await seedCurriculum(db); await localLearnerService.saveProfile('Assessment test', '', db); });
  afterEach(async () => db.closeAsync?.());
  const set = characterActivities[1].sets[0];
  it('resumes the same attempt and persists feedback before advancing', async () => {
    const a = await service.begin(set.id, false, db), q = set.questions[0];
    const saved = await service.submit(a, q.id, {kind:'choice',optionId:`${q.id}-B`}, db);
    expect(saved.cursor).toBe(0); expect(score(saved)).toBe(1);
    expect(await service.begin(set.id, false, db)).toEqual(saved);
    const next = await service.advance(saved, db); expect(next.cursor).toBe(1);
    expect((await service.list(db))[0]).toEqual(next);
  });
  it('does not score or advance twice when a caller retries', async () => {
    const a = await service.begin(set.id, false, db), q = set.questions[0];
    const saved = await service.submit(a, q.id, {kind:'choice',optionId:`${q.id}-A`}, db);
    const duplicate = await service.submit(a, q.id, {kind:'choice',optionId:`${q.id}-B`}, db);
    expect(duplicate).toEqual(saved); expect(score(saved)).toBe(0);
    await service.advance(saved, db); expect((await service.advance(saved, db)).cursor).toBe(1);
  });
  it('keeps old results when a completed set is repeated', async () => {
    let a = await service.begin(set.id, false, db);
    for (const q of set.questions) {
      if (q.type !== 'multiple-choice') throw Error('fixture');
      a = await service.submit(a, q.id, {kind:'choice',optionId:`${q.id}-${q.correctLetter}`}, db);
      a = await service.advance(a, db);
    }
    expect(score(a)).toBe(5); expect((await service.begin(set.id, false, db)).id).toBe(a.id);
    const repeat = await service.begin(set.id, true, db); expect(repeat.id).not.toBe(a.id);
    expect((await service.list(db)).length).toBe(2);
    expect((await localLearnerService.getCompletedTopicIds(db)).size).toBe(0);
  });
  it('records technical failures separately and rejects out-of-order responses', async () => {
    const a = await service.begin(set.id, false, db);
    await service.failure(a, 'uncertain', db);
    expect((await service.list(db))[0].failures).toHaveLength(1);
    expect((await service.list(db))[0].responses).toHaveLength(0);
    await expect(service.submit(a, set.questions[1].id, {kind:'choice',optionId:`${set.questions[1].id}-A`}, db)).rejects.toThrow();
  });
  it('isolates profiles and rejects writes after identity changes', async () => {
    const a = await service.begin(set.id, false, db);
    await db.runAsync("DELETE FROM local_app_state WHERE state_key = 'active_learner_profile_id';");
    await localLearnerService.saveProfile('Other learner', '', db);
    expect(await service.list(db)).toEqual([]);
    await expect(service.advance(a, db)).rejects.toThrow('changed');
  });
  it('rejects withholding approved audio and persists all five scored responses', async () => {
    const audioSet = characterActivities[0].sets[1];
    let a = await service.begin(audioSet.id, false, db);
    for (const q of audioSet.questions) {
      if (q.type !== 'multiple-choice') throw Error('fixture');
      if (['DE','RE'].includes(q.prompt)) await expect(service.submit(a,q.id,{kind:'unavailable',reason:'recording-pending-validation'},db)).rejects.toThrow('Available questions cannot be deferred');
      const answer = {kind:'choice' as const,optionId:`${q.id}-${q.correctLetter}`,audioPlayed:true};
      a = await service.submit(a, q.id, answer, db); a = await service.advance(a, db);
    }
    expect(a.cursor).toBe(5); expect(attemptedCount(a)).toBe(5); expect(score(a)).toBe(5); expect(complete(a)).toBe(true);
    expect((await service.list(db))[0]).toEqual(a);
  });
  it('enforces topic prerequisites transactionally and preserves original history beside variable-length attempts', async () => {
    const id='checkpoint-v1-topic-2-1';
    const historic=await service.begin(set.id,false,db);
    await expect(service.begin(id,false,db)).rejects.toThrow('prerequisites');
    for (const topic of ['topic-1-1','topic-1-2','topic-1-3','topic-1-4','topic-1-5','topic-2-1']) await localLearnerService.completeTopic(topic,db);
    const questions=getAssessmentSet(id).set.questions;
    let attempt=await service.begin(id,false,db);
    for (const q of questions) {
      if (q.type !== 'multiple-choice') throw Error('Expected a matching question');
      attempt=await service.submit(attempt,q.id,{kind:'choice',optionId:`${q.id}-${q.correctLetter}`,audioPlayed:true},db);
      expect(await service.begin(id,false,db)).toEqual(attempt);
      attempt=await service.advance(attempt,db);
    }
    expect(attempt.cursor).toBe(3); expect(score(attempt)).toBe(3); expect(complete(attempt)).toBe(true);
    const retry=await service.begin(id,true,db);
    expect(retry.id).not.toBe(attempt.id);
    expect(await service.list(db)).toEqual(expect.arrayContaining([historic,attempt,retry]));
    await expect(service.begin('checkpoint-v1-topic-2-2',false,db)).rejects.toThrow('prerequisites');
  });

  it('atomically saves a whole matching board and preserves it across duplicate submissions and reload', async () => {
    const a = await service.begin(set.id, false, db), board = matchingBoards(set.id)[0];
    const matches = Object.fromEntries(board.pairs.map((p: {id:string}) => [p.id,p.id]));
    const saved = await service.submitMatches(a,board.id,matches,[],db);
    expect(saved.responses).toHaveLength(board.pairs.length); expect(saved.cursor).toBe(0);
    expect(await service.submitMatches(a,board.id,{},[],db)).toEqual(saved);
    expect(await service.begin(set.id,false,db)).toEqual(saved);
    const advanced = await service.advance(saved,db); expect(advanced.cursor).toBe(board.pairs.length);
    expect(await service.advance(saved,db)).toEqual(advanced);
  });
  it('rejects partial matching without storing any response', async () => {
    const a = await service.begin(set.id,false,db), board = matchingBoards(set.id)[0];
    await expect(service.submitMatches(a,board.id,{},[],db)).rejects.toThrow();
    expect((await service.list(db))[0].responses).toEqual([]);
  });


  const prepareWallet = async () => {
    for(const id of ['topic-1-1','topic-1-2','topic-1-3','topic-1-4','topic-1-5','topic-2-1']) {
      await localLearnerService.completeTopic(id,db);
    }
    return service.begin('checkpoint-v1-topic-2-1',false,db);
  };
  it('credits distinct topics, modules and achievements once per owner', async()=>{
    const a=await prepareWallet();
    const first=await readWallet(a.profileId,db);
    expect(first.rows.filter(r=>r.kind==='topic')).toHaveLength(12);
    expect(first.stars).toBe(6);
    expect(first.balance).toBe(20+6*15);
    await localLearnerService.completeTopic('topic-1-1',db);
    expect(await readWallet(a.profileId,db)).toEqual(first);
  });
  if (isV8) it('round-trips structural evidence alongside a legacy failure without awarding credit', async () => {
    for (const {topics} of approvedCurriculum)
      for (const {id} of topics) await localLearnerService.completeTopic(id,db);
    const a = await service.begin('checkpoint-v1-topic-3-2',false,db);
    const q = getAssessmentSet(a.setId).set.questions[0];
    if (q.type !== 'handwriting') throw Error('Expected handwriting');
    const target = glyphClass(q.expectedGlyph);
    await service.failure(a,'structure-retry',db);
    const shape = {...matchedShape,passed:false,v8:{...matchedShape.v8!,geometry:11,outcome:'uncertain drawing' as const}};
    const check = auditCheck('quiz',target,false,[[{x:.2,y:.2},{x:.3,y:.3},{x:.6,y:.2}]],
      {width:320,height:200},'structure-retry',[{label:target,classIndex:writingClassId(target),probability:.96,shape}],q.id);
    await service.failure(a,'structure-retry',db,check);
    const resumed = await service.begin(a.setId,false,db);
    expect(resumed.responses).toHaveLength(0);
    expect(resumed.failures).toHaveLength(2);
    expect(resumed.failures[0].check).toBeUndefined();
    expect(resumed.failures[1]).toMatchObject({subtype:'geometry-profile',check:{
      raw:.96, validity:expect.any(Number), predicted:target, target, geometry:11, similarity:expect.any(Number),
      references:expect.arrayContaining([expect.objectContaining({topology:expect.any(Number)})]),
    }});
  });
  it.each(['1','0'])('uses a five-coin writing hint offline with backup spending flag %s',async flag=>{
    for(const {topics} of approvedCurriculum) {
      for(const {id} of topics) await localLearnerService.completeTopic(id,db);
    }
    const a=await service.begin('checkpoint-v1-topic-3-2',false,db);
    const q=getAssessmentSet(a.setId).set.questions[0];
    expect(q.type).toBe('handwriting');
    await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?),(?,?)',
      ['backup.owner.'+a.profileId,'remote','backup.spendAllowed.'+a.profileId,flag]);
    const before=await readWallet(a.profileId,db);
    const clue=await redeemHint(a,q.id,db);
    expect(clue.level).toBe('clue');
    const resumed=await service.begin(a.setId,false,db);
    expect(await redeemHint(resumed,q.id,db)).toEqual(clue);
    const wallet=await readWallet(a.profileId,db);
    expect(wallet.balance).toBe(before.balance-5);
    expect(wallet.rows.filter(r=>r.kind==='hint')).toHaveLength(1);
  });
  it('backs up a restored learner’s offline reveal after credits and retries a lost acknowledgement safely',async()=>{
    const a=await prepareWallet(), q=matchingBoards(a.setId)[0].pairs[0].id;
    await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',['backup.spendAllowed.'+a.profileId,'0']);
    const hint=await redeemHint(a,q,db);
    const after=await readWallet(a.profileId,db);
    const receipt={kind:'hint',source_id:a.id+':'+q,attempt_id:a.id,checkpoint_id:a.setId,
      question_id:q,amount:-10,level:hint.level,payload:JSON.stringify(hint),policy_version:2};
    let purchases=0;
    const rpc=jest.fn(async(name:string,params:Record<string,unknown>)=>{
      if(name==='backup_learning_record'){
        expect(purchases).toBe(0);
        expect(params.p_body).not.toMatchObject({kind:'hint'});
        return {error:null,data:'credit'};
      }
      expect(name).toBe('purchase_learner_hint');
      expect(params).toEqual({p_expected:'remote',p_attempt:a.id,p_question:q,p_checkpoint:a.setId,p_payload:receipt.payload,p_cost:10});
      if(++purchases===1) throw Error('lost response');
      return {error:null,data:receipt};
    });
    const sync=()=>backupRecords(createCloudGateway({ rpc } as unknown as Parameters<typeof createCloudGateway>[0]),db,a.profileId,'remote',['stars']);
    await expect(sync()).rejects.toThrow('lost response');
    expect(await redeemHint(a,q,db)).toEqual(hint);
    await sync();
    await sync();
    expect(purchases).toBe(2);
    await applyLearningRecord(db,a.profileId,'remote','stars',receipt);
    expect(await readWallet(a.profileId,db)).toEqual(after);
  });
  it('restores a paid clue and records actual correctness independently of answer credit',async()=>{
    const a=await prepareWallet(), board=matchingBoards(a.setId)[0], q=board.pairs[0].id;
    const before=await readWallet(a.profileId,db);
    const hint=await redeemHint(a,q,db);
    expect(hint.level).toBe('answer-revealed');
    expect(await redeemHint(a,q,db)).toEqual(hint);
    const after=await readWallet(a.profileId,db);
    expect(after.balance).toBe(before.balance-rewardPolicy.revealCost);
    expect(after.earned).toBe(before.earned);
    expect(after.stars).toBe(before.stars);
    const saved=await service.submit(a,q,{kind:'mascot-match-v3',boardId:board.id,boardStart:0,targetQuestionId:q},db);
    expect(saved.responses[0].correct).toBe(true);
    expect((await readWallet(a.profileId,db)).rows.some(r=>r.kind==='matching'&&r.source_id===q)).toBe(false);
    await expect(redeemHint(a,q,db)).rejects.toThrow('submitted');
  });
  it('rolls back undelivered hints and rejects stale identities and invalid debits',async()=>{
    const a=await prepareWallet(),q=matchingBoards(a.setId)[0].pairs[0].id;
    await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',['backup.owner.'+a.profileId,'remote']);
    const before=await readWallet(a.profileId,db);
    await db.execAsync("CREATE TRIGGER simulate_delivery_failure BEFORE INSERT ON learner_hint_usage BEGIN SELECT RAISE(ABORT,'delivery failed'); END;");
    await expect(redeemHint(a,q,db)).rejects.toThrow('delivery failed');
    expect(await readWallet(a.profileId,db)).toEqual(before);
    await expect(db.runAsync("INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,policy_version) VALUES(?,'hint','overspend',-99999,1)",[a.profileId])).rejects.toThrow('Insufficient coins');
    await expect(db.runAsync('UPDATE learner_star_transactions SET amount=99')).rejects.toThrow('Immutable');
    await db.runAsync("DELETE FROM local_app_state WHERE state_key='active_learner_profile_id'");
    const second=await localLearnerService.saveProfile('Other wallet','',db);
    await expect(redeemHint(a,q,db)).rejects.toThrow('changed');
    expect((await readWallet(second.profile_id,db)).balance).toBe(20);
  });
  it('offers only approved assistance and validates each live catalog price', () => {
    for (const definition of achievementCatalog) {
      expect(Number.isInteger(definition.starValue)).toBe(true);
      expect(definition.starValue).toBeGreaterThanOrEqual(1);
      expect(definition.starValue).toBeLessThanOrEqual(5);
    }
    for (const {question} of questionPlacements) {
      const hint = resolveHint(question);
      if (question.type === 'multiple-choice') {
        const pair = matchingPair(question.id);
        if (pair.pending) expect(hint).toBeNull();
        else {
          expect(hint?.level).toBe('answer-revealed');
          expect(hint?.en).toContain(pair.reading+' → '+pair.glyph);
          expect(hint?.tl).toContain(pair.reading+' → '+pair.glyph);
        }
      } else if (hint) {
        expect(hint.level).toBe('clue');
        expect(hint.en).toBeTruthy();
        expect(hint.tl).toBeTruthy();
      }
    }
  });
  it('grants only new quiz milestones and retains best performance through replay and reconciliation', async () => {
    const attempt=await prepareWallet(), initial=await readWallet(attempt.profileId,db);
    const questions=questionPlacements.filter(p=>p.topicId==='topic-2-1').map(p=>p.question);
    const run=async (id:string,count:number,finished=true) => {
      const responses=questions.map((q,index)=>({questionId:q.id,answeredAt:attempt.startedAt,
        answer:{kind:'choice' as const,optionId:q.id},correct:index<count}));
      await db.withTransactionAsync!(tx=>rewardCheckpoint(tx,{...attempt,id,cursor:finished?questions.length:0,responses}));
      return readWallet(attempt.profileId,db);
    };
    expect((await run('partial',questions.length,false)).balance).toBe(initial.balance);
    expect((await run('first',1)).balance).toBe(initial.balance+15);
    expect((await run('perfect',questions.length)).balance).toBe(initial.balance+25);
    expect((await run('perfect',questions.length)).balance).toBe(initial.balance+25);
    expect((await run('worse',0)).best[attempt.setId]).toBe(3);
    await db.withTransactionAsync!(tx=>backfillRewards(tx,attempt.profileId));
    expect((await readWallet(attempt.profileId,db)).balance).toBe(initial.balance+25);
    expect(await db.getFirstAsync('SELECT percentage FROM learner_best_performance WHERE activity_id=?',[attempt.setId])).toEqual({percentage:100});
    expect([0,1,2,8].map(writingPoints)).toEqual([10,7,4,4]);
  });
  it('keeps performance rating independent from wallet balances',()=>{
    expect([performanceRating(0,0),performanceRating(2,5),performanceRating(4,5),performanceRating(5,5)]).toEqual([0,1,2,3]);
    expect(performanceRating(9,10)).toBe(3);
    expect(rewardPolicy.hintCost).toBeGreaterThan(0);
  });
});

it('reopens a completed virama quiz, mastery, stars and rewards after SQLite restart and reseed', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'baya-forms-'));
  const path = join(directory, 'learner.sqlite');
  let db = createInMemoryDatabase(path);
  try {
    await runMigrations(db);
    await seedCurriculum(db);
    const owner = (await localLearnerService.saveProfile('Forms test', '', db)).profile_id;
    const topicId = 'topic-3-5';
    for (const {topics} of approvedCurriculum) {
      for (const {id} of topics) {
        if (id === topicId) break;
        await localLearnerService.completeTopic(id, db);
      }
    }
    for (const {characterId} of getWritingTopic(topicId)!.exercises) {
      for (let trial = 0; trial < 2; trial++) {
        await localLearnerService.recordWritingAttempt(topicId, {
          characterId, recognizedClassId: characterId, confidence: .95, shape: matchedShape,
          imageData: null, result: 'valid', attemptedAt: new Date().toISOString(),
          strokeData: [[{x:.1,y:.2},{x:.4,y:.5},{x:.8,y:.7}]],
        }, db, owner);
      }
    }
    await localLearnerService.completeTopic(topicId, db, owner);
    const quiz = 'checkpoint-v1-' + topicId;
    let attempt = await service.begin(quiz, false, db);
    for (const q of getAssessmentSet(quiz).set.questions) {
      if (q.type !== 'handwriting') throw Error('Expected a writing checkpoint');
      const label = glyphClass(q.expectedGlyph);
      const saved = await service.submit(attempt, q.id, {kind:'writing', prediction:{
        label, classIndex: writingClassId(label), probability:.95, shape: matchedShape,
      }}, db);
      attempt = await service.advance(saved, db);
    }
    expect(score(attempt)).toBe(14);
    const wallet = await readWallet(owner, db);
    expect(wallet.best[topicId]).toBe(3);
    expect(wallet.best[quiz]).toBe(3);
    await db.closeAsync?.();
    db = createInMemoryDatabase(path);
    await runMigrations(db);
    await seedCurriculum(db);
    expect(await service.begin(quiz, false, db)).toEqual(attempt);
    expect((await localLearnerService.getCompletedTopicIds(db)).size).toBe(17);
    expect(await readWallet(owner, db)).toEqual(wallet);
    expect((await service.begin(quiz, true, db)).id).not.toBe(attempt.id);
  } finally {
    await db.closeAsync?.();
    unlinkSync(path);
    rmdirSync(directory);
  }
}, 30000);

it('credits the embedded introductions on upgrade without issuing attempts or crediting the wallet twice', async () => {
  const db = createInMemoryDatabase();
  try {
    await runMigrations(db);
    await seedCurriculum(db);
    const owner = (await localLearnerService.saveProfile('Returning learner', '', db)).profile_id;
    const old = approvedCurriculum.flatMap(m => m.topics).filter(t => !t.id.endsWith('-intro'));
    expect(old).toHaveLength(15);
    for (const topic of old) {
      await db.runAsync("INSERT INTO activity_attempts(attempt_id, learner_profile_id, activity_id, result_status, attempted_at) VALUES (?,?,?,'completed',?)",
        ['old-' + topic.id, owner, topic.id, '2026-01-01T00:00:00.000Z']);
    }
    await backfillRewards(db, owner);
    const before = await readWallet(owner, db);
    const original = await db.getAllAsync('SELECT * FROM activity_attempts ORDER BY attempt_id');
    await seedCurriculum(db);
    await backfillRewards(db, owner);
    expect((await localLearnerService.getCompletedTopicIds(db)).size).toBe(17);
    for (const position of ['upper','lower','virama']) {
      const id = 'checkpoint-v1-topic-kudlit-' + position;
      expect((await service.begin(id, false, db)).setId).toBe(id);
    }
    expect(await db.getAllAsync('SELECT * FROM activity_attempts ORDER BY attempt_id')).toEqual(original);
    expect(await readWallet(owner, db)).toEqual(before);
    await localLearnerService.completeTopic('topic-kudlit-intro', db, owner);
    const reviewed = await readWallet(owner, db);
    await localLearnerService.completeTopic('topic-kudlit-intro', db, owner);
    await backfillRewards(db, owner);
    expect(await readWallet(owner, db)).toEqual(reviewed);
    expect(await db.getAllAsync('SELECT * FROM activity_attempts')).toHaveLength(16);
  } finally { await db.closeAsync?.(); }
});
