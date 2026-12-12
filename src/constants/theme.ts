/**
 * TapTurf app colours (Dec 2026): Pine Green and Oatmeal first, Soft Lilac
 * for the main action and highlights. Red stays for danger, wickets and LIVE.
 * The website still uses its own teal; this palette is the app's.
 * [Inference] Pine #2A3B30 was matched by eye from the reference picture.
 */

import { Platform } from 'react-native';

export const Brand = {
  pine: '#2A3B30',
  oatmeal: '#DCD0B8',
  lilac: '#B5A2DC',
  primary: '#2A3B30',
  primaryDark: '#1D2A22',
  accent: '#B5A2DC',
  /** Text on pine fills. */
  onPrimary: '#F6F1E7',
  /** Text on lilac fills (white on lilac is too faint). */
  onAccent: '#1F2B23',
  danger: '#D64545',
} as const;

export const Colors = {
  light: {
    text: '#1F2B23',
    background: '#EFE8DA',
    backgroundElement: '#F8F4EC',
    backgroundSelected: '#DCD0B8',
    textSecondary: '#5C675E',
    border: '#D6CAB2',
    primary: Brand.pine,
    accent: Brand.lilac,
    onAccent: Brand.onAccent,
    danger: Brand.danger,
  },
  dark: {
    text: '#EFE8DA',
    background: '#111915',
    backgroundElement: '#1B2620',
    backgroundSelected: '#2A3B30',
    textSecondary: '#A8B2A7',
    border: '#2C3A31',
    primary: '#5A8A6A',
    accent: Brand.lilac,
    onAccent: Brand.onAccent,
    danger: '#FF6B6B',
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
