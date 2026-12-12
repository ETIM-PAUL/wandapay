import * as LocalAuthentication from 'expo-local-authentication';
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { classifyLockError, type LockFailure, shouldRelock } from './lock-policy';

/**
 * checking: reading whether the phone has a screen lock.
 * locked / unlocked: the normal cycle.
 * unprotected: the phone has no fingerprint, PIN or pattern, so there is nothing to unlock with.
 */
export type LockStatus = 'checking' | 'locked' | 'unlocked' | 'unprotected';

interface AppLockContextValue {
  status: LockStatus;
  failure: LockFailure | null;
  unlock: () => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

export function useAppLock() {
  const value = useContext(AppLockContext);
  if (!value) throw new Error('useAppLock must be used inside AppLockProvider');
  return value;
}

/** Locks on open and after a few minutes in the background. The fingerprint only unlocks the app; it never touches keys. */
export function AppLockProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<LockStatus>('checking');
  const [failure, setFailure] = useState<LockFailure | null>(null);
  const backgroundedAt = useRef<number | null>(null);
  const prompting = useRef(false);

  useEffect(() => {
    LocalAuthentication.getEnrolledLevelAsync()
      .then((level) =>
        setStatus(level === LocalAuthentication.SecurityLevel.NONE ? 'unprotected' : 'locked'),
      )
      .catch((error: unknown) => {
        console.warn('Could not check the screen lock', error);
        setStatus('unprotected');
      });
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        backgroundedAt.current = Date.now();
      } else if (next === 'active' && backgroundedAt.current !== null) {
        const since = backgroundedAt.current;
        backgroundedAt.current = null;
        if (shouldRelock(since, Date.now())) {
          setFailure(null);
          setStatus((current) => (current === 'unlocked' ? 'locked' : current));
        }
      }
    });
    return () => subscription.remove();
  }, []);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    setFailure(null);
    try {
      // disableDeviceFallback: false lets the phone's PIN or pattern stand in for a fingerprint.
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Wandapay',
        disableDeviceFallback: false,
      });
      if (result.success) setStatus('unlocked');
      else setFailure(classifyLockError(result.error));
    } catch (error) {
      console.warn('Unlock failed', error);
      setFailure('failed');
    } finally {
      prompting.current = false;
    }
  }, []);

  const value = useMemo(() => ({ status, failure, unlock }), [status, failure, unlock]);
  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}
