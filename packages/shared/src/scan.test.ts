import { describe, expect, it } from 'vitest';

import { findTagPrice, findTicker, parsePayRequest, readCameraText } from './scan';

const SHOP = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

describe('parsePayRequest', () => {
  it('reads a transfer request', () => {
    expect(
      parsePayRequest(
        `solana:${SHOP}?amount=4.5&spl-token=${USDC}&reference=${SHOP}&label=Mama%20Put&message=Rice+and+stew`,
      ),
    ).toEqual({
      recipient: SHOP,
      amount: '4.5',
      splToken: USDC,
      references: [SHOP],
      label: 'Mama Put',
      message: 'Rice and stew',
      fiat: undefined,
    });
  });

  it('reads a price in the shop currency', () => {
    expect(parsePayRequest(`solana:${SHOP}?spl-token=${USDC}&fiat=NGN:4500`)?.fiat).toEqual({
      currency: 'NGN',
      amount: 4500,
    });
    expect(parsePayRequest(`solana:${SHOP}?fiat=ngn:4500`)).toBeUndefined();
    expect(parsePayRequest(`solana:${SHOP}?fiat=NGN:0`)).toBeUndefined();
  });

  it('accepts a bare request for SOL', () => {
    expect(parsePayRequest(`solana:${SHOP}`)).toMatchObject({ recipient: SHOP, amount: undefined });
  });

  it('refuses anything that is not a safe transfer request', () => {
    for (const bad of [
      'solana:https://shop.example/pay',
      `solana:${SHOP}?amount=-1`,
      `solana:${SHOP}?amount=abc`,
      `solana:${SHOP}?spl-token=nope`,
      `solana:${SHOP}?reference=nope`,
      'https://example.com',
      'solana:nope',
    ]) {
      expect(parsePayRequest(bad)).toBeUndefined();
    }
  });
});

describe('findTagPrice', () => {
  it('reads prices written the way shops write them', () => {
    expect(findTagPrice('Jollof rice ₦25,000')).toEqual({ amount: 25000, currency: 'NGN' });
    expect(findTagPrice('NGN 4,500')).toEqual({ amount: 4500, currency: 'NGN' });
    expect(findTagPrice('N2500')).toEqual({ amount: 2500, currency: 'NGN' });
    expect(findTagPrice('25,000 naira')).toEqual({ amount: 25000, currency: 'NGN' });
    expect(findTagPrice('GH₵ 12.50')).toEqual({ amount: 12.5, currency: 'GHS' });
    expect(findTagPrice('Total $12.99')).toEqual({ amount: 12.99, currency: 'USD' });
    expect(findTagPrice('€ 3.20')).toEqual({ amount: 3.2, currency: 'EUR' });
  });

  it('takes the first price when there are several', () => {
    expect(findTagPrice('Was ₦30,000 now ₦25,000')?.amount).toBe(30000);
  });

  it('ignores plain numbers', () => {
    expect(findTagPrice('Table 12, 3 items, 2024')).toBeUndefined();
  });
});

describe('findTicker and readCameraText', () => {
  it('finds a dollar ticker or a lone capitalised one', () => {
    expect(findTicker('buy $bonk now')).toBe('BONK');
    expect(findTicker('Welcome\nBONK\nopen daily')).toBe('BONK');
    expect(findTicker('Open daily until late')).toBeUndefined();
  });

  it('prefers a price over a ticker', () => {
    expect(readCameraText('NVDAX\n₦9,000')).toMatchObject({ kind: 'price' });
    expect(readCameraText('NVDAX')).toEqual({ kind: 'ticker', ticker: 'NVDAX' });
    expect(readCameraText('hello there')).toEqual({ kind: 'nothing' });
  });
});
