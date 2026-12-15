import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Asks for the fingerprint, face or screen lock before a sensitive action, such as changing the
 * wallet a shop is paid into. It only proves the person holding the phone is its owner: it never
 * touches keys. Resolves false when the user cancels or the phone has no screen lock.
 */
export async function confirmIdentity(reason: string): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return false;
  const result = await LocalAuthentication.authenticateAsync({ promptMessage: reason });
  return result.success;
}

/** Like confirmIdentity, but throws with words for the user, for use inside a mutation. */
export async function requireIdentity(reason: string): Promise<void> {
  if (!(await confirmIdentity(reason))) {
    throw new Error('Confirm with your fingerprint or screen lock to do this.');
  }
}
