import React, { useCallback, useEffect, useRef, useState } from 'react';
import { startCloudSync } from '../../application/cloud/runtime';
import type { WorkspaceStatus } from '../../application/cloud/workspaceStatus';
import { useCloudServices } from './services';
import { WorkspaceContext } from './workspaceStatus';

export function LearnerSyncProvider({ children }: React.PropsWithChildren) {
  const services = useCloudServices();
  const [status, setStatus] = useState<WorkspaceStatus>();
  const [refreshing, setRefreshing] = useState(false);
  const sync = useRef<ReturnType<typeof startCloudSync> | null>(null);
  useEffect(() => {
    const session = startCloudSync(services, setStatus);
    sync.current = session;
    return () => { sync.current = null; session.stop(); };
  }, [services]);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try { await sync.current?.refresh(); } finally { setRefreshing(false); }
  }, []);
  return <WorkspaceContext.Provider value={{ status, refreshing, refresh }}>
    {children}
  </WorkspaceContext.Provider>;
}
