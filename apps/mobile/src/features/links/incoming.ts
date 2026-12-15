import { parsePayRequest } from '../../../../../packages/shared/src/scan';

/**
 * Where a link that opened the app should go. A Solana Pay link goes to the payment screen,
 * which shows the amounts to review; anything else keeps its own path.
 */
export function routeForIncoming(url: string): string {
  if (/^solana:/i.test(url)) {
    return parsePayRequest(url) ? `/pay?request=${encodeURIComponent(url)}` : '/';
  }
  return url;
}
