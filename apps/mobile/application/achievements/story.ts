import { getReadyDatabase } from '../services/localDatabase';
import { achievementRepository } from '../../data/database/repositories/achievementRepository';
import { localLearnerService } from '../services/localLearnerService';
import { recordAchievementEvent } from './service';

// Capture ownership and replay eligibility at open, even if the learner changes before the final page.
export async function openStory() {
  const learner = await localLearnerService.getActiveLearner();
  if (!learner) return;
  const id = learner.profile_id;
  const seen = await achievementRepository.hasEvent(await getReadyDatabase(), id, 'story');
  return async (settingsReplay: boolean) => {
    await recordAchievementEvent(id, 'story', 'five-pages-v1');
    if (settingsReplay && seen) await recordAchievementEvent(id, 'replay', 'settings-five-pages-v1');
  };
}
