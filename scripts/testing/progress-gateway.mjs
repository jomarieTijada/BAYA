import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { createCloudGateway } from '../../apps/mobile/data/cloud/gateway.ts';
import { createProgressServices } from '../../apps/mobile/application/progress/progressService.ts';
import { cloudFailure } from '../../apps/mobile/application/cloud/failure.ts';

// Exercise the app and the installed SDK against the SQL test fixture. Only the
// session and PostgREST HTTP boundary are simulated. No external fetch is used.
export async function verifyProgressGateway({ user, scalar, learner, mentor, workspace, topic }) {
  const calls = [];
  function gateway(id) {
    const session = {
      user: { id }, access_token: 'fixture-' + id, refresh_token: 'local-test',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    const client = createClient('https://baya.invalid', 'local-test', {
      auth: {
        storageKey: id, autoRefreshToken: false, detectSessionInUrl: false,
        storage: { getItem: key => key === id ? JSON.stringify(session) : null, setItem() {}, removeItem() {} },
      },
      global: {
        async fetch(url, init) {
          assert.equal(init.method, 'POST');
          assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + session.access_token);
          const route = new URL(url).pathname;
          const args = JSON.parse(init.body);
          calls.push(route);
          await user(id);
          if (route === '/rest/v1/rpc/sync_learning_progress') {
            assert.deepEqual(Object.keys(args).sort(), ['p_completed', 'p_name', 'p_version']);
            return Response.json(await scalar('select public.sync_learning_progress($1,$2,$3::jsonb) as value',
              [args.p_version, args.p_name, JSON.stringify(args.p_completed)]));
          }
          assert.equal(route, '/rest/v1/rpc/get_progress_dashboard');
          return Response.json(await scalar('select public.get_progress_dashboard($1,$2) as value',
            [args.p_workspace_id, args.p_offset]));
        },
      },
    });
    return createCloudGateway(client);
  }

  const learnerGateway = gateway(learner);
  let owner = mentor;
  const service = createProgressServices({
    mentor: gateway(mentor), learnerClient: () => learnerGateway, failure: cloudFailure,
    snapshot: async () => ({
      localProfileId: 'device-only', authUserId: owner, displayName: 'Learner Name',
      version: 'version-baya-modules-1-to-3-v1', completed: [topic],
    }),
  });
  assert.deepEqual(await service.sync(), { ok: false, code: 'account_mismatch' });
  assert.deepEqual(calls, []);
  owner = learner;
  for (let i = 0; i < 2; i++) {
    const result = await service.sync();
    assert.ok(result.ok, JSON.stringify(result));
  }
  const dashboard = await service.dashboard(workspace);
  assert.ok(dashboard.ok, JSON.stringify(dashboard));
  assert.equal(dashboard.data.learners[0].completedTopics, 1);
  assert.equal(dashboard.data.learners[0].displayName, 'Learner Name');
  assert.equal(calls.length, 3);
  console.log('PASS app → Supabase SDK → isolated SQL → mentor dashboard, including owner mismatch and replay.');
}
