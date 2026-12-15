import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createPerksService, PerksUnavailable } from '../perks/service';
import { actionRoutes } from './actions';

const MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const WALLET = 'So11111111111111111111111111111111111111112';

function app(verdict: 'safe' | 'risky' | null = 'safe') {
  const swaps = {
    quote: vi.fn().mockResolvedValue({ transaction: 'dHg=', spent: '0.1', minimumReceive: '9' }),
  };
  const pay = {
    owed: vi.fn().mockResolvedValue(4_000_000n),
    quote: vi.fn().mockResolvedValue({ transaction: 'cGF5', merchantReceives: '4' }),
  };
  const server = Fastify();
  actionRoutes(
    server,
    swaps as never,
    pay as never,
    (async () => (verdict ? { verdict } : null)) as never,
    'https://api.test',
  );
  return { server, swaps, pay };
}

describe('Solana Actions', () => {
  it('describes a buy and sends CORS headers', async () => {
    const { server } = app();
    const res = await server.inject(`/v1/actions/buy?mint=${MINT}`);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.json().links.actions).toHaveLength(3);
  });
  it('answers preflight requests', async () => {
    const { server } = app();
    const res = await server.inject({ method: 'OPTIONS', url: '/v1/actions/buy' });
    expect(res.statusCode).toBe(204);
  });
  it('returns a swap transaction for a safe token', async () => {
    const { server, swaps } = app();
    const res = await server.inject({
      method: 'POST',
      url: `/v1/actions/buy?mint=${MINT}&amount=0.1`,
      payload: { account: WALLET },
    });
    expect(res.json().transaction).toBe('dHg=');
    expect(swaps.quote).toHaveBeenCalledOnce();
  });
  it('refuses a token that does not pass the safety check', async () => {
    const { server, swaps } = app('risky');
    const res = await server.inject({
      method: 'POST',
      url: `/v1/actions/buy?mint=${MINT}&amount=0.1`,
      payload: { account: WALLET },
    });
    expect(res.statusCode).toBe(422);
    expect(swaps.quote).not.toHaveBeenCalled();
  });
  it('refuses a buy larger than the cap', async () => {
    const { server } = app();
    const res = await server.inject({
      method: 'POST',
      url: `/v1/actions/buy?mint=${MINT}&amount=500`,
      payload: { account: WALLET },
    });
    expect(res.statusCode).toBe(400);
  });
  it('builds a USDC payment transaction', async () => {
    const { server, pay } = app();
    const link = encodeURIComponent(
      `solana:${WALLET}?amount=4&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`,
    );
    const res = await server.inject({
      method: 'POST',
      url: `/v1/actions/pay?request=${link}`,
      payload: { account: WALLET },
    });
    expect(res.json().transaction).toBe('cGF5');
    expect(pay.quote.mock.calls[0]![0].payWith).toBe(
      'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    );
  });
});

describe('perks', () => {
  it('unlocks perks for a holder', async () => {
    const perks = createPerksService(async () => [1234], memoryCache());
    const result = await perks.forWallet(WALLET);
    expect(result.genesis).toBe(true);
    expect(result.perks.length).toBeGreaterThan(0);
  });
  it('gives none to a wallet without a token', async () => {
    const perks = createPerksService(async () => [], memoryCache());
    expect((await perks.forWallet(WALLET)).genesis).toBe(false);
  });
  it('reports a failed read instead of "no token"', async () => {
    const perks = createPerksService(async () => Promise.reject(new Error('rpc')), memoryCache());
    await expect(perks.forWallet(WALLET)).rejects.toBeInstanceOf(PerksUnavailable);
  });
});
