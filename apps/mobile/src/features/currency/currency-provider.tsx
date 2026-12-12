import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeCurrencyCode } from '@wandapay/shared';
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { type CurrencyGuess, guessCurrency } from './currencies';
import { readCountrySignals } from './device-country';

const STORAGE_KEY = 'wandapay.currency';

interface CurrencyContextValue {
  /** False until the saved choice has been read. */
  ready: boolean;
  /** The confirmed display currency, or null before onboarding. */
  currency: string | null;
  /** What the phone suggests. */
  guess: CurrencyGuess;
  setCurrency: (code: string) => Promise<void>;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function useCurrency() {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error('useCurrency must be used inside CurrencyProvider');
  return value;
}

export function CurrencyProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [currency, setCurrencyState] = useState<string | null>(null);
  const guess = useMemo(() => guessCurrency(readCountrySignals()), []);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => setCurrencyState(normalizeCurrencyCode(saved) ?? null))
      .catch((error: unknown) => console.warn('Could not read the saved currency', error))
      .finally(() => setReady(true));
  }, []);

  const setCurrency = useCallback(async (code: string) => {
    const normalized = normalizeCurrencyCode(code);
    if (!normalized) throw new Error(`Not a currency code: ${code}`);
    await AsyncStorage.setItem(STORAGE_KEY, normalized);
    setCurrencyState(normalized);
  }, []);

  const value = useMemo(
    () => ({ ready, currency, guess, setCurrency }),
    [ready, currency, guess, setCurrency],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}
