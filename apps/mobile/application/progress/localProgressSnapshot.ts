import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import { workspaceCurriculum } from './workspaceCurriculum';
import { APPROVED_CONTENT_VERSION_ID } from '../../content/approvedCurriculum';
import { getReadyDatabase } from '../services/localDatabase';
import { localLearnerService } from '../services/localLearnerService';
import type { DatabaseConnection } from '../../data/database/types';
import type { ProgressSnapshot } from './contracts';

export async function readProgressSnapshot(override?: DatabaseConnection): Promise<ProgressSnapshot> {
  const db = override ?? await getReadyDatabase();
  const learner = await localLearnerService.getActiveLearner(db);
  if (!learner) throw { code: 'learner_required' };
  const approved = new Set(workspaceCurriculum.flatMap(m => m.topics.map(t => t.id)));
  const rows = await learnerRepository.firstCompletions(db, learner.profile_id);
  return {
    localProfileId: learner.profile_id,
    authUserId: learner.auth_user_id,
    displayName: learner.display_name,
    version: APPROVED_CONTENT_VERSION_ID,
    completed: rows.filter(row => approved.has(row.activity_id)).map(row => {
      if (!Number.isFinite(Date.parse(row.completed_at))) throw new Error('Invalid saved completion timestamp');
      return { topicKey: row.activity_id, completedAt: new Date(row.completed_at).toISOString() };
    }),
  };
}
