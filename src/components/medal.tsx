import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MEDALS } from '@/shared/profile/medals';

/** A TapTurf medal as a coloured coin: the website's medal art's tone and glyph (lib/profile/medals.ts). */

export const MEDAL_BY_ID = new Map(MEDALS.map((m) => [m.id, m]));

export const TONE: Record<string, [string, string]> = {
  bronze: ['#E0A36B', '#9C5B25'],
  silver: ['#E9EDF1', '#9AA3AD'],
  gold: ['#FFE08A', '#D49A12'],
  teal: ['#5FE3D5', '#00877C'],
  coral: ['#FFB199', '#E5484D'],
  violet: ['#C7B2FF', '#6E4BD8'],
  sky: ['#9FD8FF', '#2F80D1'],
};

export const GLYPH: Record<string, string> = {
  flag: '🚩',
  ball: '⚽',
  boot: '👟',
  trophy: '🏆',
  crown: '👑',
  megaphone: '📣',
  people: '👥',
  pin: '📍',
  compass: '🧭',
  plane: '✈️',
  target: '🎯',
  pen: '✍️',
  binoculars: '🔭',
  star: '⭐',
  flame: '🔥',
  calendar: '📅',
  tally: '🧮',
  tv: '📺',
  sheet: '📋',
  newspaper: '📰',
  coins: '🪙',
  clover: '🍀',
  clipboard: '📝',
  podium: '🥇',
  radio: '📻',
  bag: '🎒',
  shirt: '👕',
};

export function MedalCoin({ id, size = 60 }: { id: string; size?: number }) {
  const m = MEDAL_BY_ID.get(id);
  if (!m) return null;
  const shape =
    m.art.shape === 'shield' ? { borderRadius: size * 0.3, borderBottomLeftRadius: size / 2, borderBottomRightRadius: size / 2 } : m.art.shape === 'hex' ? { borderRadius: size * 0.27 } : { borderRadius: size / 2 };
  return (
    <LinearGradient colors={TONE[m.art.tone] ?? TONE.teal} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.coin, { width: size, height: size }, shape]}>
      <ThemedText style={{ fontSize: size * 0.43, lineHeight: size * 0.55 }}>{GLYPH[m.art.glyph] ?? '🏅'}</ThemedText>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  coin: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
});
