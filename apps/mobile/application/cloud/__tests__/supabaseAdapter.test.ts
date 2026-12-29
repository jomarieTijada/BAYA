import { createCloudGateway } from '../../../data/cloud/gateway';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createCloudServices } from '../cloudServices';
import { cloudFailure } from '../failure';
import { readCloudConfig } from '../../../data/cloud/config';

const workspace = { workspace_id: 'w1', mentor_profile_id: 'm1', workspace_name: 'Class', workspace_code: 'BAYA-ABCDEF123456', status: 'active', created_at: '2026-10-21' };
const membership = { membership_id: 'j1', learner_profile_id: 'p1', workspace_id: 'w1', joined_at: '2026-10-21', last_synced_at: null, is_active: true };
const joined = { workspace, membership, alreadyJoined: false };
function mockClient() {
  const auth = {
    mfa: { getAuthenticatorAssuranceLevel: jest.fn().mockResolvedValue({data:{currentAuthenticationMethods:[{method:'otp'}]},error:null}) },
    signInWithOtp: jest.fn().mockResolvedValue({error:null}),
    getSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
    getUser: jest.fn().mockResolvedValue({data:{user:{id:'cloud-user',email:'learner@example.test',email_confirmed_at:'2026-10-22'}}}), signInWithPassword: jest.fn(), signUp: jest.fn(), verifyOtp: jest.fn(),
    resend: jest.fn(), resetPasswordForEmail: jest.fn(), updateUser: jest.fn(),
    signOut: jest.fn().mockResolvedValue({ error: null }),
    signInAnonymously: jest.fn().mockResolvedValue({ data: {session:{user:{id:'cloud-user'}}}, error: null }),
  };
  const rpc = jest.fn().mockResolvedValue({ data: joined, error: null });
  const from = jest.fn().mockReturnValue({select:()=>({eq:()=>({single:async()=>({data:{profile_id:'p1',role:'learner'}})})})});
  return { auth, rpc, from, client: { auth, rpc, from } as unknown as SupabaseClient };
}
function setup() {
  const mentor = mockClient(); const learner = mockClient(); const recovery = mockClient();
  const activeLearner = jest.fn().mockResolvedValue({ profile_id: 'local-one', display_name: 'Learner' });
  const learnerClient = jest.fn().mockReturnValue(createCloudGateway(learner.client));
  const service = createCloudServices({ mentor: createCloudGateway(mentor.client), learnerClient, recoveryClient: () => createCloudGateway(recovery.client), activeLearner, bindLearner: async () => {} });
  return { service, mentor, learner, recovery, activeLearner, learnerClient };
}
it('does not create anonymous users while reading memberships', async () => {
  const { service, learner } = setup();
  expect(await service.workspaces.memberships()).toEqual({ ok: true, data: [] });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
  expect(learner.rpc).not.toHaveBeenCalled();
});
it('requires account sign-in before joining on a fresh installation', async () => {
  const { service, learner } = setup();
  expect(await service.workspaces.join(workspace.workspace_code)).toEqual({ ok: false, code: 'learner_login_required' });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
  expect(learner.rpc).not.toHaveBeenCalled();
});
it('does not fall back to mentor identity when no active learner exists', async () => {
  const { service, activeLearner, learnerClient } = setup(); activeLearner.mockResolvedValue(null);
  expect(await service.workspaces.join(workspace.workspace_code)).toEqual({ ok: false, code: 'learner_required' });
  expect(learnerClient).not.toHaveBeenCalled();
});
it('resolves a separate session namespace after switching local learners', async () => {
  const { service, activeLearner, learnerClient } = setup();
  await service.workspaces.memberships();
  activeLearner.mockResolvedValue({ profile_id: 'local-two', display_name: 'Other' });
  await service.workspaces.memberships();
  expect(learnerClient.mock.calls).toEqual([['local-one'], ['local-two']]);
});
it('reuses existing learner auth and propagates denied membership', async () => {
  const { service, learner } = setup();
  learner.auth.getSession.mockResolvedValue({ data: { session: {} }, error: null });
  learner.rpc.mockResolvedValue({ error: { code: '42501' } });
  expect(await service.workspaces.join(workspace.workspace_code)).toEqual({ ok: false, code: 'unauthorized' });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
});
it('uses server workspace output and rejects malformed responses', async () => {
  const { service, mentor } = setup(); mentor.rpc.mockResolvedValue({ data: { ...workspace, learnerCount: 3 }, error: null });
  expect(await service.workspaces.create(' Class ')).toEqual({ ok: true, data: { ...workspace, visibility: 'private', learnerCount: 3 } });
  expect(mentor.rpc).toHaveBeenCalledWith('create_workspace', { p_name: 'Class' });
  mentor.rpc.mockResolvedValue({ data: { workspace_code: 'fake' }, error: null });
  expect((await service.workspaces.create('Class')).ok).toBe(false);
});
it('requires a provider challenge and does not store passwords in it', async () => {
  const { service, mentor } = setup();
  mentor.auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  const result = await service.auth.register('Name', 'mentor@example.test', 'password123');
  expect(result.ok && result.data.kind).toBe('otp');
  if (!result.ok || result.data.kind !== 'otp') throw new Error('Missing challenge');
  mentor.auth.verifyOtp.mockResolvedValue({ error: null });
  expect(await service.auth.verify(result.data.challenge.id, '123456')).toEqual({ ok: true, data: { kind: 'authenticated' } });
  expect(mentor.auth.verifyOtp).toHaveBeenCalledWith({ email: 'mentor@example.test', token: '123456', type: 'email' });
  expect(await service.auth.verify(result.data.challenge.id, '123456')).toEqual({ ok: false, code: 'expired_code' });
});
it('propagates wrong-password failures without sending OTP', async () => {
  const { service, mentor, recovery } = setup(); recovery.auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } });
  expect(await service.auth.login('x@y.test', 'wrong')).toEqual({ ok: false, code: 'credentials' });
  expect(mentor.auth.resend).not.toHaveBeenCalled();
});
it('does not fabricate an OTP challenge for an obscured repeat signup', async () => {
  const { service, mentor } = setup();
  mentor.auth.signUp.mockResolvedValue({ data: { session: null, user: { identities: [] } }, error: null });
  expect(await service.auth.register('Name', 'mentor@example.test', 'password123')).toEqual({ ok: false, code: 'exists' });
  expect(mentor.auth.resend).not.toHaveBeenCalled();
});
it('returns no session for signed-out mentor and refuses anonymous mentor access', async () => {
  const { service, mentor } = setup();
  expect(await service.auth.session()).toEqual({ ok: true, data: null });
  mentor.auth.getSession.mockResolvedValue({ data: { session: {} }, error: null });
  mentor.auth.getUser.mockResolvedValue({ data: { user: { id: 'learner', is_anonymous: true } }, error: null });
  expect(await service.auth.session()).toEqual({ ok: false, code: 'unauthorized' });
  expect(mentor.from).not.toHaveBeenCalled();
});
it('uses ephemeral recovery auth, updates only after OTP, and clears recovery session', async () => {
  const { service, recovery, mentor } = setup();
  recovery.auth.verifyOtp.mockResolvedValue({ error: null }); recovery.auth.updateUser.mockResolvedValue({ error: null });
  expect(await service.auth.completePasswordReset!('x@y.test', '123456', 'new-password')).toEqual({ ok: true, data: undefined });
  expect(recovery.auth.verifyOtp).toHaveBeenCalledWith({ email: 'x@y.test', token: '123456', type: 'recovery' });
  expect(recovery.auth.updateUser).toHaveBeenCalledWith({ password: 'new-password' });
  expect(recovery.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(mentor.auth.verifyOtp).not.toHaveBeenCalled();
});

describe('mentor profile restoration', () => {
  function authenticated() {
    const state = setup();
    state.mentor.auth.getSession.mockResolvedValue({ data: { session: {} }, error: null });
    state.mentor.auth.getUser.mockResolvedValue({ data: { user: { id: 'mentor-user', email: 'ana@example.test', is_anonymous: false, email_confirmed_at: '2026-10-24' } }, error: null });
    const maybeSingle = jest.fn();
    const query = { select: jest.fn(), eq: jest.fn(), maybeSingle };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    state.mentor.from.mockReturnValue(query);
    return { ...state, maybeSingle };
  }
  it.each([0, 1])('fails closed when mentor profile lookup %i is empty', async index => {
    const { service, maybeSingle, mentor } = authenticated();
    if (index === 1) maybeSingle.mockResolvedValueOnce({ data: { profile_id: 'p1' }, error: null });
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await service.auth.session()).toEqual({ ok: false, code: 'mentor_profile_missing' });
    expect(maybeSingle).toHaveBeenCalledTimes(index + 1);
    expect(mentor.rpc).not.toHaveBeenCalled();
  });
  it('restores only a complete verified mentor identity', async () => {
    const { service, maybeSingle } = authenticated();
    maybeSingle.mockResolvedValueOnce({ data: { profile_id: 'p1', display_name: 'Ana' }, error: null });
    maybeSingle.mockResolvedValueOnce({ data: { mentor_profile_id: 'm1' }, error: null });
    expect(await service.auth.session()).toEqual({ ok: true, data: { authUserId: 'mentor-user', profileId: 'p1', mentorProfileId: 'm1', displayName: 'Ana', email: 'ana@example.test' } });
  });
  it('does not disguise server failures as a missing profile', async () => {
    const { service, maybeSingle } = authenticated();
    maybeSingle.mockResolvedValueOnce({ data: null, error: { code: '42P01' } });
    expect(await service.auth.session()).toEqual({ ok: false, code: 'unavailable' });
  });
});
it('does not update a password after failed recovery verification', async () => {
  const { service, recovery } = setup(); recovery.auth.verifyOtp.mockResolvedValue({ error: { code: 'otp_expired' } });
  expect(await service.auth.completePasswordReset!('x@y.test', 'bad', 'new-password')).toEqual({ ok: false, code: 'expired_code' });
  expect(recovery.auth.updateUser).not.toHaveBeenCalled();
  expect(recovery.auth.signOut).toHaveBeenCalled();
});
it('maps safe provider failures without exposing raw messages', () => {
  expect(cloudFailure({ status: 429, message: 'private detail' })).toEqual({ ok: false, code: 'rate_limited' });
  expect(cloudFailure({ code: '42P01' })).toEqual({ ok: false, code: 'unavailable' });
  expect(cloudFailure({ code: 'P0001' })).toEqual({ ok: false, code: 'inactive' });
});
it('never replaces a bound learner identity when its session is missing', async () => {
  const { service, activeLearner, learner } = setup();
  activeLearner.mockResolvedValue({ profile_id: 'local-one', display_name: 'Learner', auth_user_id: 'original' });
  expect(await service.workspaces.join(workspace.workspace_code)).toEqual({ ok: false, code: 'learner_login_required' });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
  expect(learner.rpc).not.toHaveBeenCalled();
});
it('rejects a different authenticated identity before requesting membership', async () => {
  const { service, activeLearner, learner } = setup();
  activeLearner.mockResolvedValue({ profile_id: 'local-one', auth_user_id: 'original' });
  learner.auth.getSession.mockResolvedValue({ data: { session: {} } });
  expect(await service.workspaces.join(workspace.workspace_code)).toEqual({ ok: false, code: 'account_mismatch' });
  expect(learner.rpc).not.toHaveBeenCalled();
});
it.each([true,false])('submits a workspace request without a card (existing session: %s)', async existing => {
  const { service, learner } = setup();
  if(existing) learner.auth.getSession.mockResolvedValue({data:{session:{}}});
  learner.auth.getUser.mockResolvedValue({data:{user:{id:'cloud-user',is_anonymous:true}}});
  learner.rpc.mockResolvedValueOnce({data:{profile_id:'local-one'}})
    .mockResolvedValueOnce({data:{kind:'request_submitted',request:pendingRequest}});
  expect((await service.workspaces.requestJoin!(workspace.workspace_code)).ok).toBe(existing);
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
  if(existing) expect(learner.rpc).toHaveBeenCalledWith('request_workspace_join',{p_code:workspace.workspace_code});
});
const pendingRequest = { request_id: 'r1', workspace_id: 'w1', learner_profile_id: 'p1', display_name: 'Learner', workspace_name: 'Class', status: 'pending', requested_at: '2026-10-25T00:00:00Z', reviewed_at: null, reviewed_by: null };
it('submits only a code under verified learner identity, never a caller profile ID', async () => {
  const { service, learner, mentor } = setup();
  learner.auth.getSession.mockResolvedValue({data:{session:{}}});
  learner.rpc.mockResolvedValue({ data: { kind: 'request_submitted', request: pendingRequest } });
  const result = await service.workspaces.requestJoin!(' baya-abcdef123456 ');
  expect(result).toEqual({ ok: true, data: { kind: 'request_submitted', request: pendingRequest } });
  expect(learner.rpc).toHaveBeenCalledWith('request_workspace_join', { p_code: 'BAYA-ABCDEF123456' });
  expect(mentor.auth.signUp).not.toHaveBeenCalled();
  expect(mentor.rpc).not.toHaveBeenCalled();
});
it('checks approval receipts and does not accept approved status without an active membership', async () => {
  const { service, mentor } = setup();
  const request = { ...pendingRequest, status: 'approved', reviewed_at: '2026-10-25T01:00:00Z', reviewed_by: 'mentor' };
  mentor.rpc.mockResolvedValue({ data: { request, membership: null } });
  expect((await service.workspaces.reviewRequest!('r1', 'approved')).ok).toBe(false);
  mentor.rpc.mockResolvedValue({ data: { request, membership } });
  expect((await service.workspaces.reviewRequest!('r1', 'approved')).ok).toBe(true);
  expect(mentor.rpc).toHaveBeenCalledWith('review_workspace_join_request', { p_request_id: 'r1', p_decision: 'approved' });
});
it('does not create an anonymous identity simply to view status', async () => {
  const { service, learner } = setup();
  expect(await service.workspaces.myRequests!()).toEqual({ ok: true, data: [] });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
});
it('does not show a false empty status when a bound identity has lost its session', async () => {
  const { service, activeLearner, learner } = setup();
  activeLearner.mockResolvedValue({ profile_id: 'local-one', auth_user_id: 'lost-identity' });
  expect(await service.workspaces.myRequests!()).toEqual({ ok: false, code: 'learner_login_required' });
  expect(await service.workspaces.memberships()).toEqual({ ok: false, code: 'learner_login_required' });
  expect(learner.auth.signInAnonymously).not.toHaveBeenCalled();
});
it('accepts only public credentials and fails closed when configuration is missing', () => {
  expect(readCloudConfig()).toBeNull();
  expect(readCloudConfig('https://project.supabase.co', 'sb_publishable_public')).toEqual({ url: 'https://project.supabase.co', key: 'sb_publishable_public' });
  expect(() => readCloudConfig('https://project.supabase.co', 'sb_secret_private')).toThrow();
  expect(() => readCloudConfig('http://project.supabase.co', 'sb_publishable_public')).toThrow();
  const token = `header.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`;
  expect(() => readCloudConfig('https://project.supabase.co', token)).toThrow();
});
it('keeps known authorization denial distinct from offline connectivity', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
  try {
    expect(cloudFailure({ code: '42501' })).toEqual({ ok: false, code: 'unauthorized' });
    expect(cloudFailure({ status: 403 })).toEqual({ ok: false, code: 'unauthorized' });
    expect(cloudFailure({ code: 'session_not_found' })).toEqual({ ok: false, code: 'unauthorized' });
    expect(cloudFailure({ code: 'P0001' })).toEqual({ ok: false, code: 'inactive' });
    expect(cloudFailure(new Error('Connection lost'))).toEqual({ ok: false, code: 'offline' });
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

it('requires login OTP after ephemeral password verification and resends the login challenge', async () => {
 const { service, mentor, recovery } = setup();
 recovery.auth.signInWithPassword.mockResolvedValue({data:{session:{}},error:null});
 const result = await service.auth.login('mentor@example.test','password123');
 expect(mentor.auth.signInWithPassword).not.toHaveBeenCalled();
 expect(recovery.auth.signOut).toHaveBeenCalledWith({scope:'local'});
 expect(mentor.auth.signInWithOtp).toHaveBeenCalledWith({email:'mentor@example.test',options:{shouldCreateUser:false}});
 if(!result.ok || result.data.kind!=='otp') throw Error('OTP required');
 await service.auth.resend(result.data.challenge.id);
 expect(mentor.auth.signInWithOtp).toHaveBeenCalledTimes(2);
 mentor.auth.verifyOtp.mockResolvedValue({error:{code:'otp_expired'}});
 expect(await service.auth.verify(result.data.challenge.id,'bad')).toEqual({ok:false,code:'expired_code'});
 mentor.auth.verifyOtp.mockResolvedValue({error:null});
 expect(await service.auth.verify(result.data.challenge.id,'123456')).toEqual({ok:true,data:{kind:'authenticated'}});
});
it('rejects a restored password-only mentor session', async () => {
 const {service,mentor}=setup();
 mentor.auth.getSession.mockResolvedValue({data:{session:{}},error:null});
 mentor.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({data:{currentAuthenticationMethods:[{method:'password'}]},error:null});
 expect(await service.auth.session()).toEqual({ok:false,code:'unauthorized'});
});
it('passes capacity to create and update and reports full workspaces', async () => {
 const {service,mentor}=setup();mentor.rpc.mockResolvedValue({data:{...workspace,learner_capacity:12},error:null});
 expect((await service.workspaces.create('Class',12)).ok).toBe(true);
 expect(mentor.rpc).toHaveBeenLastCalledWith('create_workspace',{p_name:'Class',p_capacity:12});
 await service.workspaces.update!('w1','Class','active',15);
 expect(mentor.rpc).toHaveBeenLastCalledWith('update_workspace',{p_workspace_id:'w1',p_name:'Class',p_status:'active',p_capacity:15});
 expect(cloudFailure({code:'P0001',message:'workspace_full'})).toEqual({ok:false,code:'workspace_full'});
});

it('sends visibility only to mentor operations and uses the learner session for discovery and requests', async () => {
  const { service, learner, mentor } = setup();
  mentor.rpc.mockResolvedValue({data:{...workspace,visibility:'public'},error:null});
  expect(await service.workspaces.create(' Class ',12,'public')).toMatchObject({ok:true,data:{visibility:'public'}});
  expect(mentor.rpc).toHaveBeenCalledWith('create_workspace',{p_name:'Class',p_capacity:12,p_visibility:'public'});
  expect((await service.workspaces.update!('w1','Class','active',12,'private')).ok).toBe(false);
  mentor.rpc.mockResolvedValue({data:{...workspace,visibility:'private'},error:null});
  expect((await service.workspaces.update!('w1','Class','active',12,'private')).ok).toBe(true);
  expect(mentor.rpc).toHaveBeenCalledWith('update_workspace',{
    p_workspace_id:'w1',p_name:'Class',p_status:'active',p_capacity:12,p_visibility:'private',
  });
  expect(await service.workspaces.discover()).toEqual({ok:false,code:'learner_login_required'});
  expect(await service.workspaces.requestPublic('w1','operation')).toEqual({ok:false,code:'learner_login_required'});
  expect(learner.rpc).not.toHaveBeenCalled();
  learner.auth.getSession.mockResolvedValue({data:{session:{}},error:null});
  learner.rpc.mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({data:'already_pending',error:null})
    .mockResolvedValueOnce({error:{code:'P0002'}}).mockResolvedValueOnce({data:'approved',error:null});
  expect(await service.workspaces.discover()).toEqual({ok:true,data:{cached:false,workspaces:[]}});
  expect(learner.rpc).toHaveBeenCalledWith('discover_workspaces',{});
  expect(await service.workspaces.requestPublic('w1','operation')).toEqual({ok:true,data:'pending'});
  expect(learner.rpc).toHaveBeenCalledWith('request_public_workspace',{p_workspace_id:'w1',p_operation:'operation'});
  expect(await service.workspaces.requestPublic('w1','operation')).toEqual({ok:false,code:'not_found'});
  expect(await service.workspaces.requestPublic('w1','operation')).toEqual({ok:false,code:'unavailable'});
});

it('leaves only the selected enrollment and verifies its receipt with the learner session', async () => {
  const { service, learner, mentor } = setup();
  expect(await service.workspaces.leave(membership)).toEqual({ok:false,code:'learner_login_required'});
  learner.auth.getSession.mockResolvedValue({data:{session:{}},error:null});
  const receipt = {membership_id:'j1',workspace_id:'w1',is_active:false,left_at:'2026-12-26T12:00:00Z'};
  for (const bad of [{membership_id:'j2'},{workspace_id:'wrong'},{is_active:true},{left_at:null}]) {
    learner.rpc.mockResolvedValueOnce({data:{...receipt,...bad},error:null});
    expect((await service.workspaces.leave(membership)).ok).toBe(false);
  }
  learner.rpc.mockResolvedValueOnce({data:receipt,error:null});
  expect((await service.workspaces.leave(membership)).ok).toBe(true);
  expect(learner.rpc).toHaveBeenLastCalledWith('leave_workspace',{p_membership_id:'j1',p_joined_at:membership.joined_at});
  expect(mentor.rpc).not.toHaveBeenCalled();
});
