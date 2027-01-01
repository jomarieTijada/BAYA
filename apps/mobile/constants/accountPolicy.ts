// Edit the shared JSON for new credentials and workspace sizes. Keep existing logins valid.
import settings from '../../../supabase/functions/_shared/accountPolicy.json';

export const { username, password, workspace } = settings;

function checkRange(name: string, range: { min: number; max: number }, floor: number, ceiling: number) {
  if (!Number.isInteger(range.min) || !Number.isInteger(range.max) ||
      range.min < floor || range.max > ceiling || range.min > range.max) {
    throw Error(`Invalid ${name} policy. Keep min <= max within ${floor} to ${ceiling}.`);
  }
}

// These outer bounds belong to existing accounts, the Edge Function and SQL schema.
checkRange('username', username, 3, 24);
checkRange('password', password, 8, 128);
checkRange('workspace', workspace, 1, 10000);
export function validCapacity(n: number) {
  return Number.isInteger(n) && n >= workspace.min && n <= workspace.max;
}
if (!validCapacity(workspace.defaultCapacity)) throw Error('Set defaultCapacity within the workspace limits.');

export function validUsername(value: string, registering: boolean) {
  const name = value.trim();
  return /^[a-z][a-z0-9_]{2,23}$/i.test(name) &&
    (!registering || (name.length >= username.min && name.length <= username.max));
}

export const credentialMessages = {
  length: `Use at least ${password.min} characters.`,
  tooLong: `Use ${password.max} characters or fewer.`,
  username: `Use ${username.min} to ${username.max} letters, numbers, or underscores. Start with a letter.`,
};
export const capacityMessage = `Enter a learner capacity from ${workspace.min.toLocaleString('en-US')} to ${workspace.max.toLocaleString('en-US')}.`;
