/** Solana Actions (Blinks): a link anyone can open in a wallet or on a Blink site and act on. */

export interface ActionLink {
  label: string;
  href: string;
}

/** What GET returns: how a Blink client draws the action. */
export interface ActionGetResponse {
  type: 'action';
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled?: boolean;
  error?: { message: string };
  links?: { actions: ActionLink[] };
}

export interface ActionPostRequest {
  /** The wallet that will sign. */
  account: string;
}

export interface ActionPostResponse {
  type: 'transaction';
  /** Unsigned, base64. The Blink client has the wallet sign and send it. */
  transaction: string;
  message?: string;
}

export const ACTION_PATHS = { pay: '/v1/actions/pay', buy: '/v1/actions/buy' } as const;

/** Where a Blink link opens: dial.to shows the action and passes it to the user's wallet. */
export const BLINK_VIEWER = 'https://dial.to/?action=';

/** A link to share, such as "buy this token" or "pay this request", from an Actions URL. */
export function blinkLink(
  apiUrl: string,
  path: (typeof ACTION_PATHS)[keyof typeof ACTION_PATHS],
  params: Record<string, string>,
): string {
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  const action = `${apiUrl.replace(/\/$/, '')}${path}?${query}`;
  return `${BLINK_VIEWER}${encodeURIComponent(`solana-action:${action}`)}`;
}

/** Wandapay perks for a holder of the Seeker Genesis Token. */
export interface PerksResponse {
  address: string;
  genesis: boolean;
  /** The member numbers of the Genesis Tokens held. */
  members: number[];
  perks: string[];
}

export const GENESIS_PERKS = [
  'Seeker Genesis badge on your Rewind',
  'Crypto Wrapped any time of year',
  'No Wandapay fees, now and if fees ever start',
] as const;
