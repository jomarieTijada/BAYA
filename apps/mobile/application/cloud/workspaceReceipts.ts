import type { WorkspaceSummary, JoinedWorkspace } from './contracts';

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid cloud response');
  return value as Record<string, unknown>;
}
export function field(row: Record<string, unknown>, name: string): string {
  if (typeof row[name] !== 'string') throw new Error('Invalid cloud response');
  return row[name];
}
export function parseWorkspace(value: unknown): WorkspaceSummary {
  const row = object(value);
  if (row.visibility !== undefined && row.visibility !== 'private' && row.visibility !== 'public')
    throw new Error('Invalid workspace visibility');
  return {
    visibility: row.visibility ?? 'private',
    workspace_id: field(row, 'workspace_id'), mentor_profile_id: field(row, 'mentor_profile_id'),
    workspace_code: field(row, 'workspace_code'), workspace_name: field(row, 'workspace_name'),
    learner_capacity: typeof row.learner_capacity === 'number' ? row.learner_capacity : undefined,
    status: field(row, 'status'), created_at: field(row, 'created_at'),
    ...(typeof row.learnerCount === 'number' && { learnerCount: row.learnerCount }),
    ...(typeof row.pendingCount === 'number' && { pendingCount: row.pendingCount }),
  };
}
export function joined(value: unknown): JoinedWorkspace {
  const row = object(value); const m = object(row.membership);
  if (typeof m.is_active !== 'boolean' || typeof row.alreadyJoined !== 'boolean') throw new Error('Invalid membership');
  return { workspace: parseWorkspace(row.workspace), alreadyJoined: row.alreadyJoined,
    membership: { membership_id: field(m, 'membership_id'), learner_profile_id: field(m, 'learner_profile_id'),
      workspace_id: field(m, 'workspace_id'), joined_at: field(m, 'joined_at'),
      last_synced_at: m.last_synced_at === null ? null : field(m, 'last_synced_at'),
      is_active: m.is_active } };
}
export function array<T>(value: unknown, parse: (v: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error('Invalid cloud list');
  return value.map(parse);
}
