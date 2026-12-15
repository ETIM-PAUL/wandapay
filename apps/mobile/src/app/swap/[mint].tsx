import {
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  SLIPPAGE_CHOICES_BPS,
  SOL_MINT,
  type SwapQuoteResponse,
  type SwapSide,
  type SwapSubmitResponse,
  type SwapWith,
  USDC_MINT,
} from '@wandapay/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { config } from '@/config';
import { ApiError } from '@/features/api/api-client';
import { formatMoney } from '@/features/prices/format';
import { Choice, Line, Result } from '@/features/swap/ui';
import { Verdict } from '@/features/token/safety-card';
import { useToken } from '@/features/token/queries';
import { needsAcknowledgement, quoteProblem, secondsLeft } from '@/features/swap/review';
import { useQuote, useSwap } from '@/features/swap/use-swap';
import { useWallet } from '@/features/wallet/wallet-provider';
import { colors, space } from '@/theme';

export default function SwapScreen() {
  const { mint, side } = useLocalSearchParams<{ mint: string; side?: string }>();
  if (typeof mint !== 'string' || !isSolanaAddress(mint)) {
    return (
      <Screen>
        <Card>
          <Text style={text.body}>That is not a Solana token address.</Text>
        </Card>
      </Screen>
    );
  }
  return <Swap key={mint} mint={mint} first={side === 'sell' ? 'sell' : 'buy'} />;
}

function Swap({ mint, first }: { mint: string; first: SwapSide }) {
  const token = useToken(mint);
  const symbol = token.data?.token.symbol.toUpperCase() ?? 'this token';
  const { account, connect } = useWallet();
  const quoteRequest = useQuote();
  const swap = useSwap();

  const [side, setSide] = useState<SwapSide>(first);
  const [using, setUsing] = useState<SwapWith>('SOL');
  const [amount, setAmount] = useState('');
  const [slippageBps, setSlippageBps] = useState<number>(SLIPPAGE_CHOICES_BPS[1]);
  const [understood, setUnderstood] = useState(false);
  const [takenAt, setTakenAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [done, setDone] = useState<SwapSubmitResponse | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const quote = quoteRequest.data;
  const left = quote ? secondsLeft(quote, takenAt, now) : 0;
  useEffect(() => {
    if (!quote || done) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [quote, done]);

  // Swaps run on mainnet. A devnet build can look but not trade.
  if (config.cluster !== 'mainnet-beta') {
    return (
      <Screen>
        <Card>
          <Text style={text.heading}>Swaps run on mainnet</Text>
          <Text style={text.body}>
            This build is connected to devnet, where these tokens do not trade. Use the Wandapay
            release build to swap.
          </Text>
        </Card>
      </Screen>
    );
  }

  if (done) return <Result done={done} kind="swap" again={() => reset()} />;

  function reset() {
    setDone(null);
    setUnderstood(false);
    setProblem(null);
    quoteRequest.reset();
    swap.reset();
  }

  async function getQuote() {
    if (!account) return;
    setProblem(null);
    setUnderstood(false);
    try {
      await quoteRequest.mutateAsync({
        mint,
        side,
        with: using,
        amount: amount.trim(),
        slippageBps,
        taker: account.address,
      });
      setTakenAt(Date.now());
      setNow(Date.now());
    } catch (error) {
      setProblem(quoteProblem(error instanceof ApiError ? error.reason : undefined));
    }
  }

  async function sign(current: SwapQuoteResponse) {
    setProblem(null);
    try {
      setDone(await swap.mutateAsync(current));
    } catch {
      // Declining in the wallet is a choice, not an error.
      setProblem('The swap was not signed, so nothing was sent.');
    }
  }

  const payLabel = side === 'buy' ? using : symbol;
  const ready = quote && left > 0 && !swap.isPending;
  const mustAsk = quote ? needsAcknowledgement(quote) : false;

  return (
    <Screen>
      <Card>
        <View style={styles.row}>
          {(['buy', 'sell'] as const).map((choice) => (
            <Choice
              key={choice}
              label={choice === 'buy' ? `Buy ${symbol}` : `Sell ${symbol}`}
              selected={side === choice}
              onPress={() => {
                setSide(choice);
                quoteRequest.reset();
              }}
            />
          ))}
        </View>
        <Text style={text.muted}>{side === 'buy' ? 'Pay with' : 'Receive'}</Text>
        <View style={styles.row}>
          {(['SOL', 'USDC'] as const).map((coin) => (
            <Choice
              key={coin}
              label={coin}
              selected={using === coin}
              onPress={() => {
                setUsing(coin);
                quoteRequest.reset();
              }}
            />
          ))}
        </View>
        <Text style={text.muted}>
          Amount of {payLabel} to {side === 'buy' ? 'spend' : 'sell'}
        </Text>
        <TextInput
          value={amount}
          onChangeText={(value) => {
            setAmount(value.replace(',', '.'));
            quoteRequest.reset();
          }}
          keyboardType="decimal-pad"
          placeholder="0.0"
          placeholderTextColor={colors.muted}
          style={styles.input}
          testID="swap-amount"
        />
        <Text style={text.muted}>Slippage limit</Text>
        <View style={styles.row}>
          {SLIPPAGE_CHOICES_BPS.map((bps) => (
            <Choice
              key={bps}
              label={`${bps / 100}%`}
              selected={slippageBps === bps}
              onPress={() => {
                setSlippageBps(bps);
                quoteRequest.reset();
              }}
            />
          ))}
        </View>
        {account ? (
          <Button
            title={quote ? 'Refresh quote' : 'Get quote'}
            variant={quote ? 'secondary' : 'primary'}
            busy={quoteRequest.isPending}
            disabled={!amount.trim()}
            onPress={() => void getQuote()}
            testID="swap-quote"
          />
        ) : (
          <Button title="Connect wallet" onPress={() => void connect().catch(() => undefined)} />
        )}
        {quoteRequest.isPending && <ActivityIndicator color={colors.accent} />}
        {problem && <Text style={text.error}>{problem}</Text>}
      </Card>

      {quote && (
        <>
          {quote.safety ? (
            <Verdict safety={quote.safety} />
          ) : (
            mustAsk && (
              <Card>
                <Text style={text.heading}>Safety check unavailable</Text>
                <Text style={text.body}>
                  We could not check {symbol} right now, so we cannot say whether it is safe. A
                  guide, not financial advice.
                </Text>
              </Card>
            )
          )}
          <Review quote={quote} symbol={symbol} left={left} />
          {mustAsk && (
            <Card>
              <View style={styles.ack}>
                <Switch value={understood} onValueChange={setUnderstood} testID="swap-ack" />
                <Text style={[text.body, styles.ackText]}>
                  I understand the risks and want to buy anyway.
                </Text>
              </View>
            </Card>
          )}
          <Button
            title={left > 0 ? 'Sign in wallet and swap' : 'Quote expired: refresh it'}
            busy={swap.isPending}
            disabled={!ready || (mustAsk && !understood)}
            onPress={() => void sign(quote)}
            testID="swap-sign"
          />
        </>
      )}
      <Text style={[text.muted, styles.center]}>{PRICE_ATTRIBUTION}</Text>
    </Screen>
  );
}

function Review({
  quote,
  symbol,
  left,
}: {
  quote: SwapQuoteResponse;
  symbol: string;
  left: number;
}) {
  const name = (mint: string) => (mint === SOL_MINT ? 'SOL' : mint === USDC_MINT ? 'USDC' : symbol);
  const value = (usd: number | null) =>
    usd === null
      ? ''
      : ` (${quote.approximate ? '≈' : ''}${formatMoney(usd * quote.rate, quote.currency)})`;

  return (
    <Card>
      <Text style={text.heading}>Review</Text>
      <Line
        label="You pay"
        value={`${quote.pay.amount} ${name(quote.pay.mint)}${value(quote.pay.usd)}`}
      />
      <Line
        label="You get about"
        value={`${quote.receive.amount} ${name(quote.receive.mint)}${value(quote.receive.usd)}`}
      />
      <Line label="At least" value={`${quote.minimumReceive} ${name(quote.receive.mint)}`} />
      <Line label="Slippage limit" value={`${quote.slippagePercent}%`} />
      {quote.priceImpactPercent !== null && (
        <Line label="Price impact" value={`${quote.priceImpactPercent.toFixed(2)}%`} />
      )}
      {quote.feePercent !== null && <Line label="Fee" value={`${quote.feePercent}%`} />}
      <Line label="Network cost" value={`${quote.networkCostSol} SOL`} />
      <Text style={text.muted}>
        {left > 0 ? `Quote good for ${left}s. ` : 'This quote has expired. '}
        Amounts come from a test run of the exact transaction, before you sign.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  input: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.sm,
  },
  ack: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  ackText: { flex: 1 },
  center: { textAlign: 'center' },
});
