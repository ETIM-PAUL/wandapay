import {
  type PayOption,
  type PayQuoteResponse,
  parsePayRequest,
  PRICE_ATTRIBUTION,
  SOL_MINT,
  type SwapSubmitResponse,
  USDC_MINT,
} from '@wandapay/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { config } from '@/config';
import { ApiError } from '@/features/api/api-client';
import { usePay, usePayOptions, usePayQuote } from '@/features/pay/use-pay';
import { formatMoney } from '@/features/prices/format';
import { needsPayAcknowledgement, secondsLeft } from '@/features/swap/review';
import { Line, Result } from '@/features/swap/ui';
import { useToken } from '@/features/token/queries';
import { Verdict } from '@/features/token/safety-card';
import { useWallet } from '@/features/wallet/wallet-provider';
import { colors, space, radius } from '@/theme';

type Request = NonNullable<ReturnType<typeof parsePayRequest>>;

/** A scanned Solana Pay request: what it asks, which token to pay with, and one signed payment. */
export default function Pay() {
  const { request } = useLocalSearchParams<{ request?: string }>();
  const parsed = typeof request === 'string' ? parsePayRequest(request) : undefined;
  if (!parsed || typeof request !== 'string') {
    return (
      <Screen>
        <Card>
          <Text style={text.body}>That is not a payment request Wandapay can read.</Text>
        </Card>
      </Screen>
    );
  }
  return <Payment link={request} request={parsed} />;
}

function Payment({ link, request }: { link: string; request: Request }) {
  const { account, connect } = useWallet();
  const options = usePayOptions(link, account?.address);
  const quoteRequest = usePayQuote();
  const payment = usePay();
  const [picked, setPicked] = useState<string | null>(null);
  // These belong to one quote: asking for another (a new `key`) clears them.
  const [acknowledged, setAcknowledged] = useState<string | null>(null);
  const [takenAt, setTakenAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [done, setDone] = useState<SwapSubmitResponse | null>(null);
  const [failure, setFailure] = useState<{ key: string; text: string } | null>(null);
  const [refresh, setRefresh] = useState(0);

  const mainnet = config.cluster === 'mainnet-beta';
  const chosen = picked ?? options.data?.suggested ?? options.data?.options[0]?.mint ?? null;
  const quote = quoteRequest.data;
  const left = quote ? secondsLeft(quote, takenAt, now) : 0;
  const { mutateAsync: requestQuote, reset: resetQuote } = quoteRequest;
  const taker = account?.address;

  const key = `${chosen}:${refresh}`;
  const problem = failure?.key === key ? failure.text : null;
  const understood = acknowledged === key;

  // Fetch a fresh quote whenever the chosen token changes: it is locked for 30 seconds.
  useEffect(() => {
    if (!mainnet || !taker || !chosen) return;
    let current = true;
    requestQuote({ request: link, payWith: chosen, taker })
      .then(() => {
        if (current) {
          setTakenAt(Date.now());
          setNow(Date.now());
        }
      })
      .catch((error: unknown) => {
        if (current) {
          setFailure({
            key,
            text:
              error instanceof ApiError && error.reason
                ? error.reason
                : 'We could not get a quote. Check your connection and try again.',
          });
        }
      });
    return () => {
      current = false;
    };
  }, [mainnet, taker, chosen, link, key, requestQuote]);

  useEffect(() => {
    if (!quote || done) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [quote, done]);

  if (done) {
    return (
      <Result
        done={done}
        kind="payment"
        again={() => {
          setDone(null);
          resetQuote();
          setRefresh((value) => value + 1);
        }}
      />
    );
  }

  async function sign(current: PayQuoteResponse) {
    try {
      setDone(await payment.mutateAsync(current));
    } catch {
      // Declining in the wallet is a choice, not an error.
      setFailure({ key, text: 'The payment was not signed, so nothing was sent.' });
    }
  }

  const mustAsk = quote ? needsPayAcknowledgement(quote) : false;
  const ready = quote && left > 0 && !payment.isPending;

  return (
    <Screen>
      <Summary request={request} />
      {!mainnet ? (
        <Card>
          <Text style={text.heading}>Payments run on mainnet</Text>
          <Text style={text.body}>
            This build is connected to devnet. Use the Wandapay release build to pay.
          </Text>
        </Card>
      ) : !account ? (
        <Card>
          <Text style={text.body}>Connect your wallet to see what you can pay with.</Text>
          <Button title="Connect wallet" onPress={() => void connect().catch(() => undefined)} />
        </Card>
      ) : (
        <>
          <Options
            loading={options.isPending}
            failed={options.isError}
            options={options.data?.options ?? []}
            chosen={chosen}
            onPick={setPicked}
            retry={() => void options.refetch()}
          />
          {chosen && quoteRequest.isPending && (
            <Card>
              <ActivityIndicator color={colors.accent} />
              <Text style={text.muted}>Checking the token and pricing the payment…</Text>
            </Card>
          )}
          {problem && (
            <Card>
              <Text style={text.error}>{problem}</Text>
              <Button
                title="Try again"
                variant="secondary"
                onPress={() => setRefresh((value) => value + 1)}
              />
            </Card>
          )}
          {quote && !quoteRequest.isPending && (
            <>
              {quote.safety ? (
                <Verdict safety={quote.safety} />
              ) : (
                mustAsk && (
                  <Card>
                    <Text style={text.heading}>Safety check unavailable</Text>
                    <Text style={text.body}>
                      We could not check this token right now. A guide, not financial advice.
                    </Text>
                  </Card>
                )
              )}
              <Review quote={quote} left={left} />
              {mustAsk && (
                <Card>
                  <View style={styles.ack}>
                    <Switch
                      value={understood}
                      onValueChange={(value) => setAcknowledged(value ? key : null)}
                      testID="pay-ack"
                    />
                    <Text style={[text.body, styles.ackText]}>
                      I understand the risks and want to pay with this token.
                    </Text>
                  </View>
                </Card>
              )}
              <Button
                title={left > 0 ? 'Sign in wallet and pay' : 'Quote expired: refresh it'}
                busy={payment.isPending}
                disabled={left > 0 ? !ready || (mustAsk && !understood) : false}
                onPress={() => (left > 0 ? void sign(quote) : setRefresh((value) => value + 1))}
                testID="pay-sign"
              />
            </>
          )}
        </>
      )}
      <Text style={[text.muted, styles.center]}>{PRICE_ATTRIBUTION}</Text>
    </Screen>
  );
}

function Summary({ request }: { request: Request }) {
  const mint = request.splToken ?? SOL_MINT;
  const token = useToken(mint);
  const symbol = token.data?.token.symbol.toUpperCase() ?? (mint === SOL_MINT ? 'SOL' : 'token');
  return (
    <Card>
      <Text style={text.muted}>Payment request</Text>
      {request.label && <Text style={text.title}>{request.label}</Text>}
      {request.message && <Text style={text.body}>{request.message}</Text>}
      <Text style={text.heading} testID="pay-amount">
        {request.fiat
          ? formatMoney(request.fiat.amount, request.fiat.currency)
          : request.amount
            ? `${request.amount} ${symbol}`
            : `Any amount of ${symbol}`}
      </Text>
      <Text style={text.muted}>To</Text>
      <Text selectable style={text.mono}>
        {request.recipient}
      </Text>
    </Card>
  );
}

function Options({
  loading,
  failed,
  options,
  chosen,
  onPick,
  retry,
}: {
  loading: boolean;
  failed: boolean;
  options: PayOption[];
  chosen: string | null;
  onPick: (mint: string) => void;
  retry: () => void;
}) {
  if (loading) {
    return (
      <Card>
        <ActivityIndicator color={colors.accent} />
        <Text style={text.muted}>Looking at what you hold…</Text>
      </Card>
    );
  }
  if (failed) {
    return (
      <Card>
        <Text style={text.muted}>We could not read your wallet. Try again.</Text>
        <Button title="Try again" variant="secondary" onPress={retry} />
      </Card>
    );
  }
  if (options.length === 0) {
    return (
      <Card>
        <Text style={text.heading}>Not enough to pay this</Text>
        <Text style={text.muted}>
          You do not hold enough of any token with deep enough liquidity, or enough USDC.
        </Text>
      </Card>
    );
  }
  return (
    <Card>
      <Text style={text.heading}>Pay with</Text>
      {options.map((option, index) => (
        <Pressable
          key={option.mint}
          accessibilityRole="button"
          accessibilityState={{ selected: option.mint === chosen }}
          onPress={() => onPick(option.mint)}
          style={[styles.option, option.mint === chosen && styles.picked]}
        >
          <View style={styles.optionHead}>
            <Text style={text.body}>
              {option.symbol?.toUpperCase() ?? `${option.mint.slice(0, 4)}…`} · {option.amount}
            </Text>
            {index === 0 && option.mint !== USDC_MINT && <Text style={styles.best}>Suggested</Text>}
          </View>
          <Text style={text.muted}>{option.reason}</Text>
        </Pressable>
      ))}
    </Card>
  );
}

function Review({ quote, left }: { quote: PayQuoteResponse; left: number }) {
  const name =
    quote.pay.mint === USDC_MINT ? 'USDC' : quote.pay.mint === SOL_MINT ? 'SOL' : 'tokens';
  const worth =
    quote.pay.usd === null
      ? ''
      : ` (${quote.approximate ? '≈' : ''}${formatMoney(quote.pay.usd * quote.rate, quote.currency)})`;
  const swaps = quote.pay.mint !== USDC_MINT;
  return (
    <Card>
      <Text style={text.heading}>Review</Text>
      <Line label="You pay" value={`${quote.pay.amount} ${name}${worth}`} />
      <Line label="Shop receives exactly" value={`${quote.merchantReceives} USDC`} />
      {swaps && Number(quote.changeUsdc) > 0 && (
        <Line label="Change back, at least" value={`${quote.changeUsdc} USDC`} />
      )}
      {swaps && <Line label="Slippage limit" value={`${quote.slippagePercent}%`} />}
      <Line label="Network cost" value={`${quote.networkCostSol} SOL`} />
      <Text style={text.muted}>
        {left > 0 ? `Quote locked for ${left}s. ` : 'This quote has expired. '}
        Amounts come from a test run of the exact payment, before you sign.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xs,
  },
  picked: { borderColor: colors.accent, borderWidth: 2 },
  optionHead: { flexDirection: 'row', justifyContent: 'space-between' },
  best: { color: colors.accent, fontWeight: '700' },
  ack: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  ackText: { flex: 1 },
  center: { textAlign: 'center' },
});
