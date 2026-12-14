import { SOL_MINT, type WalletResponse, type WalletTrade } from '@wandapay/shared';

/** Holdings worth less than this are spam or leftovers, and start out hidden. */
const DUST_USD = 0.01;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PortfolioRow {
  mint: string;
  label: string;
  amount: number;
  valueUsd: number | null;
  change24h: number | null;
  /** What the price move of the last 24 hours did to this holding. */
  dayChangeUsd: number | null;
  /** Realised plus unrealised; null when the token was never traded in the history read. */
  profitUsd: number | null;
}

export interface Portfolio {
  totalUsd: number;
  /** Null when no holding has a 24-hour change. */
  dayChange: { usd: number; percent: number } | null;
  /** Most valuable first. */
  rows: PortfolioRow[];
  /** Rows too small or unpriced to show at first. */
  minor: PortfolioRow[];
  /** The holdings whose price moved the most money, biggest first. */
  movers: PortfolioRow[];
}

export function tokenLabel(mint: string, symbol: string | null): string {
  if (mint === SOL_MINT) return 'SOL';
  return symbol ?? `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

/** What a holding gained or lost, from what it is worth now and its percent change. */
function dayChange(valueUsd: number | null, change24h: number | null): number | null {
  if (valueUsd === null || change24h === null || change24h <= -100) return null;
  return valueUsd - valueUsd / (1 + change24h / 100);
}

export function summarize({ holdings, pnl, totalValueUsd }: WalletResponse): Portfolio {
  const profit = new Map(pnl?.tokens.map((t) => [t.mint, t.realizedUsd + t.unrealizedUsd]));
  const all: PortfolioRow[] = holdings.map((holding) => ({
    mint: holding.mint,
    label: tokenLabel(holding.mint, holding.symbol),
    amount: holding.amount,
    valueUsd: holding.valueUsd,
    change24h: holding.change24h,
    dayChangeUsd: dayChange(holding.valueUsd, holding.change24h),
    profitUsd: profit.get(holding.mint) ?? null,
  }));

  const moved = all.filter((row) => row.dayChangeUsd !== null);
  const change = moved.reduce((sum, row) => sum + row.dayChangeUsd!, 0);
  // Yesterday's value of the same holdings, which is what the percentage is measured against.
  const before = moved.reduce((sum, row) => sum + row.valueUsd! - row.dayChangeUsd!, 0);
  const shown = (row: PortfolioRow) => (row.valueUsd ?? 0) >= DUST_USD;

  return {
    totalUsd: totalValueUsd,
    dayChange: before > 0 ? { usd: change, percent: (change / before) * 100 } : null,
    rows: all.filter(shown),
    minor: all.filter((row) => !shown(row)),
    // A move that would read "0.0%", such as a dollar coin's, is not worth a line.
    movers: moved
      .filter((row) => shown(row) && Math.abs(row.change24h!) >= 0.05)
      .sort((a, b) => Math.abs(b.dayChangeUsd!) - Math.abs(a.dayChangeUsd!))
      .slice(0, 3),
  };
}

/** The trades of the last 24 hours, newest first. */
export function tradesToday(trades: WalletTrade[], now: number): WalletTrade[] {
  return trades.filter((trade) => now - Date.parse(trade.time) < DAY_MS);
}

/** "1,234.5", "0.00001234" or "12.4M": how much of a token, without its symbol. */
export function formatAmount(amount: number): string {
  const size = Math.abs(amount);
  return amount.toLocaleString('en-US', {
    ...(size >= 1e6
      ? { notation: 'compact', maximumFractionDigits: 1 }
      : size >= 1
        ? { maximumFractionDigits: 2 }
        : { maximumSignificantDigits: 4 }),
  });
}
