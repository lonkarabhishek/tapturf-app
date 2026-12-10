/**
 * TapTurf colours, from the website's design tokens (primary #00A699,
 * accent #FF385C), with light and dark variants for the app.
 */

import { Platform } from 'react-native';

export const Brand = {
  primary: '#00A699',
  primaryDark: '#008489',
  accent: '#FF385C',
  onPrimary: '#ffffff',
} as const;

export const Colors = {
  light: {
    text: '#222222',
    background: '#ffffff',
    backgroundElement: '#F4F5F7',
    backgroundSelected: '#E3F6F4',
    textSecondary: '#6A6A6A',
    border: '#E6E6E6',
    primary: Brand.primary,
    accent: Brand.accent,
  },
  dark: {
    text: '#ffffff',
    background: '#0E1111',
    backgroundElement: '#1C2121',
    backgroundSelected: '#123A37',
    textSecondary: '#B0B4BA',
    border: '#2A3030',
    primary: '#19C2B3',
    accent: Brand.accent,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;

export const Radius = { card: 16, pill: 999 } as const;

export const MaxContentWidth = 800;
