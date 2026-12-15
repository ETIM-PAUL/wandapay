import { useQueryClient } from '@tanstack/react-query';
import { parsePayRequest, type ResolveResponse } from '@wandapay/shared';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { colors, space, radius } from '@/theme';

import { readScanInput } from './scan-input';

/** Finds the token a scanned or typed string means, then hands its address to `onFound`. */
export function useTokenLookup(
  onFound: (mint: string) => void,
  /** Called with a Solana Pay link that can be paid. Without it the token is offered instead. */
  onPayment?: (request: string) => void,
) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set for a payment request, so the user can choose to check the token it asks for. */
  const [payment, setPayment] = useState<string | null>(null);
  // The camera reports the same code many times a second.
  const running = useRef(false);

  const find = useCallback(
    async (query: string) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setError(null);
      setPayment(null);
      try {
        const found = await api.get<ResolveResponse>(
          `/v1/tokens/resolve?q=${encodeURIComponent(query)}`,
        );
        queryClient.setQueryData(['token', found.token.mint], found);
        onFound(found.token.mint);
      } catch (cause) {
        const status = cause instanceof ApiError ? cause.status : undefined;
        setError(
          status === 404
            ? 'No token found for that. It may be a wallet address.'
            : ((cause instanceof ApiError ? cause.reason : undefined) ??
                'We could not reach Wandapay. Check your connection and try again.'),
        );
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [api, queryClient, onFound],
  );

  const submit = useCallback(
    (raw: string) => {
      const input = readScanInput(raw);
      if (input.kind === 'token') return void find(input.query);
      if (input.kind === 'payment' && onPayment && parsePayRequest(input.query)) {
        return onPayment(input.query);
      }
      setPayment(input.kind === 'payment' ? input.query : null);
      setError(input.kind === 'unknown' ? input.message : null);
    },
    [find, onPayment],
  );

  const reset = useCallback(() => {
    setError(null);
    setPayment(null);
  }, []);

  return { submit, checkPayment: find, reset, busy, error, payment };
}

export type TokenLookup = ReturnType<typeof useTokenLookup>;

/** Type or paste a token, and see what came of it. */
export function LookupCard({ lookup, title }: { lookup: TokenLookup; title: string }) {
  const [value, setValue] = useState('');

  return (
    <Card>
      <Text style={text.heading}>{title}</Text>
      <TextInput
        accessibilityLabel="Token address, ticker or link"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setValue}
        onSubmitEditing={() => lookup.submit(value)}
        placeholder="Address, ticker or link"
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        style={styles.input}
        testID="token-input"
        value={value}
      />
      <Button
        title="Check token"
        busy={lookup.busy}
        disabled={!value.trim()}
        onPress={() => lookup.submit(value)}
        testID="check-token"
      />
      {lookup.payment && (
        <>
          <Text style={text.body}>
            This is a payment request. Paying by scan isn&apos;t ready yet, so nothing will be sent.
          </Text>
          <Button
            title="Check the token it asks for"
            variant="secondary"
            busy={lookup.busy}
            onPress={() => void lookup.checkPayment(lookup.payment!)}
          />
        </>
      )}
      {lookup.error && <Text style={text.error}>{lookup.error}</Text>}
    </Card>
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
});
