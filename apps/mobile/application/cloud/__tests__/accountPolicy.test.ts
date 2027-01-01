import { capacityError } from '../validation';
import { passwordIssue } from '../learnerPassword';
import { translateText } from '../../../presentation/localization/core';
import { capacityMessage, credentialMessages } from '../../../constants/accountPolicy';

jest.mock('../../../../../supabase/functions/_shared/accountPolicy.json', () => ({
  username: { min: 5, max: 12 }, password: { min: 10, max: 40 },
  workspace: { min: 2, max: 45, defaultCapacity: 20 },
}));

const base = { mode: 'create' as const, name: 'Maya', code: 'Maya_3', password: 'A'.repeat(10),
  confirm: 'A'.repeat(10), current: '', proof: '' };

it('applies new limits when creating credentials without locking out existing accounts', () => {
  expect(passwordIssue(base)).toBeNull();
  for (const code of ['abc', '9TEST', 'a.b_c', 'a'.repeat(13)]) {
    expect(passwordIssue({ ...base, code })).toBe('username');
  }
  for (const code of [' abc_1 ', 'a'.repeat(12)]) expect(passwordIssue({ ...base, code })).toBeNull();
  for (const mode of ['create', 'change', 'setup', 'reset'] as const) {
    expect(passwordIssue({ ...base, mode, password: 'x'.repeat(9) })).toBe('length');
    expect(passwordIssue({ ...base, mode, password: 'x'.repeat(41) })).toBe('tooLong');
  }
  expect(passwordIssue({ ...base, mode: 'login', code: 'abc', password: 'x'.repeat(8) })).toBeNull();
  expect(passwordIssue({ ...base, mode: 'login', code: '1ab' })).toBe('credentials');
});

it('uses inclusive capacity limits and translated messages for custom values', () => {
  for (const v of ['2', ' 45 ']) expect(capacityError(v)).toBeUndefined();
  for (const v of ['1', '', '3.5', '46', '-2']) expect(capacityError(v)).toBe(capacityMessage);
  expect(translateText('tl', capacityMessage)).toContain('2 hanggang 45');
  expect(translateText('tl', credentialMessages.length)).toContain('10 karakter');
  expect(translateText('tl', credentialMessages.username)).toContain('5 hanggang 12');
});
