import { getReadyDatabase } from './localDatabase';
import { isOpfsLockConflictError } from '../../data/database/connection';

export async function initializeLocalLearning() {
  await getReadyDatabase();
}

export function isLocalStorageBusy(error: unknown) {
  return isOpfsLockConflictError(error);
}
