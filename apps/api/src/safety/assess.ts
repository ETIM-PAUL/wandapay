import type { SafetyReason, SafetyVerdict } from '@wandapay/shared';

/** What the chain itself says about a token's mint account. */
export interface MintFacts {
  canMintMore: boolean;
  canFreeze: boolean;
  /** Someone can move or burn tokens out of any wallet. */
  canSeize: boolean;
  /** New accounts start frozen, or transfers are blocked or paused. */
  blocksTransfers: boolean;
  /** Runs someone's own program on every transfer. */
  hasTransferHook: boolean;
  /** Fee taken on each transfer, in percent. */
  transferFeePercent: number;
}

export type SwapResult =
  | { status: 'ok'; lossPercent: number }
  | { status: 'cannotSell' }
  | { status: 'cannotBuy' }
  | { status: 'unknown' };

export interface TokenFacts {
  /** The company behind a token whose control over it is expected, such as a dollar stablecoin. */
  issuer: string | null;
  /** CoinGecko's market value, for listed tokens. */
  marketCapUsd: number | null;
  chain: MintFacts | null;
  /** Percent of supply in the ten biggest wallets. */
  top10Percent: number | null;
  honeypot: boolean;
  /** Null when there is no pool to trade against. */
  market: { liquidityUsd: number; ageDays: number | null; sellShare: number | null } | null;
  swap: SwapResult;
}

export const LIMITS = {
  thinLiquidityUsd: 10_000,
  lowLiquidityUsd: 100_000,
  /**
   * Big enough to count as established: its largest wallets are often exchanges and treasuries,
   * and a power its creator kept is unlikely to be abused.
   */
  establishedMarketCapUsd: 20_000_000,
  newDays: 7,
  concentrated: 30,
  veryConcentrated: 60,
  sellPressure: 0.65,
  highFeePercent: 10,
  swapLossCaution: 3,
  swapLossRisk: 10,
};

const ORDER: SafetyReason['level'][] = ['risk', 'warning', 'info', 'good'];
const MAX_REASONS = 5;

/**
 * Turns facts into a verdict and reasons a non-trader can read. Every rule that fails adds a
 * reason; `money` writes a dollar amount in the user's currency.
 */
export function assess(
  facts: TokenFacts,
  money: (usd: number) => string,
): { verdict: SafetyVerdict; reasons: SafetyReason[] } {
  const reasons: SafetyReason[] = [];
  const add = (level: SafetyReason['level'], text: string) => reasons.push({ level, text });
  const { chain, market, swap, issuer } = facts;
  const established = (facts.marketCapUsd ?? 0) >= LIMITS.establishedMarketCapUsd;

  if (facts.honeypot) add('risk', 'This looks like a trap: people can buy it but not sell it.');
  if (swap.status === 'cannotSell') {
    add('risk', 'A test sale found no way to sell it back.');
  }
  if (swap.status === 'cannotBuy') add('warning', 'We could not find a way to buy it right now.');
  if (swap.status === 'unknown') add('warning', 'We could not test whether it can be sold.');

  if (!chain) {
    add('warning', 'We could not check on the blockchain what its creator can still do.');
  } else if (issuer) {
    if (chain.canFreeze || chain.canSeize) {
      add('info', `${issuer}, which issues it, can freeze or move it if the law requires.`);
    }
  } else {
    if (chain.blocksTransfers) add('risk', 'Its creator can block you from sending or selling it.');
    if (chain.canSeize) add('risk', 'Someone can take it out of your wallet without asking.');
    if (chain.canFreeze) {
      // For a big, long-lived token this power is unlikely to be abused, but it is still there.
      add(established ? 'warning' : 'risk', 'Someone can freeze it in your wallet at any time.');
    }
    if (chain.canMintMore) {
      add(
        established ? 'info' : 'warning',
        'More of it can be created, which can lower its price.',
      );
    }
    if (chain.hasTransferHook) add('warning', 'Extra code runs every time it is sent.');
    if (chain.transferFeePercent > 0) {
      add(
        chain.transferFeePercent >= LIMITS.highFeePercent ? 'risk' : 'warning',
        `A ${Number(chain.transferFeePercent.toFixed(2))}% fee is taken every time it is sent.`,
      );
    }
    if (!chain.canFreeze && !chain.canSeize && !chain.blocksTransfers) {
      add('good', 'Nobody can freeze it or take it from your wallet.');
    }
  }

  if (!market) {
    add('risk', 'There is no trading pool where you could sell it for money.');
  } else if (market.liquidityUsd < LIMITS.thinLiquidityUsd) {
    add('risk', `Only ${money(market.liquidityUsd)} is available to trade: you may not get out.`);
  } else if (market.liquidityUsd < LIMITS.lowLiquidityUsd) {
    add(
      'warning',
      `Little money in its pools (${money(market.liquidityUsd)}), so prices swing hard.`,
    );
  } else {
    add('good', `There is ${money(market.liquidityUsd)} in its trading pools.`);
  }

  if (market?.ageDays != null && market.ageDays < LIMITS.newDays) {
    const days = market.ageDays === 1 ? '1 day' : `${market.ageDays} days`;
    const age = market.ageDays < 1 ? 'less than a day' : days;
    add('warning', `It is brand new: its oldest pool is ${age} old.`);
  }
  // A few minutes of selling says little about a big token, and nothing about a dollar coin.
  if (!issuer && market?.sellShare != null && market.sellShare > LIMITS.sellPressure) {
    add(established ? 'info' : 'warning', 'Much more is being sold than bought right now.');
  }

  const top10 = facts.top10Percent;
  if (issuer) {
    // Exchanges and treasuries holding a stablecoin say nothing about its safety.
  } else if (top10 === null) {
    add('warning', 'We could not check who holds most of it.');
  } else if (top10 > LIMITS.veryConcentrated) {
    add(
      established ? 'warning' : 'risk',
      `Ten wallets hold ${Math.round(top10)}% of it. If they sell, the price falls.`,
    );
  } else if (top10 > LIMITS.concentrated) {
    add(
      established ? 'info' : 'warning',
      `Ten wallets hold ${Math.round(top10)}% of it, a large share.`,
    );
  } else {
    add('good', `No small group holds much of it (top ten: ${Math.round(top10)}%).`);
  }

  if (swap.status === 'ok') {
    const loss = Math.max(0, swap.lossPercent);
    const text = `Buying and selling straight back would lose about ${loss.toFixed(1)}%.`;
    if (loss > LIMITS.swapLossRisk) add('risk', text);
    else if (loss > LIMITS.swapLossCaution) add('warning', text);
    else add('good', 'You can buy and sell it without losing much.');
  }

  reasons.sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
  const verdict = reasons.some((reason) => reason.level === 'risk')
    ? 'risky'
    : reasons.some((reason) => reason.level === 'warning')
      ? 'caution'
      : 'safe';
  return { verdict, reasons: reasons.slice(0, MAX_REASONS) };
}
