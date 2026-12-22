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
  /** Darkened 14 Dec 2026 so red text reaches 4.5:1 on the cream backgrounds (was #D64545, 3.6:1). */
  danger: '#B33535',
} as const;

export const Colors = {
  light: {
    text: '#1F2B23',
    background: '#EFE8DA',
    backgroundElement: '#F8F4EC',
    backgroundSelected: '#DCD0B8',
    textSecondary: '#525C54',
    border: '#D6CAB2',
    primary: Brand.pine,
    /** Green text and icons (links, "In", selected words). Same as primary in light mode. */
    link: Brand.pine,
    /** Amber text for "waiting" (4.6:1 on cream). */
    warning: '#8A5A12',
    accent: Brand.lilac,
    onAccent: Brand.onAccent,
    danger: Brand.danger,
    /** Section headings (a touch stronger than text in dark mode). */
    heading: '#1F2B23',
    /** Quick action tiles: outline, and the faint lighter top edge that makes them read as raised. */
    tileBorder: '#D6CAB2',
    tileHighlight: '#D6CAB2',
  },
  // Dark (the site owner, 22 Dec 2026: "the bg should be black", "Pure black", "Only sections" green; the default stays
  // light): a pure black page, pine green sections and cards, a lighter pine for chips and selected states. Every text
  // colour was checked for 4.5:1 on the pine sections (text 9.8, secondary 6.6, link 6.8, warning 5.3, danger 4.9,
  // lilac 5.2) and on black.
  dark: {
    text: '#EFE8DA',
    background: '#000000',
    backgroundElement: Brand.pine,
    backgroundSelected: '#3B5244',
    textSecondary: '#BAC4B9',
    border: '#3B5244',
    heading: '#FBF8F1',
    tileBorder: '#4A6354',
    tileHighlight: 'rgba(255,255,255,0.22)',
    /** A fill (cream text on it 5.1:1); link is green text (6.8:1 on the pine sections, 4.9 on selected chips). */
    primary: '#41704F',
    link: '#9DD0AC',
    warning: '#E0A23B',
    accent: Brand.lilac,
    onAccent: Brand.onAccent,
    danger: '#FF8080',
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

/**
 * One type scale for the app (review, 12 Dec 2026). Spread into a style: { ...Type.section, color }.
 * pageTitle: a tab's big title. section: a heading over a group on a page. feature: the title on a coloured hero card.
 * cardTitle: a card's main line. body / secondary: text. caption: small facts under a card. label: small capitals over a card.
 * stat: a number in a stats row.
 */
export const Type = {
  pageTitle: { fontSize: 32, lineHeight: 40, fontWeight: 800 },
  section: { fontSize: 20, lineHeight: 26, fontWeight: 800 },
  feature: { fontSize: 22, lineHeight: 28, fontWeight: 800 },
  cardTitle: { fontSize: 16, lineHeight: 21, fontWeight: 800 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: 500 },
  secondary: { fontSize: 14, lineHeight: 20, fontWeight: 500 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: 600 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.8 },
  stat: { fontSize: 24, lineHeight: 30, fontWeight: 800 },
} as const;
