import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/typography';
import { requestPinWidget } from 'react-native-android-widget';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { colors, space } from '@/theme';

import { redrawWidgets } from './refresh';
import { readHidden, saveHidden } from './widget-store';

/** Adds the widget, and hides its amounts. The switch lives here, behind the app lock. */
export function WidgetCard() {
  const [hidden, setHidden] = useState(false);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    void readHidden().then(setHidden);
  }, []);

  async function change(next: boolean) {
    setHidden(next);
    await saveHidden(next);
    await redrawWidgets();
  }

  return (
    <Card>
      <Text style={text.heading}>Home-screen widget</Text>
      <Text style={text.muted}>Your spendable balance and a Scan button, without opening.</Text>
      <View style={styles.row}>
        <Text style={[text.body, styles.grow]}>Hide amounts on the widget</Text>
        <Switch
          accessibilityLabel="Hide amounts on the widget"
          value={hidden}
          onValueChange={(next) => void change(next)}
          trackColor={{ true: colors.accent, false: colors.border }}
        />
      </View>
      <Button
        title="Add to home screen"
        variant="secondary"
        onPress={() =>
          void requestPinWidget({ widgetName: 'BalanceLarge' }).then((ok) => setUnsupported(!ok))
        }
      />
      {unsupported && (
        <Text style={text.muted}>
          Long-press your home screen, choose Widgets, then find Wandapay.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
