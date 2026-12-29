import type { CloudGateway } from '../../data/cloud/gateway';
import type { LobbyWorkspace, Result, WorkspaceLobby } from './contracts';
import { array, field, object } from './workspaceReceipts';

export type LobbyCache = {
  owner(): Promise<string | null>;
  saveLobby(id: string, rows: LobbyWorkspace[]): Promise<void>;
  readLobby(id: string): Promise<unknown>;
};

function summary(value: unknown) {
  const row = object(value);
  return { workspace_id: field(row, 'workspace_id'), workspace_name: field(row, 'workspace_name') };
}

function publicWorkspace(value: unknown): LobbyWorkspace {
  const row = object(value);
  const status = row.membership;
  if (row.visibility !== 'public' || (status !== 'none' && status !== 'pending' &&
      status !== 'joined' && status !== 'rejected' && status !== 'inactive')) {
    throw { code: 'unavailable' };
  }
  return { ...summary(row), membership: status };
}

export function searchWorkspaces(rows: LobbyWorkspace[], query: string) {
  const name = query.trim().normalize().toLowerCase();
  return rows.filter(row => row.workspace_name.normalize().toLowerCase().includes(name));
}

export async function discoverWorkspaces(
  load: () => Promise<Result<unknown>>, cache?: LobbyCache
): Promise<Result<WorkspaceLobby>> {
  const owner = await cache?.owner().catch(() => null);
  const result = await load();
  if (result.ok) {
    let workspaces;
    try { workspaces = array(result.data, publicWorkspace); }
    catch { return { ok: false, code: 'unavailable' }; }
    if (owner && cache) {
      if (await cache.owner().catch(() => null) !== owner) return { ok: false, code: 'account_mismatch' };
      await cache.saveLobby(owner, workspaces).catch(() => undefined);
    }
    return { ok: true, data: { cached: false, workspaces } };
  }
  if (owner && cache && (result.code === 'offline' || result.code === 'network')) {
    try {
      const saved = await cache.readLobby(owner);
      if (saved && await cache.owner() === owner) {
        const workspaces = array(saved, row => ({ ...summary(row), membership: 'unknown' as const }));
        return { ok: true, data: { cached: true, workspaces } };
      }
    } catch { /* A missing or damaged cache must not mask the connection error. */ }
  }
  return result;
}

export async function requestPublicWorkspace(client: CloudGateway, id: string, operation: string) {
  const kind = await client.requestPublic(id, operation);
  if (kind === 'already_member') return 'joined' as const;
  if (kind === 'request_submitted' || kind === 'already_pending') return 'pending' as const;
  throw { code: 'unavailable' };
}
