import { PRICE_ATTRIBUTION, type WalletResponse, type WalletTrade } from '@wandapay/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { formatChange, formatMoney } from '@/features/prices/format';
import { Unavailable } from '@/features/token/unavailable';
import { colors, space } from '@/theme';

import { usePortfolio, useTrades } from './queries';
import {
  formatAmount,
  type Portfolio,
  type PortfolioRow,
  summarize,
  tokenLabel,
  tradesToday,
} from './summary';

/** Turns the response's dollars into the user's currency. */
type Money = (usd: number) => string;

const signed = (money: Money, usd: number) => `${usd > 0 ? '+' : ''}${money(usd)}`;
const tone = (value: number) => (value >= 0 ? styles.up : styles.down);

/** The wallet's balance, what changed it, and what it holds. */
export function PortfolioCards({ address }: { address: string }) {
  const query = usePortfolio(address);

  if (query.isPending) {
    return (
      <Card>
        <Text style={text.muted}>Reading your wallet. A busy one can take a little while.</Text>
        <ActivityIndicator color={colors.accent} />
      </Card>
    );
  }
  if (!query.data) {
    return (
      <Unavailable title="Your money" error={query.error} retry={() => void query.refetch()} />
    );
  }

  const data = query.data;
  const money: Money = (usd) =>
    `${data.approximate ? '≈' : ''}${formatMoney(usd * data.rate, data.currency)}`;
  const portfolio = summarize(data);

  return (
    <>
      <BalanceCard data={data} portfolio={portfolio} money={money} outdated={query.isError} />
      <TodayCard address={address} portfolio={portfolio} money={money} />
      <HoldingsCard portfolio={portfolio} money={money} />
    </>
  );
}

function BalanceCard({
  data: { pnl, approximate },
  portfolio: { totalUsd, dayChange, minor },
  money,
  outdated,
}: {
  data: WalletResponse;
  portfolio: Portfolio;
  money: Money;
  outdated: boolean;
}) {
  const unpriced = minor.filter((row) => row.valueUsd === null).length;

  return (
    <Card>
      <Text style={text.muted}>Total balance</Text>
      <Text style={styles.total} testID="total-balance">
        {money(totalUsd)}
      </Text>
      {dayChange && (
        <Text style={[styles.change, tone(dayChange.usd)]}>
          {signed(money, dayChange.usd)} ({formatChange(dayChange.percent)}) from price moves in 24
          hours
        </Text>
      )}
      {unpriced > 0 && (
        <Text style={text.muted}>
          {unpriced === 1 ? '1 token has' : `${unpriced} tokens have`} no price and isn&apos;t
          counted.
        </Text>
      )}

      <View style={styles.divider} />
      {pnl ? (
        <>
          <Line label="Profit from sales" value={pnl.realizedUsd} money={money} />
          <Line label="Profit on what you still hold" value={pnl.unrealizedUsd} money={money} />
          {!pnl.complete && (
            <Text style={text.muted}>
              Some transactions are missing from these figures. The newest load first.
            </Text>
          )}
          {pnl.tokens.some((token) => token.partial) && (
            <Text style={text.muted}>
              Tokens received without a purchase are left out of the profit figures.
            </Text>
          )}
        </>
      ) : (
        <Text style={text.muted}>We couldn&apos;t read your trade history just now.</Text>
      )}

      {approximate && (
        <Text style={text.muted}>Converted from US dollars, so amounts are approximate.</Text>
      )}
      {outdated && <Text style={text.muted}>These figures may be out of date.</Text>}
      <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
    </Card>
  );
}

function Line({ label, value, money }: { label: string; value: number; money: Money }) {
  return (
    <View style={styles.row}>
      <Text style={[text.muted, styles.grow]}>{label}</Text>
      <Text style={[styles.value, tone(value)]}>{signed(money, value)}</Text>
    </View>
  );
}

/** What moved the money today: price moves, and the trades of the last 24 hours. */
function TodayCard({
  address,
  portfolio: { movers },
  money,
}: {
  address: string;
  portfolio: Portfolio;
  money: Money;
}) {
  const query = useTrades(address, true);
  const trades = query.data ? tradesToday(query.data.trades, query.dataUpdatedAt) : [];

  return (
    <Card>
      <Text style={text.heading}>What moved your money today</Text>
      {movers.map((row) => (
        <View key={row.mint} style={styles.row}>
          <Text style={[text.body, styles.grow]}>
            {row.label} {row.dayChangeUsd! >= 0 ? 'rose' : 'fell'}{' '}
            {Math.abs(row.change24h!).toFixed(1)}%
          </Text>
          <Text style={[styles.value, tone(row.dayChangeUsd!)]}>
            {signed(money, row.dayChangeUsd!)}
          </Text>
        </View>
      ))}
      {movers.length === 0 && <Text style={text.muted}>No price moves to report.</Text>}

      <View style={styles.divider} />
      {query.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : !query.data ? (
        <Text style={text.muted}>We couldn&apos;t load your trades.</Text>
      ) : trades.length === 0 ? (
        <Text style={text.muted}>No trades found in the last 24 hours.</Text>
      ) : (
        trades
          .slice(0, 5)
          .map((trade) => <TradeRow key={trade.signature} trade={trade} money={money} />)
      )}
      {trades.length > 5 && <Text style={text.muted}>And {trades.length - 5} more trades.</Text>}
      <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
    </Card>
  );
}

function TradeRow({ trade: { from, to, valueUsd }, money }: { trade: WalletTrade; money: Money }) {
  return (
    <View style={styles.row}>
      <Text style={[text.body, styles.grow]}>
        Swapped {formatAmount(from.amount)} {tokenLabel(from.mint, from.symbol)} for{' '}
        {formatAmount(to.amount)} {tokenLabel(to.mint, to.symbol)}
      </Text>
      {valueUsd !== null && <Text style={text.muted}>{money(valueUsd)}</Text>}
    </View>
  );
}

function HoldingsCard({
  portfolio: { rows, minor },
  money,
}: {
  portfolio: Portfolio;
  money: Money;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? [...rows, ...minor] : rows.slice(0, 10);
  const hidden = rows.length + minor.length - shown.length;

  return (
    <Card>
      <Text style={text.heading}>Your tokens</Text>
      {rows.length + minor.length === 0 && (
        <Text style={text.muted}>This wallet holds nothing yet.</Text>
      )}
      {shown.map((row) => (
        <HoldingRow key={row.mint} row={row} money={money} />
      ))}
      {(hidden > 0 || all) && (
        <Button
          title={all ? 'Show fewer' : `Show ${hidden} more`}
          variant="secondary"
          onPress={() => setAll(!all)}
        />
      )}
      <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
    </Card>
  );
}

function HoldingRow({ row, money }: { row: PortfolioRow; money: Money }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/token/${row.mint}`)}
      style={({ pressed }) => [styles.holding, pressed && styles.dim]}
    >
      <View style={styles.row}>
        <Text style={[styles.value, styles.grow]}>{row.label}</Text>
        <Text style={styles.value}>{row.valueUsd === null ? 'No price' : money(row.valueUsd)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={[text.muted, styles.grow]}>{formatAmount(row.amount)}</Text>
        {row.change24h !== null && (
          <Text style={[styles.small, tone(row.change24h)]}>{formatChange(row.change24h)}</Text>
        )}
      </View>
      {row.profitUsd !== null && (
        <Text style={[styles.small, tone(row.profitUsd)]}>
          Profit so far {signed(money, row.profitUsd)}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  total: { color: colors.text, fontSize: 36, fontWeight: '800' },
  change: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  grow: { flex: 1 },
  value: { color: colors.text, fontSize: 15, fontWeight: '700' },
  small: { fontSize: 14, fontWeight: '600' },
  up: { color: colors.accent },
  down: { color: colors.danger },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  holding: { gap: 2, paddingVertical: space.xs },
  dim: { opacity: 0.6 },
});
