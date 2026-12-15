import { ACTION_PATHS, blinkLink } from '@wandapay/shared';
import { Share } from 'react-native';

import { config } from '@/config';

/** Opens the share sheet with a Blink anyone can open from a wallet or the web. */
export function shareBuyBlink(mint: string, symbol: string) {
  return Share.share({
    message: `Buy ${symbol} with a Solana Blink (checked by Wandapay first): ${blinkLink(config.apiUrl, ACTION_PATHS.buy, { mint, amount: '0.1' })}`,
  });
}

export function sharePayBlink(request: string, label: string | null) {
  return Share.share({
    message: `Pay ${label ?? 'me'} with a Solana Blink: ${blinkLink(config.apiUrl, ACTION_PATHS.pay, { request })}`,
  });
}
