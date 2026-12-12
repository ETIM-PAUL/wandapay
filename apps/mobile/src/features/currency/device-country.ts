import { requireOptionalNativeModule } from 'expo';

import type { CountrySignal } from './currencies';

interface DeviceCountryModule {
  getCountrySignals(): CountrySignal[];
}

// Defined in modules/device-country. Missing on platforms without it, which then fall back to USD.
const native = requireOptionalNativeModule<DeviceCountryModule>('DeviceCountry');

export function readCountrySignals(): CountrySignal[] {
  try {
    return native?.getCountrySignals() ?? [];
  } catch (error) {
    console.warn('Could not read the device country', error);
    return [];
  }
}
