/**
 * apps/mobile/data/database/repositories/workspaceRepository.ts
 *
 * Repository for Workspaces and Workspace Memberships.
 * Parameterized queries only.
 */

import { getDatabaseConnection } from '../connection';
import type {
  DatabaseConnection,
  Workspace,
  WorkspaceMembership,
  WorkspaceStatus,
  WorkspaceVisibility,
} from '../types';

export interface CreateWorkspaceInput {
  workspace_id: string;
  mentor_profile_id: string;
  workspace_code: string;
  workspace_name: string;
  visibility?: WorkspaceVisibility;
  status: WorkspaceStatus | string;
  created_at?: string;
}

export interface JoinWorkspaceResult {
  membership: WorkspaceMembership;
  workspace: Workspace;
}

export const workspaceRepository = {
  // Cache only the last public names and opaque IDs. Never persist request status or codes.
  async saveLobby(learnerId: string, rows: Pick<Workspace, 'workspace_id' | 'workspace_name'>[], dbOverride?: DatabaseConnection) {
    const db = dbOverride ?? await getDatabaseConnection();
    const summaries = rows.map(({ workspace_id, workspace_name }) => ({ workspace_id, workspace_name }));
    await db.runAsync(
      'INSERT INTO workspace_lobby_cache VALUES (?, ?) ON CONFLICT(learner_id) DO UPDATE SET summaries=excluded.summaries',
      [learnerId, JSON.stringify(summaries)]
    );
  },

  async readLobby(learnerId: string, dbOverride?: DatabaseConnection): Promise<unknown> {
    const db = dbOverride ?? await getDatabaseConnection();
    const row = await db.getFirstAsync<{ summaries: string }>(
      'SELECT summaries FROM workspace_lobby_cache WHERE learner_id=?', [learnerId]
    );
    return row ? JSON.parse(row.summaries) : null;
  },

  /**
   * Find a workspace by its unique code.
   */
  async getWorkspaceByCode(
    workspaceCode: string,
    dbOverride?: DatabaseConnection
  ): Promise<Workspace | null> {
    const db = dbOverride || (await getDatabaseConnection());
    return db.getFirstAsync<Workspace>(
      'SELECT workspace_id, mentor_profile_id, workspace_code, workspace_name, visibility, status, created_at FROM workspaces WHERE workspace_code = ?;',
      [workspaceCode]
    );
  },

  /**
   * Find a workspace by its ID.
   */
  async getWorkspaceById(
    workspaceId: string,
    dbOverride?: DatabaseConnection
  ): Promise<Workspace | null> {
    const db = dbOverride || (await getDatabaseConnection());
    return db.getFirstAsync<Workspace>(
      'SELECT workspace_id, mentor_profile_id, workspace_code, workspace_name, visibility, status, created_at FROM workspaces WHERE workspace_id = ?;',
      [workspaceId]
    );
  },

  /**
   * Create a new workspace.
   */
  async createWorkspace(
    input: CreateWorkspaceInput,
    dbOverride?: DatabaseConnection
  ): Promise<Workspace> {
    const db = dbOverride || (await getDatabaseConnection());
    const createdAt = input.created_at || new Date().toISOString();

    await db.runAsync(
      `INSERT INTO workspaces (
        workspace_id, mentor_profile_id, workspace_code, workspace_name, visibility, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        input.workspace_id,
        input.mentor_profile_id,
        input.workspace_code,
        input.workspace_name,
        input.visibility ?? 'private',
        input.status,
        createdAt,
      ]
    );

    return {
      workspace_id: input.workspace_id,
      mentor_profile_id: input.mentor_profile_id,
      workspace_code: input.workspace_code,
      workspace_name: input.workspace_name,
      visibility: input.visibility ?? 'private',
      status: input.status,
      created_at: createdAt,
    };
  },

  /**
   * Enroll a learner in a workspace using the workspace code.
   */
  async joinWorkspace(
    learnerProfileId: string,
    workspaceCode: string,
    membershipId: string,
    dbOverride?: DatabaseConnection
  ): Promise<JoinWorkspaceResult> {
    const db = dbOverride || (await getDatabaseConnection());
    const workspace = await this.getWorkspaceByCode(workspaceCode, db);

    if (!workspace) {
      throw new Error(`Workspace with code "${workspaceCode}" not found.`);
    }

    const joinedAt = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO workspace_memberships(membership_id,learner_profile_id,workspace_id,joined_at,last_synced_at,is_active)
       VALUES(?,?,?,?,NULL,1) ON CONFLICT(learner_profile_id,workspace_id) DO NOTHING`,
      [membershipId,learnerProfileId,workspace.workspace_id,joinedAt]
    );
    const membership = await db.getFirstAsync<WorkspaceMembership>(
      'SELECT * FROM workspace_memberships WHERE learner_profile_id=? AND workspace_id=?',
      [learnerProfileId,workspace.workspace_id]
    );
    if (!membership) throw new Error('Unable to read workspace membership.');
    return { membership, workspace };
  },

  /**
   * Get all active workspaces a learner is enrolled in.
   */
  async getLearnerWorkspaces(
    learnerProfileId: string,
    dbOverride?: DatabaseConnection
  ): Promise<(Workspace & { membership_id: string; joined_at: string; last_synced_at: string | null })[]> {
    const db = dbOverride || (await getDatabaseConnection());
    return db.getAllAsync<Workspace & { membership_id: string; joined_at: string; last_synced_at: string | null }>(
      `SELECT w.workspace_id, w.mentor_profile_id, w.workspace_code, w.workspace_name, w.visibility, w.status, w.created_at,
              wm.membership_id, wm.joined_at, wm.last_synced_at
       FROM workspace_memberships wm
       JOIN workspaces w ON w.workspace_id = wm.workspace_id
       WHERE wm.learner_profile_id = ? AND wm.is_active = 1
       ORDER BY wm.joined_at DESC;`,
      [learnerProfileId]
    );
  },
};
