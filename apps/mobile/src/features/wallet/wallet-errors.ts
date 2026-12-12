/**
 * What to tell the user when a wallet request fails, in plain words. Null means say nothing:
 * the user backed out themselves.
 */
export function describeWalletError(error: unknown): string | null {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';

  switch (code) {
    case 'cancelled':
      return null;
    case 'no-wallet-found':
      return 'No Solana wallet app was found on this phone. Install one, then try again.';
    case 'authorization-declined':
      return 'You declined the connection in your wallet.';
    case 'request-declined':
      return 'You declined the request in your wallet.';
    case 'association-failed':
      return 'Your wallet app did not answer. Unlock it, then try again.';
    case 'session-closed':
      return 'Your wallet closed the connection before it finished. Try again.';
    default:
      return error instanceof Error && error.message
        ? `Your wallet reported a problem: ${error.message}`
        : 'Something went wrong with your wallet. Try again.';
  }
}

/** "GsbwXf…vZoP1" */
export function shortAddress(address: string, keep = 4): string {
  return address.length > keep * 2 + 1
    ? `${address.slice(0, keep)}…${address.slice(-keep)}`
    : address;
}
