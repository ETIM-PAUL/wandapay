import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, space } from '@/theme';

export function Screen({ children }: PropsWithChildren) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      // A button works on the first tap even while the keyboard is up.
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

/** A tab that later phases fill in. */
export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <Screen>
      <Card>
        <Text style={text.title}>{title}</Text>
        <Text style={text.body}>{body}</Text>
        <Text style={text.muted}>Coming soon.</Text>
      </Card>
    </Screen>
  );
}

export const text = StyleSheet.create({
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  heading: { color: colors.text, fontSize: 17, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  mono: { color: colors.text, fontFamily: 'monospace', fontSize: 14, lineHeight: 20 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: space.md,
    gap: space.sm,
  },
});
