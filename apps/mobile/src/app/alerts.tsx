import { type Alert, describeAlert } from '@wandapay/shared';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { PushUnavailable, useAlerts, useDeleteAlert } from '@/features/alerts/use-alerts';
import { colors, space } from '@/theme';

export default function Alerts() {
  const query = useAlerts();
  const remove = useDeleteAlert();

  if (query.isPending) {
    return (
      <Screen>
        <Card>
          <ActivityIndicator color={colors.accent} />
        </Card>
      </Screen>
    );
  }
  if (!query.data) {
    const error = query.error;
    return (
      <Screen>
        <Card>
          <Text style={text.heading}>Alerts</Text>
          <Text style={text.muted}>
            {error instanceof PushUnavailable
              ? error.message
              : error instanceof ApiError && error.reason
                ? error.reason
                : 'We could not reach Wandapay. Check your connection and try again.'}
          </Text>
          <Button title="Try again" variant="secondary" onPress={() => void query.refetch()} />
        </Card>
      </Screen>
    );
  }

  const { alerts, pushConfigured } = query.data;
  return (
    <Screen>
      {!pushConfigured && (
        <Card>
          <Text style={text.muted}>
            Alerts are saved, but this server has no push set up yet, so no notification will be
            sent.
          </Text>
        </Card>
      )}
      {alerts.length === 0 ? (
        <Card>
          <Text style={text.body}>No alerts yet. Open a token and set one.</Text>
          <Button
            title="Search tokens"
            variant="secondary"
            onPress={() => router.push('/markets')}
          />
        </Card>
      ) : (
        alerts.map((alert) => (
          <Row key={alert.id} alert={alert} onDelete={() => remove.mutate(alert.id)} />
        ))
      )}
    </Screen>
  );
}

function Row({ alert, onDelete }: { alert: Alert; onDelete: () => void }) {
  const fired = alert.firedAt !== undefined;
  return (
    <Card>
      <Text style={text.body}>{describeAlert(alert)}</Text>
      <View style={styles.row}>
        <Text style={fired ? styles.fired : text.muted}>{fired ? 'Went off' : 'Watching'}</Text>
        {fired && (
          <Button
            title="Swap"
            variant="secondary"
            onPress={() => router.push({ pathname: '/swap/[mint]', params: { mint: alert.mint } })}
          />
        )}
        <Button title="Delete" variant="secondary" onPress={onDelete} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    justifyContent: 'space-between',
  },
  fired: { color: colors.warning, fontWeight: '700' },
});
