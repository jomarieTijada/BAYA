// Print a migration for review. This script never connects to a database.
// Use --write to create a new migration after changing the shared workspace policy.
import { writeFileSync } from 'node:fs';
import policy from '../supabase/functions/_shared/accountPolicy.json' with { type: 'json' };

const { min, max, defaultCapacity } = policy.workspace;
if (![min, max, defaultCapacity].every(Number.isInteger) ||
    !(1 <= min && min <= defaultCapacity && defaultCapacity <= max && max <= 10000)) {
  throw Error('Expected integers with 1 <= min <= defaultCapacity <= max <= 10000.');
}

// Grandfather existing rooms. Membership approval still locks the workspace and
// checks the actual capacity in enforce_workspace_capacity().
const sql = `begin;
alter table public.workspaces alter column learner_capacity set default ${defaultCapacity};
create or replace function baya_private.check_capacity_range() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.learner_capacity = old.learner_capacity then return new; end if;
  if new.learner_capacity not between ${min} and ${max} then
    raise exception 'invalid_capacity' using errcode='22023';
  end if;
  return new;
end $$;
drop trigger if exists capacity_range on public.workspaces;
create trigger capacity_range before insert or update of learner_capacity on public.workspaces
  for each row execute function baya_private.check_capacity_range();
commit;
`;
if (process.argv.includes('--write')) {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const file = new URL(`../supabase/migrations/${stamp}_workspace_policy.sql`, import.meta.url);
  writeFileSync(file, sql, { flag: 'wx' });
  console.log(file.pathname);
} else {
  process.stdout.write(sql);
}
