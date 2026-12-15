import type { PropsWithChildren } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { colors, space, radius } from '@/theme';

export function Screen({ children }: PropsWithChildren) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      // A button works on the first tap even while the keyboard is up.
      keyboardShouldPersistTaps="handled"
    >
      {children}
      <Footer />
    </ScrollView>
  );
}

/** On every screen: where the data comes from, that it is not advice, and the policies. */
function Footer() {
  return (
    <View style={styles.footer}>
      <Text style={text.muted}>Data by CoinGecko API. Not financial advice.</Text>
      <View style={styles.links}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })}
        >
          <Text style={styles.link}>Privacy policy</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}
        >
          <Text style={styles.link}>Terms of use</Text>
        </Pressable>
      </View>
    </View>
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
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.9,
    lineHeight: 32,
  },
  heading: { color: colors.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  body: { color: colors.text, fontSize: 16, lineHeight: 23 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  mono: { color: colors.text, fontFamily: 'monospace', fontSize: 13, lineHeight: 20 },
});

const styles = StyleSheet.create({
  footer: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  links: { flexDirection: 'row', gap: space.md },
  link: { color: colors.accent, fontSize: 14, textDecorationLine: 'underline' },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.sm, paddingBottom: space.xl },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.sm,
  },
});
