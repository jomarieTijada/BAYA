import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { approvedCurriculum } from '../../../content/approvedCurriculum';
import type { DatabaseConnection } from '../../../data/database/types';
import { seedCurriculum } from '../../../data/database/seed';
import { localLearnerService } from '../../services/localLearnerService';
import { runMigrations } from '../../services/localDatabase';
import { openPilot, submitPilot } from '../progress';
import { current } from '../session';

// Exercise the real production gate in the native Jest runtime.
jest.mock('../../wordRecognition/gates', () => {
  const { Platform } = jest.requireActual('react-native');
  const os = Platform.OS;
  const dev = Object.getOwnPropertyDescriptor(global, '__DEV__')!;
  try {
    Platform.OS = 'web';
    Object.defineProperty(global, '__DEV__', { configurable: true, value: false });
    const gate = jest.requireActual('../../wordRecognition/gates');
    return {
      ...gate,
      canPractice: (modules: unknown[]) => {
        try {
          Platform.OS = 'web';
          return gate.canPractice(modules);
        } finally {
          Platform.OS = os;
        }
      },
    };
  } finally {
    Platform.OS = os;
    Object.defineProperty(global, '__DEV__', dev);
  }
});

it('isolates pilot resume, stale writes, legacy attempts, and learner switches in SQLite', async () => {
  const raw = new DatabaseSync(':memory:');
  const db: DatabaseConnection = {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params = []) {
      const r = raw.prepare(sql).run(...(params as SQLInputValue[]));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    async getFirstAsync<T>(sql: string, params: unknown[] = []) {
      return (raw.prepare(sql).get(...(params as SQLInputValue[])) as T) ?? null;
    },
    async getAllAsync<T>(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async withTransactionAsync<T>(fn: (tx: DatabaseConnection) => Promise<T>) {
      raw.exec('BEGIN');
      try {
        const result = await fn(db);
        raw.exec('COMMIT');
        return result;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  try {
    await runMigrations(db);
    await seedCurriculum(db);
    const register = async (name: string) => {
      const { profile_id: id } = await localLearnerService.saveProfile(name, '', db, true);
      expect(await openPilot(db)).toBeNull();
      for (const t of approvedCurriculum.flatMap((m) => m.topics)) {
        await db.runAsync(
          'INSERT INTO activity_attempts(attempt_id,learner_profile_id,activity_id,result_status,attempted_at) VALUES (?,?,?,?,?)',
          [id + t.id, id, t.id, 'completed', new Date().toISOString()]
        );
      }
    };
    await register('Pilot A');
    const initial = (await openPilot(db))!;
    expect(initial.preview).toBe(false);
    await expect(submitPilot(initial, 's1', { type: 'next', values: [] }, db)).rejects.toThrow('access');
    let state = await submitPilot(initial, 'p1', { type: 'next', values: [] }, db);
    await expect(submitPilot(initial, 'p1', { type: 'next', values: [] }, db)).rejects.toThrow('moved on');
    expect((await openPilot(db))!.runs[0].cursor).toBe(1);
    const before = raw.prepare("SELECT * FROM local_app_state WHERE state_key NOT LIKE 'word-level:%'").all();
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] as const) {
      let item;
      while ((item = current(state.runs.find((r) => r.topic === id)!))) {
        state = await submitPilot(state, id, { type: 'next', values: item.answer }, db);
      }
    }
    expect((await openPilot(db))!.runs[5].completed).toBe(true);
    expect(
      raw.prepare("SELECT * FROM local_app_state WHERE state_key NOT LIKE 'word-level:%'").all()
    ).toEqual(before);
    expect(raw.prepare('SELECT * FROM activity_attempts').all()).toHaveLength(17);
    expect(raw.prepare('SELECT * FROM word_practice_attempts').all()).toHaveLength(0);
    await register('Pilot B');
    await expect(submitPilot(state, 's1', { type: 'next', values: [] }, db)).rejects.toThrow('access');
    expect((await openPilot(db))!.runs[0].cursor).toBe(0);
  } finally {
    raw.close();
  }
});
