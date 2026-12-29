import { createContext, useCallback, useContext } from 'react';
import { readWorkspaceStatus, type WorkspaceStatus } from '../../application/cloud/workspaceStatus';
import { useCloudRead } from '../progress/useCloudRead';
import { useCloudServices } from './services';

export type WorkspaceView = {
  status?: WorkspaceStatus;
  refresh(): Promise<unknown>;
  refreshing: boolean;
};
export const WorkspaceContext = createContext<WorkspaceView | null>(null);

export function useWorkspaceStatus(): WorkspaceView {
  const shared = useContext(WorkspaceContext);
  const { workspaces } = useCloudServices();
  // Preview screens outside the learner layout read their own fixture services.
  const { result, refresh, refreshing } = useCloudRead(useCallback(async () => ({
    ok: true as const, data: await readWorkspaceStatus(workspaces),
  }), [workspaces]), false, !shared);
  const status = result && (result.ok ? result.data : { memberships: result, requests: result });
  return shared ?? { status, refresh, refreshing };
}
