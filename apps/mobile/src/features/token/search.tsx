import { useQuery } from '@tanstack/react-query';
import { PRICE_ATTRIBUTION, type SearchResponse, type TokenMatch } from '@wandapay/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { formatChange, formatPrice } from '@/features/prices/format';
import { useFiatPrices } from '@/features/prices/use-fiat-prices';
import { colors, space, radius } from '@/theme';

import { useTokenLookup } from './lookup';
import { readSearchInput } from './scan-input';

/** Waits for a pause in typing, so each letter does not become a request. */
const PAUSE_MS = 400;

/** Finds a token by name, ticker, address or link. */
export function TokenSearch({ onOpen }: { onOpen: (mint: string) => void }) {
  const [value, setValue] = useState('');
  const [settled, setSettled] = useState('');
  const lookup = useTokenLookup(onOpen);
  const input = readSearchInput(value);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);

  const paused = readSearchInput(settled);

  return (
    <>
      <Card>
        <Text style={text.heading}>Find any Solana token</Text>
        <TextInput
          accessibilityLabel="Token name, ticker, address or link"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(next) => {
            setValue(next);
            lookup.reset();
          }}
          onSubmitEditing={() => input.kind === 'direct' && lookup.submit(value)}
          placeholder="Name, ticker, address or link"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.input}
          testID="token-search"
          value={value}
        />
        {input.kind === 'direct' && (
          <Button title="Open token" busy={lookup.busy} onPress={() => lookup.submit(value)} />
        )}
        {lookup.payment && (
          <Button
            title="Check the token this payment asks for"
            variant="secondary"
            busy={lookup.busy}
            onPress={() => void lookup.checkPayment(lookup.payment!)}
          />
        )}
        {lookup.error && <Text style={text.error}>{lookup.error}</Text>}
      </Card>
      {input.kind === 'search' && paused.kind === 'search' && (
        <Results query={paused.query} onOpen={onOpen} />
      )}
    </>
  );
}

function Results({ query, onOpen }: { query: string; onOpen: (mint: string) => void }) {
  const api = useApi();
  const search = useQuery({
    queryKey: ['search', query.toLowerCase()],
    queryFn: () => api.get<SearchResponse>(`/v1/tokens/search?q=${encodeURIComponent(query)}`),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const results = search.data?.results ?? [];
  const prices = useFiatPrices({ mints: results.map((result) => result.mint) });

  if (search.isPending) {
    return (
      <Card>
        <ActivityIndicator color={colors.accent} />
      </Card>
    );
  }
  if (!search.data) {
    const reason = search.error instanceof ApiError ? search.error.reason : undefined;
    return (
      <Card>
        <Text style={text.muted}>
          {reason ?? 'We could not reach Wandapay. Check your connection and try again.'}
        </Text>
        <Button title="Try again" variant="secondary" onPress={() => void search.refetch()} />
      </Card>
    );
  }

  return (
    <Card>
      {results.length === 0 && (
        <Text style={text.muted}>No Solana token matches that. Try its address.</Text>
      )}
      {results.map((token) => (
        <Result key={token.mint} token={token} prices={prices.data} onOpen={onOpen} />
      ))}
      <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
    </Card>
  );
}

function Result({
  token: { mint, symbol, name },
  prices,
  onOpen,
}: {
  token: TokenMatch;
  prices: ReturnType<typeof useFiatPrices>['data'];
  onOpen: (mint: string) => void;
}) {
  const price = prices?.prices[mint];

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(mint)}
      style={({ pressed }) => [styles.result, pressed && styles.dim]}
    >
      <View style={styles.grow}>
        <Text style={styles.symbol}>{symbol.toUpperCase()}</Text>
        {/* The address tells copies of one name apart, so a long name must not push it off. */}
        <Text numberOfLines={1} style={text.muted}>
          {mint.slice(0, 4)}…{mint.slice(-4)} · {name}
        </Text>
      </View>
      {price && (
        <View style={styles.right}>
          <Text style={styles.symbol}>{formatPrice(price, prices!.currency)}</Text>
          {price.change24h !== null && (
            <Text style={price.change24h >= 0 ? styles.up : styles.down}>
              {formatChange(price.change24h)}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    color: colors.text,
    fontSize: 16,
  },
  result: { flexDirection: 'row', gap: space.sm, paddingVertical: space.sm },
  dim: { opacity: 0.6 },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  symbol: { color: colors.text, fontSize: 16, fontWeight: '700' },
  up: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  down: { color: colors.danger, fontSize: 14, fontWeight: '600' },
});
