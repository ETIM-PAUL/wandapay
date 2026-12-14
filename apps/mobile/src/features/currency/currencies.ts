import { DEFAULT_CURRENCY, normalizeCurrencyCode } from '@wandapay/shared';

/** Where the confirmed currency is saved. */
export const CURRENCY_STORAGE_KEY = 'wandapay.currency';

export type SignalSource = 'sim' | 'network' | 'region';

/** One hint about where the phone is, from the DeviceCountry native module. */
export interface CountrySignal {
  source: SignalSource;
  country: string;
  countryName?: string;
  currency?: string;
}

export interface CurrencyGuess {
  currency: string;
  source: SignalSource | 'fallback';
  /** The country's name in the phone's language, or its ISO code. */
  country?: string;
}

const TRUST_ORDER: SignalSource[] = ['sim', 'network', 'region'];

/**
 * SIM first, then the mobile network, then the phone's region setting, then US dollars. A Nigerian
 * SIM in a phone set to English (US) gives naira.
 */
export function guessCurrency(signals: CountrySignal[]): CurrencyGuess {
  for (const source of TRUST_ORDER) {
    for (const signal of signals) {
      const currency = normalizeCurrencyCode(signal.currency);
      if (signal.source === source && currency) {
        return { currency, source, country: signal.countryName || signal.country };
      }
    }
  }
  return { currency: DEFAULT_CURRENCY, source: 'fallback' };
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

// Offered at onboarding. Phase 7 checks each against CoinGecko and marks converted prices with ≈.
export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'NGN', name: 'Nigerian naira', symbol: '₦' },
  { code: 'USD', name: 'US dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British pound', symbol: '£' },
  { code: 'GHS', name: 'Ghanaian cedi', symbol: 'GH₵' },
  { code: 'KES', name: 'Kenyan shilling', symbol: 'KSh' },
  { code: 'ZAR', name: 'South African rand', symbol: 'R' },
  { code: 'EGP', name: 'Egyptian pound', symbol: 'E£' },
  { code: 'XOF', name: 'West African CFA franc', symbol: 'CFA' },
  { code: 'AED', name: 'UAE dirham', symbol: 'AED' },
  { code: 'INR', name: 'Indian rupee', symbol: '₹' },
  { code: 'PHP', name: 'Philippine peso', symbol: '₱' },
  { code: 'IDR', name: 'Indonesian rupiah', symbol: 'Rp' },
  { code: 'VND', name: 'Vietnamese dong', symbol: '₫' },
  { code: 'TRY', name: 'Turkish lira', symbol: '₺' },
  { code: 'BRL', name: 'Brazilian real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican peso', symbol: 'MX$' },
  { code: 'CAD', name: 'Canadian dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian dollar', symbol: 'A$' },
  { code: 'JPY', name: 'Japanese yen', symbol: '¥' },
  { code: 'KRW', name: 'South Korean won', symbol: '₩' },
];

/** A detected currency we have no name for still gets offered, under its code. */
export function currencyOption(code: string): CurrencyOption {
  return (
    CURRENCY_OPTIONS.find((option) => option.code === code) ?? { code, name: code, symbol: code }
  );
}

/** The options list, with the detected currency first. */
export function optionsWithFirst(code: string): CurrencyOption[] {
  return [currencyOption(code), ...CURRENCY_OPTIONS.filter((option) => option.code !== code)];
}

/** Says where the suggestion came from. The currency itself is shown next to it. */
export function describeGuess(guess: CurrencyGuess): string {
  const after = 'Prices, alerts and payments will show in this currency.';
  switch (guess.source) {
    case 'sim':
      return `Picked from your SIM card (${guess.country}). ${after}`;
    case 'network':
      return `Picked from your mobile network (${guess.country}). ${after}`;
    case 'region':
      return `Picked from your phone's region setting (${guess.country}). ${after}`;
    case 'fallback':
      return `We couldn't tell where you are, so we picked this for now. ${after}`;
  }
}
