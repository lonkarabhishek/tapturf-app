import { Platform, StyleSheet, type TextProps } from 'react-native';
import { Text } from '@/components/app-text';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

/**
 * Accessibility pass (14 Dec 2026): text follows the phone's text size, but big display text (titles, scores) grows
 * less so a screen keeps its shape at the largest sizes: 2x for body text, 1.5x from 20 pt, 1.25x from 28 pt.
 * Titles and subtitles are headings for VoiceOver and TalkBack. A caller's own value wins.
 */
export function fontCap(size: number) {
  return size >= 28 ? 1.25 : size >= 20 ? 1.5 : 2;
}

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const size = StyleSheet.flatten([styles[type], style])?.fontSize ?? 16;

  return (
    <Text
      accessibilityRole={type === 'title' || type === 'subtitle' ? 'header' : undefined}
      maxFontSizeMultiplier={fontCap(typeof size === 'number' ? size : 16)}
      style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
