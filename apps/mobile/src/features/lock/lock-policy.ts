/** How long Wandapay may sit in the background before it asks for a fingerprint again. */
export const RELOCK_AFTER_MS = 3 * 60 * 1000;

/**
 * Short trips away, such as approving a request in the wallet app, do not relock. Longer ones do.
 */
export function shouldRelock(
  backgroundedAt: number,
  now: number,
  after = RELOCK_AFTER_MS,
): boolean {
  return now - backgroundedAt >= after;
}

export type LockFailure = 'cancelled' | 'lockout' | 'failed';

/** Groups the platform's authentication errors into what the lock screen needs to say. */
export function classifyLockError(error: string): LockFailure {
  switch (error) {
    case 'user_cancel':
    case 'system_cancel':
    case 'app_cancel':
      return 'cancelled';
    case 'lockout':
      return 'lockout';
    default:
      return 'failed';
  }
}
