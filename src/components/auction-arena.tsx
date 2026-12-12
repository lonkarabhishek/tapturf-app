import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { imageUrl } from '@/lib/auctionApi';
import { money } from '@/shared/auction/rules';
import type { Team, Unit } from '@/shared/auction/types';

/**
 * The auction "arena" look, as the website draws its auction pages
 * (app/globals.css .auction-arena, components/auction/ui.tsx): a deep
 * navy room with a gold glow, glassy panels, gold amounts, a clock ring,
 * round team marks. Always dark, whatever the phone's theme.
 */

export const AU = {
  bg: '#05070f',
  ink: '#f8fafc',
  dim: '#94a3b8',
  soft: '#cbd5e1',
  line: 'rgba(255,255,255,0.10)',
  gold: '#f5c451',
  goldLight: '#ffe08a',
  goldDeep: '#c98a1b',
  live: '#22c55e',
  urgent: '#f43f5e',
  warn: '#fb923c',
} as const;

/** The room's background: navy with a gold glow from the top and faint colour in the corners. */
export function ArenaBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: AU.bg }]} />
      <LinearGradient colors={['rgba(245,196,81,0.20)', 'rgba(245,196,81,0.05)', 'transparent']} locations={[0, 0.35, 1]} style={styles.glowTop} />
      <LinearGradient colors={['transparent', 'rgba(56,189,248,0.07)']} start={{ x: 0.6, y: 0 }} end={{ x: 0, y: 1 }} style={styles.glowLeft} />
      <LinearGradient colors={['transparent', 'rgba(244,63,94,0.06)']} start={{ x: 0.4, y: 0 }} end={{ x: 1, y: 1 }} style={styles.glowRight} />
    </View>
  );
}

/** A glassy panel (.auction-panel). */
export function Panel({ children, style, glow }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: string | null }) {
  return (
    <View style={[styles.panelWrap, glow ? { borderColor: `${glow}88` } : null, style]}>
      <LinearGradient colors={['rgba(255,255,255,0.075)', 'rgba(255,255,255,0.03)']} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** The small uppercase label (.auction-label). */
export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function Ink({ children, style, lines }: { children: ReactNode; style?: StyleProp<TextStyle>; lines?: number }) {
  return (
    <Text style={[styles.ink, style]} numberOfLines={lines}>
      {children}
    </Text>
  );
}

/** Black or white, whichever reads on a team's colour. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (!Number.isFinite(n)) return '#ffffff';
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#0b0f1a' : '#ffffff';
}

export function initials(name: string, short?: string | null): string {
  if (short) return short;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** A team's round mark: its logo, or its letters on its colour. */
export function TeamMark({ code, team, size = 36 }: { code: string; team: Pick<Team, 'id' | 'name' | 'short' | 'color' | 'logo'>; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (team.logo > 0 && !broken) {
    return (
      <Image
        source={{ uri: imageUrl(code, 't', team.id, team.logo) }}
        onError={() => setBroken(true)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.1)' }}
        contentFit="cover"
      />
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: team.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: inkOn(team.color), fontWeight: '800', fontSize: Math.max(10, Math.round(size * 0.34)), letterSpacing: -0.3 }}>{initials(team.name, team.short)}</Text>
    </View>
  );
}

/** A big amount in gold: "₹" and "pts" smaller beside the number. */
export function BigAmount({ value, unit, size = 52, gold = true }: { value: number | null | undefined; unit: Unit; size?: number; gold?: boolean }) {
  const text = money(value, unit);
  const m = /^(₹)?(.*?)( pts)?$/.exec(text) ?? [text, '', text, ''];
  const main = m[2] ?? text;
  const shrink = main.length > 9 ? 0.62 : main.length > 6 ? 0.8 : 1;
  const color = gold ? AU.goldLight : 'rgba(255,255,255,0.88)';
  const glow = gold ? { textShadowColor: 'rgba(245,196,81,0.55)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } } : null;
  return (
    <Text
      style={[{ color, fontWeight: '900', fontSize: size * shrink, lineHeight: size * shrink * 1.08, fontVariant: ['tabular-nums'], letterSpacing: -1 }, glow]}
      accessibilityLabel={text}
      numberOfLines={1}
      adjustsFontSizeToFit>
      {m[1] ? <Text style={{ fontSize: size * shrink * 0.55 }}>₹</Text> : null}
      {main}
      {m[3] ? <Text style={{ fontSize: size * 0.32, fontWeight: '800' }}> pts</Text> : null}
    </Text>
  );
}

export function Amount({ value, unit, style }: { value: number | null | undefined; unit: Unit; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontVariant: ['tabular-nums'] }, style]}>{money(value, unit)}</Text>;
}

/** The countdown as a ring (website ClockRing): gold, orange under 10 s, red and pulsing in the last 5. */
export function ClockRing({ left, total, paused, size = 78 }: { left: number | null; total: number; paused: boolean; size?: number }) {
  const secs = left == null ? 0 : Math.max(0, Math.ceil(left / 1000));
  const urgent = !paused && secs <= 5 && secs > 0;
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!urgent) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [urgent, pulse]);
  if (left == null) return null;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const color = paused ? AU.dim : urgent ? AU.urgent : secs <= 10 ? AU.warn : AU.gold;
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ scale: urgent ? pulse : 1 }] }} accessibilityRole="timer" accessibilityLabel={paused ? `Paused with ${secs} seconds left` : `${secs} seconds left`}>
      <Svg viewBox="0 0 100 100" width={size} height={size}>
        <Circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={7} />
        <Circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 50 50)" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringText]}>
        <Text style={{ color, fontSize: size * 0.36, lineHeight: size * 0.4, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{String(secs)}</Text>
        <Text style={{ color: AU.dim, fontSize: Math.max(11, size * 0.1), fontWeight: '700', letterSpacing: 1.2 }}>{paused ? 'PAUSED' : secs <= 0 ? 'TIME UP' : 'SEC'}</Text>
      </View>
    </Animated.View>
  );
}

/** A dot and a word: Live, Paused, Finished. */
export function LivePill({ word, color }: { word: string; color: string }) {
  const [blink] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(blink, { toValue: 0.25, duration: 700, useNativeDriver: true }), Animated.timing(blink, { toValue: 1, duration: 700, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [blink]);
  return (
    <View style={[styles.pill, { borderColor: `${color}66`, backgroundColor: `${color}1f` }]}>
      <Animated.View style={[styles.pillDot, { backgroundColor: color, opacity: word === 'Live' ? blink : 1 }]} />
      <Text style={[styles.pillText, { color }]}>{word.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  glowTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 420 },
  glowLeft: { position: 'absolute', left: 0, bottom: 0, width: '60%', height: 360 },
  glowRight: { position: 'absolute', right: 0, bottom: 0, width: '60%', height: 360 },
  panelWrap: { borderRadius: 20, borderWidth: 1, borderColor: AU.line, overflow: 'hidden', backgroundColor: 'rgba(8,11,22,0.6)' },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.8, textTransform: 'uppercase', color: AU.dim },
  ink: { color: AU.ink },
  ringText: { alignItems: 'center', justifyContent: 'center', paddingTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
});

/** Tabs for the room: glassy, the chosen one gold. */
export function ArenaTabs<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={tabStyles.wrap} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={tabStyles.tab}>
            {on ? <LinearGradient colors={[AU.goldLight, '#e8a91f']} style={[StyleSheet.absoluteFill, tabStyles.onBg]} /> : null}
            <Text style={[tabStyles.text, { color: on ? '#1a1203' : AU.soft, fontWeight: on ? '800' : '600' }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const tabStyles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, borderColor: AU.line, backgroundColor: 'rgba(255,255,255,0.05)', padding: 4, gap: 4 },
  tab: { flex: 1, borderRadius: 999, paddingVertical: 9, alignItems: 'center', overflow: 'hidden' },
  onBg: { borderRadius: 999 },
  text: { fontSize: 14 },
});
