import { type ComponentProps } from 'react';
import { StyleSheet, Text as NativeText } from 'react-native';

import { fonts } from '@/theme';

/**
 * Text in the app's typeface. React Native has no global font, and each weight is a separate
 * font file, so the weight in a style picks the matching family here.
 */
export function Text({ style, ...props }: ComponentProps<typeof NativeText>) {
  const flat = StyleSheet.flatten(style) ?? {};
  const weight = Number(flat.fontWeight === 'bold' ? 700 : (flat.fontWeight ?? 400));
  const mono = flat.fontFamily === 'monospace';
  const family = mono
    ? weight >= 500
      ? fonts.monoMedium
      : fonts.mono
    : weight >= 700
      ? fonts.bold
      : weight >= 600
        ? fonts.semibold
        : weight >= 500
          ? fonts.medium
          : fonts.regular;
  // The family already carries the weight; leaving fontWeight set would fake-bold it on Android.
  return <NativeText {...props} style={[flat, { fontFamily: family, fontWeight: undefined }]} />;
}
