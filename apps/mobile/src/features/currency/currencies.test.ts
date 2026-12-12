import { describe, expect, it } from 'vitest';

import { describeGuess, guessCurrency, optionsWithFirst } from './currencies';

describe('guessCurrency', () => {
  it('trusts a Nigerian SIM over an English (US) phone', () => {
    expect(
      guessCurrency([
        { source: 'region', country: 'US', countryName: 'United States', currency: 'USD' },
        { source: 'network', country: 'NG', countryName: 'Nigeria', currency: 'NGN' },
        { source: 'sim', country: 'NG', countryName: 'Nigeria', currency: 'NGN' },
      ]),
    ).toEqual({ currency: 'NGN', source: 'sim', country: 'Nigeria' });
  });

  it('uses the mobile network when there is no SIM', () => {
    expect(
      guessCurrency([
        { source: 'network', country: 'GH', currency: 'GHS' },
        { source: 'region', country: 'US', currency: 'USD' },
      ]),
    ).toEqual({ currency: 'GHS', source: 'network', country: 'GH' });
  });

  it('uses the region setting on a phone with no telephony', () => {
    expect(guessCurrency([{ source: 'region', country: 'KE', currency: 'KES' }]).currency).toBe(
      'KES',
    );
  });

  it('skips a country without a currency', () => {
    expect(
      guessCurrency([
        { source: 'sim', country: 'AQ' },
        { source: 'region', country: 'NG', currency: 'NGN' },
      ]),
    ).toEqual({ currency: 'NGN', source: 'region', country: 'NG' });
  });

  it('falls back to US dollars', () => {
    expect(guessCurrency([])).toEqual({ currency: 'USD', source: 'fallback' });
  });
});

describe('currency options', () => {
  it('puts the detected currency first, once', () => {
    const options = optionsWithFirst('KES');
    expect(options[0]?.code).toBe('KES');
    expect(options.filter((option) => option.code === 'KES')).toHaveLength(1);
  });

  it('offers a currency it has no name for under its code', () => {
    expect(optionsWithFirst('UGX')[0]).toEqual({ code: 'UGX', name: 'UGX', symbol: 'UGX' });
  });

  it('explains where the guess came from', () => {
    expect(describeGuess({ currency: 'NGN', source: 'sim', country: 'Nigeria' })).toMatch(
      /^Picked from your SIM card \(Nigeria\)\./,
    );
  });
});
