import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { familyOf, SIZE_SCALE, scaled, useFontPref } from '@/lib/fontPref';

/**
 * The app's Text: React Native's, with the text size and font chosen in Settings (src/lib/fontPref.ts). Every file
 * imports Text from here, not from react-native (a ref passes through in rest, as React 19 has it). With the usual
 * size and font it is exactly React Native's Text.
 * A style that names a font of its own (monospace digits on a scoreboard, say) keeps it; only the size grows.
 */
export function Text({ style, ...rest }: TextProps) {
  const { size, face } = useFontPref();
  const scale = SIZE_SCALE[size];
  const family = familyOf(face);
  if (scale === 1 && !family) return <RNText style={style} {...rest} />;
  const flat = StyleSheet.flatten(style) ?? {};
  // Only a size the style names grows: a Text inside another, with no size of its own, takes its parent's (already grown).
  const extra = {
    ...(typeof flat.fontSize === 'number' ? { fontSize: scaled(flat.fontSize, scale) } : null),
    ...(typeof flat.lineHeight === 'number' ? { lineHeight: scaled(flat.lineHeight, scale) } : null),
    ...(family && !flat.fontFamily ? { fontFamily: family } : null),
  };
  return <RNText style={[style, extra]} {...rest} />;
}

export type { TextProps };
