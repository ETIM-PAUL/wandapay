import { describe, expect, it } from 'vitest';

import { classifyLockError, RELOCK_AFTER_MS, shouldRelock } from './lock-policy';

describe('shouldRelock', () => {
  it('stays unlocked after a quick trip to the wallet app', () => {
    expect(shouldRelock(1_000, 1_000 + 30_000)).toBe(false);
  });

  it('locks again after a few minutes away', () => {
    expect(shouldRelock(1_000, 1_000 + RELOCK_AFTER_MS)).toBe(true);
  });
});

describe('classifyLockError', () => {
  it('treats backing out of the prompt as a cancel, not a failure', () => {
    expect(classifyLockError('user_cancel')).toBe('cancelled');
    expect(classifyLockError('system_cancel')).toBe('cancelled');
  });

  it('reports too many attempts separately', () => {
    expect(classifyLockError('lockout')).toBe('lockout');
    expect(classifyLockError('authentication_failed')).toBe('failed');
  });
});
