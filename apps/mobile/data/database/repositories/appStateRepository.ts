import type { DatabaseConnection } from '../types';

export const assessmentPrefix = (profileId: string) => 'character_assessment:v1:' + profileId + ':';
export const resumeKey = (profileId: string, topicId: string) => 'activity_resume:' + profileId + ':' + topicId;

export const appState = {
  async read(db: DatabaseConnection, key: string) {
    const row = await db.getFirstAsync<{ state_value: string }>(
      'SELECT state_value FROM local_app_state WHERE state_key = ?;', [key]);
    return row?.state_value;
  },
  list(db: DatabaseConnection, prefix: string) {
    return db.getAllAsync<{ state_value: string }>(
      'SELECT state_value FROM local_app_state WHERE state_key LIKE ?;', [prefix + '%']);
  },
  async save(db: DatabaseConnection, key: string, value: string) {
    await db.runAsync('INSERT INTO local_app_state (state_key, state_value) VALUES (?, ?) ON CONFLICT(state_key) DO UPDATE SET state_value = excluded.state_value;', [key, value]);
  },
  async replace(db: DatabaseConnection, key: string, value: string) {
    await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)', [key, value]);
  },
  async insertMissing(db: DatabaseConnection, key: string, value: string | number | null) {
    await db.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)', [key, value]);
  },
  async remove(db: DatabaseConnection, key: string) {
    await db.runAsync('DELETE FROM local_app_state WHERE state_key = ?;', [key]);
  },
  async removeIfEqual(db: DatabaseConnection, key: string, value: string) {
    await db.runAsync('DELETE FROM local_app_state WHERE state_key=? AND state_value=?', [key, value]);
  },
  randomId(db: DatabaseConnection) {
    return db.getFirstAsync<{ id: string }>('SELECT lower(hex(randomblob(16))) AS id;');
  },
};
