import type { CloudServices, JoinedWorkspace, JoinRequest, Result } from './contracts';
import { storage } from '../../data/cloud/sessionStorage';

export type WorkspaceStatus = {
  memberships: Result<JoinedWorkspace[]>;
  requests: Result<{ requests: JoinRequest[]; approved: string[] }>;
};

export const activeMembership = (item: JoinedWorkspace) =>
  item.membership.is_active && item.workspace.status === 'active';

export async function readWorkspaceStatus(workspaces: CloudServices['workspaces']): Promise<WorkspaceStatus> {
  const [memberships, history] = await Promise.all([
    workspaces.memberships(),
    workspaces.myRequests?.() ?? { ok: true as const, data: [] },
  ]);
  if (!history.ok) return { memberships, requests: history };
  // The server returns newest first. An earlier approval cannot supersede a new request.
  const requests = history.data.filter((r, i, rows) => rows.findIndex(other => other.workspace_id === r.workspace_id) === i);
  if (!memberships.ok && requests.some(r => r.status === 'approved')) return { memberships, requests: memberships };
  const active = memberships.ok ? memberships.data.filter(activeMembership) : [];
  const approved = requests.filter(r => r.status === 'approved' && active.some(m =>
    m.workspace.workspace_id === r.workspace_id && m.membership.learner_profile_id === r.learner_profile_id
  )).map(r => r.request_id);
  return { memberships, requests: { ok: true, data: { requests, approved } } };
}

// Request IDs are unique across learners and change on re-enrollment.
const acknowledged = new Set<string>();
const noticeKey = (id: string) => 'baya.approval.' + id;
export async function nextApproval(ids: string[]) {
  for (const id of ids) {
    if (acknowledged.has(id)) continue;
    try {
      if (await storage.getItem(noticeKey(id))) acknowledged.add(id);
    } catch { /* Storage is optional for presentation. */ }
    if (!acknowledged.has(id)) return id;
  }
}

export async function acknowledgeApproval(id: string) {
  acknowledged.add(id);
  try { await storage.setItem(noticeKey(id), '1'); } catch { /* Keep the in-memory acknowledgement. */ }
}
