export interface CreateChargeRequest {
  /** The phone's push token: where "received" notifications go, and how the phone finds its sales. */
  deviceToken: string;
  /** The wallet the USDC is paid into. */
  payout: string;
  label?: string;
  /** The price in the shop's own currency. */
  fiat: { currency: string; amount: number };
}

export interface Charge {
  id: string;
  /** The Solana Pay link to show as a QR code or write to a sticker. */
  link: string;
  reference: string;
  label: string | null;
  fiat: { currency: string; amount: number };
  createdAt: number;
  /** Set once the payment is confirmed on the chain. */
  paidAt?: number;
  signature?: string;
  /** What actually arrived, in USDC. */
  receivedUsdc?: string;
}

export interface ChargesResponse {
  charges: Charge[];
  pushConfigured: boolean;
}

/** A charge stays open this long, then the QR code stops being watched. */
export const CHARGE_LIFETIME_HOURS = 24;
/** The most unpaid charges one phone may have open. */
export const MAX_OPEN_CHARGES = 50;
