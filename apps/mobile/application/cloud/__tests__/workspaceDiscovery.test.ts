import { discoverWorkspaces, searchWorkspaces } from '../workspaceDiscovery';

const row = { workspace_id: 'id', workspace_name: 'Baybayin', membership: 'pending' as const };
const cache = {
  owner: jest.fn().mockResolvedValue('learner'),
  saveLobby: jest.fn().mockResolvedValue(undefined),
  readLobby: jest.fn().mockResolvedValue([row]),
};
beforeEach(() => jest.clearAllMocks());

it('accepts only public summaries and searches names literally without case sensitivity', async () => {
  const load = async () => ({ ok: true as const, data: [{ ...row, visibility: 'public', workspace_code: 'secret' }] });
  expect(await discoverWorkspaces(load, cache)).toEqual({ ok: true, data: { cached: false, workspaces: [row] } });
  expect(cache.saveLobby).toHaveBeenCalledWith('learner', [row]);
  expect(searchWorkspaces([row], ' BAYb ')).toEqual([row]);
  expect(searchWorkspaces([row], 'id')).toEqual([]);
  expect(searchWorkspaces([row], '%')).toEqual([]);
  expect(await discoverWorkspaces(async () => ({ok:true, data:[{...row, visibility:'private'}]}), cache))
    .toEqual({ok:false,code:'unavailable'});
  expect(cache.saveLobby).toHaveBeenCalledTimes(1);
});

it('uses only a matching saved owner on connection failure and never trusts cached membership', async () => {
  cache.owner.mockResolvedValueOnce('learner').mockResolvedValueOnce('other');
  expect(await discoverWorkspaces(async () => ({ok:true,data:[]}),cache))
    .toEqual({ok:false,code:'account_mismatch'});
  expect(cache.saveLobby).not.toHaveBeenCalled();
  const offline = async () => ({ok:false as const, code:'offline' as const});
  expect(await discoverWorkspaces(offline, cache)).toEqual({
    ok:true, data:{cached:true, workspaces:[{...row,membership:'unknown'}]},
  });
  cache.owner.mockResolvedValueOnce(null);
  expect(await discoverWorkspaces(offline, cache)).toEqual(await offline());
  expect(await discoverWorkspaces(async () => ({ok:false,code:'unauthorized'}), cache))
    .toEqual({ok:false,code:'unauthorized'});
  expect(cache.readLobby).toHaveBeenCalledTimes(1);
  cache.owner.mockResolvedValueOnce('learner').mockResolvedValueOnce('other');
  expect(await discoverWorkspaces(offline,cache)).toEqual(await offline());
});
