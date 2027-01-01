import { validCapacity, workspace as workspacePolicy } from '../../constants/accountPolicy';
import type { CloudGateway } from '../../data/cloud/gateway';
import type { CloudServices, JoinRequestOutcome, Result } from './contracts';
import { discoverWorkspaces, requestPublicWorkspace, type LobbyCache } from './workspaceDiscovery';
import { parseJoinRequest } from './joinRequests';
import { array, field, joined, object, parseWorkspace } from './workspaceReceipts';

export function workspaceService(
  mentor: CloudGateway,
  learner: (required: boolean) => Promise<CloudGateway | null>,
  attempt: <T>(operation: () => Promise<T>) => Promise<Result<T>>,
  cache?: LobbyCache,
): CloudServices['workspaces'] {
  async function requiredLearner() {
    const client = await learner(true);
    if (!client) throw { code: 'learner_login_required' };
    return client;
  }
  return {
    discover: () => discoverWorkspaces(() => attempt(async () => (await requiredLearner()).discover()), cache),
    requestPublic: (id, operation) => attempt(async () =>
      requestPublicWorkspace(await requiredLearner(), id, operation)),
    requestJoin: (code, operationId) => attempt(async (): Promise<JoinRequestOutcome> => {
      const client = await requiredLearner();
      const normalized = code.trim().toUpperCase();
      const row = object(normalized.startsWith('ENROLL-')
        ? await client.redeem(normalized)
        : await client.requestJoin(normalized, operationId));
      if (row.kind === 'already_member') {
        const member = joined(row.joined);
        if (!member.membership.is_active || member.workspace.status !== 'active') throw new Error('Inactive membership receipt');
        return { kind: row.kind, joined: member };
      }
      if (row.kind !== 'request_submitted' && row.kind !== 'already_pending') throw new Error('Invalid request outcome');
      const request = parseJoinRequest(row.request);
      if (request.status !== 'pending') throw new Error('Invalid pending receipt');
      return { kind: row.kind, request };
    }),
    myRequests: () => attempt(async () => {
      const client = await learner(false);
      return client ? array(await client.myRequests(), parseJoinRequest) : [];
    }),
    pendingRequests: id => attempt(async () => array(await mentor.pendingRequests(id), parseJoinRequest)),
    reviewRequest: (id, decision) => attempt(async () => {
      const row = object(await mentor.review(id, decision));
      const request = parseJoinRequest(row.request);
      if (request.status !== decision) throw new Error('Invalid review receipt');
      if (decision === 'approved') {
        const m = object(row.membership);
        if (m.is_active !== true || m.learner_profile_id !== request.learner_profile_id || m.workspace_id !== request.workspace_id)
          throw new Error('Missing approved membership');
      }
      return request;
    }),
    update: (id, name, status, capacity, visibility) => attempt(async () => {
      if (capacity !== undefined && !validCapacity(capacity)) throw { code: 'invalid_capacity' };
      const workspace = parseWorkspace(await mentor.updateWorkspace(id, name.trim(), status, capacity, visibility));
      if (workspace.workspace_id !== id || (visibility && workspace.visibility !== visibility)) throw { code: 'unavailable' };
      return workspace;
    }),
    members: id => attempt(async () => array(await mentor.members(id), item => {
      const row = object(item);
      if (typeof row.active !== 'boolean') throw new Error('Invalid member');
      return { profileId: field(row, 'profileId'), displayName: field(row, 'displayName'), active: row.active };
    })),
    recoveryHelper: id => attempt(async () => { await (await requiredLearner()).recoveryHelper(id); }),
    inviteLearner: (id, publicId) => attempt(async () => {
      const code = await mentor.invite(id, publicId);
      if (typeof code !== 'string') throw new Error('Invalid enrollment code');
      return code;
    }),
    mentorRecovery: (id, profile, revoke) => attempt(async () => {
      const value = await mentor.mentorRecovery(id, profile, revoke);
      return revoke ? {} : { public_id: field(object(value), 'public_id'), secret: field(object(value), 'secret') };
    }),
    setMemberActive: (id, profile, active) => attempt(async () => { await mentor.setActive(id, profile, active); }),
    listOwned: () => attempt(async () => array(await mentor.owned(), parseWorkspace)),
    create: (name, capacity, visibility) => attempt(async () => {
      if (capacity !== undefined && !validCapacity(capacity)) throw { code: 'invalid_capacity' };
      // Keep the original one-argument RPC for clients using the database default.
      const workspace = parseWorkspace(await mentor.createWorkspace(name.trim(),
        capacity ?? (workspacePolicy.defaultCapacity === 30 ? undefined : workspacePolicy.defaultCapacity), visibility));
      if (visibility && workspace.visibility !== visibility) throw { code: 'unavailable' };
      return workspace;
    }),
    details: id => attempt(async () => parseWorkspace(await mentor.details(id))),
    join: code => attempt(async () => joined(await (await requiredLearner()).join(code.trim().toUpperCase()))),
    leave: membership => attempt(async () => {
      if (!membership.is_active) throw { code: 'inactive' };
      const client = await requiredLearner();
      const receipt = object(await client.leave(membership.membership_id, membership.joined_at));
      if (receipt.membership_id !== membership.membership_id || receipt.workspace_id !== membership.workspace_id ||
          receipt.is_active !== false || !Number.isFinite(Date.parse(field(receipt, 'left_at')))) {
        throw new Error('Invalid departure receipt');
      }
    }),
    memberships: () => attempt(async () => {
      const client = await learner(false);
      return client ? array(await client.memberships(), joined) : [];
    }),
  };
}
