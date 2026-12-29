import type { CloudServices } from './contracts';

type SyncDependencies = {
  active(): Promise<{ profile_id: string; auth_user_id: string | null } | null>;
  upload(profileId: string): Promise<void>;
  progress: CloudServices['progress'];
  online(): boolean;
};

//skip sync when offline or already syncing
export function createSyncTasks({ active, upload, progress, online }: SyncDependencies) {
  let pending = false;
  return {
    async recover() {
      if (!online()) return;
      try {
        if ((await active())?.auth_user_id && online()) return await progress.sync();
      } catch {}
    },
    async backup() {
      if (pending || !online()) return;
      pending = true;
      try {
        const learner = await active();
        if (learner?.auth_user_id && online()) await upload(learner.profile_id);
      } catch {}
      finally { pending = false; }
    },
  };
}
