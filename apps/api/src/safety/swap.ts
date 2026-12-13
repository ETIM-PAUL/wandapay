import type { SwapResult } from './assess';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const URL = 'https://api.jup.ag/swap/v1/quote';
/** Jupiter's codes for "there is no way to make this trade". */
const NO_ROUTE = ['COULD_NOT_FIND_ANY_ROUTE', 'NO_ROUTES_FOUND', 'TOKEN_NOT_TRADABLE'];

class NoRoute extends Error {}

/**
 * Asks Jupiter what buying `usd` worth of the token and selling it straight back would return.
 * Quotes only: nothing is traded. It catches thin pools, taxes and tokens that can't be sold.
 */
export function createSwapTester(options: { apiKey?: string; fetch?: typeof fetch } = {}) {
  const doFetch = options.fetch ?? fetch;

  async function quote(inputMint: string, outputMint: string, amount: string): Promise<string> {
    const query = new URLSearchParams({ inputMint, outputMint, amount, slippageBps: '100' });
    const response = await doFetch(`${URL}?${query}`, {
      headers: options.apiKey ? { 'x-api-key': options.apiKey } : {},
      signal: AbortSignal.timeout(8_000),
    });
    const body = (await response.json()) as { outAmount?: string; errorCode?: string };
    if (body.errorCode && NO_ROUTE.includes(body.errorCode)) throw new NoRoute();
    if (!response.ok || !body.outAmount) throw new Error(`Jupiter answered ${response.status}`);
    return body.outAmount;
  }

  return async function testSwap(mint: string, usd: number): Promise<SwapResult> {
    const dollar = mint === USDC ? USDT : USDC;
    // Both dollar coins have 6 decimals.
    const spent = Math.round(usd * 1_000_000);
    let bought: string;
    try {
      bought = await quote(dollar, mint, String(spent));
    } catch (error) {
      return { status: error instanceof NoRoute ? 'cannotBuy' : 'unknown' };
    }
    try {
      const back = Number(await quote(mint, dollar, bought));
      return { status: 'ok', lossPercent: (1 - back / spent) * 100 };
    } catch (error) {
      return { status: error instanceof NoRoute ? 'cannotSell' : 'unknown' };
    }
  };
}
