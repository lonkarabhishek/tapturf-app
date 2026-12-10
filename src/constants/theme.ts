/**
 * TapTurf design tokens, from the website's design system (tapturf-next
 * CLAUDE.md): clean whitespace, rounded cards, pill buttons.
 * Primary #00A699, accent #FF385C. Light mode only for now.
 */
export const Colors = {
  primary: '#00A699',
  primaryDark: '#008C81',
  primarySoft: '#E6F6F5',
  accent: '#FF385C',
  text: '#222222',
  textSecondary: '#717171',
  background: '#FFFFFF',
  surface: '#F7F7F7',
  border: '#EBEBEB',
  success: '#008A05',
  danger: '#C13515',
  warning: '#B4690E',
} as const;

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const Radius = { card: 16, pill: 999, input: 12 } as const;

export const Type = {
  title: { fontSize: 28, fontWeight: '700' as const, color: Colors.text },
  heading: { fontSize: 18, fontWeight: '700' as const, color: Colors.text },
  body: { fontSize: 15, color: Colors.text, lineHeight: 21 },
  caption: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
};
