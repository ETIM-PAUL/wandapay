import type { RewindResponse } from '../../../../../packages/shared/src/rewind';
import { formatMoney } from '../prices/format';

export interface StoryCard {
  id: string;
  kicker: string;
  headline: string;
  detail: string;
}

const name = (symbol: string | null, mint: string) => symbol ?? `${mint.slice(0, 4)}…`;
const signed = (amount: number, currency: string) =>
  `${amount > 0 ? '+' : ''}${formatMoney(amount, currency)}`;

/** December is when the year edition, Crypto Wrapped, is on offer. */
export const isWrappedSeason = (now: number) => new Date(now).getUTCMonth() === 11;

/** The swipeable cards of a recap, in the user's currency. */
export function storyCards(data: RewindResponse, currency: string): StoryCard[] {
  const { stats, rate } = data;
  const money = (usd: number) => formatMoney(usd * rate, currency);
  const wrapped = stats.period === 'year';
  const cards: StoryCard[] = [
    {
      id: 'intro',
      kicker: wrapped ? 'Crypto Wrapped' : 'Weekly Rewind',
      headline: wrapped ? 'Your year on Solana' : 'Your week on Solana',
      detail: stats.complete
        ? 'Swipe to see how it went.'
        : 'Older trades are still loading, so these numbers may grow.',
    },
  ];

  if (stats.trades === 0) {
    cards.push({
      id: 'quiet',
      kicker: 'Trades',
      headline: 'A quiet one',
      detail: wrapped ? 'No trades this year yet.' : 'No trades this week. Holding is a move too.',
    });
  } else {
    cards.push({
      id: 'trades',
      kicker: 'Trades',
      headline: `${stats.trades} trade${stats.trades === 1 ? '' : 's'}`,
      detail: `${money(stats.volumeUsd)} moved across ${stats.tokens} token${stats.tokens === 1 ? '' : 's'}.`,
    });
    if (stats.best) {
      const token = name(stats.best.symbol, stats.best.mint);
      const percent = stats.best.percent === null ? '' : ` (${Math.round(stats.best.percent)}%)`;
      cards.push({
        id: 'best',
        kicker: 'Best move',
        headline: `${token} ${signed(stats.best.usd * rate, currency)}`,
        detail:
          stats.best.kind === 'sold'
            ? `Profit you took on ${token}${percent}.`
            : `Still held, up${percent} on what you paid.`,
      });
    }
    cards.push({
      id: 'pnl',
      kicker: 'Profit and loss',
      headline: signed(stats.realizedUsd * rate, currency),
      detail:
        stats.unrealizedUsd === null
          ? 'Locked in by your sells.'
          : `Locked in by your sells. Still open on what you hold: ${signed(stats.unrealizedUsd * rate, currency)}.`,
    });
    if (stats.topToken) {
      cards.push({
        id: 'top',
        kicker: 'Favourite',
        headline: name(stats.topToken.symbol, stats.topToken.mint),
        detail: `Traded ${stats.topToken.trades} time${stats.topToken.trades === 1 ? '' : 's'}.`,
      });
    }
  }
  return cards;
}

/** Text for the share sheet; it always credits the data source. */
export function shareText(data: RewindResponse, currency: string): string {
  const lines = storyCards(data, currency)
    .filter((card) => card.id !== 'intro')
    .map((card) => `${card.kicker}: ${card.headline}. ${card.detail}`);
  const title = data.stats.period === 'year' ? 'My Crypto Wrapped' : 'My Weekly Rewind';
  return [`${title} on Wandapay`, ...lines, data.attribution].join('\n');
}
