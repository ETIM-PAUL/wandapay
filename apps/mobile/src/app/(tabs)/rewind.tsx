import { type RewindPeriod, SOL_MINT } from '@wandapay/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { useCurrency } from '@/features/currency/currency-provider';
import { isWrappedSeason, shareText, storyCards } from '@/features/rewind/cards';
import { usePerks } from '@/features/perks/use-perks';
import { useRewind, useTurnOnMoments } from '@/features/rewind/use-rewind';
import { useWallet } from '@/features/wallet/wallet-provider';
import { colors, space, radius } from '@/theme';

/** Each card sits on its own soft field, so a swipe reads as turning a page. */
const FIELDS = [colors.mint, colors.blush, colors.sand];

function Rewind({ address }: { address: string }) {
  const { currency } = useCurrency();
  const { width } = useWindowDimensions();
  const [now] = useState(() => Date.now());
  const [period, setPeriod] = useState<RewindPeriod>('week');
  const { data, isPending, error, refetch } = useRewind(address, period);
  const moments = useTurnOnMoments(address);
  const perks = usePerks(address);
  const cardWidth = width - space.md * 2;

  return (
    <Screen>
      {isWrappedSeason(now) || perks.data?.genesis ? (
        <View style={styles.row}>
          <Button
            title="This week"
            variant={period === 'week' ? 'primary' : 'secondary'}
            onPress={() => setPeriod('week')}
          />
          <Button
            title="Crypto Wrapped"
            variant={period === 'year' ? 'primary' : 'secondary'}
            onPress={() => setPeriod('year')}
            testID="wrapped"
          />
        </View>
      ) : null}

      {isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {error ? (
        <Card>
          <Text style={text.error}>We could not build your Rewind.</Text>
          <Button title="Try again" onPress={() => void refetch()} />
        </Card>
      ) : null}

      {data && currency ? (
        <>
          <FlatList
            data={storyCards(data, currency)}
            keyExtractor={(card) => `${period}-${card.id}`}
            horizontal
            pagingEnabled
            snapToInterval={cardWidth + space.sm}
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={{ width: space.sm }} />}
            renderItem={({ item, index }) => (
              <View
                style={[
                  styles.story,
                  { width: cardWidth, backgroundColor: FIELDS[index % FIELDS.length] },
                ]}
              >
                <Text style={styles.kicker}>{item.kicker}</Text>
                <Text style={styles.headline}>{item.headline}</Text>
                <Text style={text.body}>{item.detail}</Text>
              </View>
            )}
          />
          {data.moments.length > 0 ? (
            <Card>
              <Text style={text.heading}>Moments</Text>
              {data.moments.map((moment) => (
                <View key={moment.key} style={styles.moment}>
                  <Text style={text.body}>{moment.title}</Text>
                  <Text style={text.muted}>{moment.body}</Text>
                </View>
              ))}
            </Card>
          ) : null}
          {data.badges.length > 0 || perks.data?.genesis ? (
            <Card>
              <Text style={text.heading}>Your trader badges</Text>
              {perks.data?.genesis ? (
                <View style={styles.moment}>
                  <Text style={text.body}>Seeker Genesis</Text>
                  <Text style={text.muted}>You hold a Seeker Genesis Token.</Text>
                </View>
              ) : null}
              {data.badges.map((badge) => (
                <View key={badge.id} style={styles.moment}>
                  <Text style={text.body}>{badge.name}</Text>
                  <Text style={text.muted}>{badge.reason}</Text>
                </View>
              ))}
            </Card>
          ) : null}
          <Button
            title="What if you had saved in SOL"
            variant="secondary"
            onPress={() => router.push({ pathname: '/whatif/[mint]', params: { mint: SOL_MINT } })}
            testID="rewind-whatif"
          />
          <Button
            title="Share"
            variant="secondary"
            onPress={() => void Share.share({ message: shareText(data, currency) })}
            testID="share-rewind"
          />
          <Text style={text.muted}>{data.attribution}</Text>
        </>
      ) : null}

      <Card>
        <Text style={text.heading}>Get Moments as they happen</Text>
        <Text style={text.muted}>
          A push when a token you hold hits an all-time high, is up 50% since you bought it, or
          reaches its one-year mark. Plus your Rewind every Sunday evening.
        </Text>
        <Button
          title={moments.isSuccess ? 'Moments are on' : 'Turn on Moments'}
          disabled={moments.isSuccess}
          busy={moments.isPending}
          onPress={() => moments.mutate()}
          testID="moments-on"
        />
        {moments.error ? <Text style={text.error}>{moments.error.message}</Text> : null}
      </Card>
    </Screen>
  );
}

export default function RewindTab() {
  const { account } = useWallet();
  if (!account) {
    return (
      <Screen>
        <Card>
          <Text style={text.heading}>Your Rewind</Text>
          <Text style={text.muted}>Connect your wallet on Home to see your week.</Text>
        </Card>
      </Screen>
    );
  }
  return <Rewind address={account.address} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  story: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 300,
    justifyContent: 'center',
    gap: space.sm,
  },
  kicker: {
    color: colors.text,
    fontFamily: 'monospace',
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'uppercase',
  },
  headline: {
    color: colors.text,
    fontSize: 44,
    fontWeight: '600',
    letterSpacing: -1.6,
    lineHeight: 48,
  },
  moment: { gap: 2, paddingVertical: space.xs },
});
