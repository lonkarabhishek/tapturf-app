import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { haptic } from '@/lib/haptics';

/**
 * TapTurf's on/off switch: a tennis ball that rolls across a track. Off, the
 * track is dark; on, it turns to grass. Every flip gives a light haptic (the
 * Me "Vibration and haptics" switch still turns those off). Use it wherever
 * the phone's own Switch would go.
 */

const W = 60;
const H = 34;
const PAD = 3;
const BALL = H - PAD * 2;
const TRAVEL = W - BALL - PAD * 2;
const native = Platform.OS !== 'web';

// Grass blades, fixed so the track looks the same every time: [x, y, lean, height].
const BLADES: [number, number, number, number][] = [];
for (let i = 0; i < 46; i++) {
  const x = 3 + ((i * 37) % 55);
  const y = 6 + ((i * 53) % 26);
  BLADES.push([x, y, ((i * 7) % 5) - 2, 3 + ((i * 11) % 3)]);
}
const GRASS = BLADES.map(([x, y, lean, h]) => `M${x} ${y} l${lean * 0.4} ${-h}`).join(' ');

function grassFor(w: number, h: number) {
  const n = Math.round((w * h) / 26);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = 3 + ((i * 37) % Math.max(4, Math.round(w - 6)));
    const y = 6 + ((i * 53) % Math.max(4, Math.round(h - 8)));
    out.push(`M${x} ${y} l${(((i * 7) % 5) - 2) * 0.4} ${-(3 + ((i * 11) % 3))}`);
  }
  return out.join(' ');
}

export function Ball({ size = BALL }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Defs>
        <RadialGradient id="felt" cx="38%" cy="32%" r="70%">
          <Stop offset="0" stopColor="#F2FA7A" />
          <Stop offset="0.6" stopColor="#D4E83A" />
          <Stop offset="1" stopColor="#A9BE1C" />
        </RadialGradient>
      </Defs>
      <Circle cx="14" cy="14" r="13.5" fill="url(#felt)" />
      {/* The two white seams of a tennis ball. */}
      <Path d="M5 3.8 C10.5 8.5 10.5 19.5 5 24.2" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity={0.92} />
      <Path d="M23 3.8 C17.5 8.5 17.5 19.5 23 24.2" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity={0.92} />
    </Svg>
  );
}

/** Bright pitch green (the switch), or muted brand pine (the Discover / My games toggle). */
const GRASS_TONES = {
  bright: { id: 'turf', top: '#6FBF3B', bottom: '#2F7D24', blade: '#A6E06A', bladeOpacity: 0.55 },
  pine: { id: 'turfPine', top: '#46634F', bottom: '#2A3B30', blade: '#8FAE97', bladeOpacity: 0.35 },
} as const;

export function Grass({ width = W, height = H, tone = 'bright' }: { width?: number; height?: number; tone?: keyof typeof GRASS_TONES }) {
  // Blades spread over the whole patch, the same every time.
  const blades = width === W && height === H ? GRASS : grassFor(width, height);
  const t = GRASS_TONES[tone];
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={t.id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.top} />
          <Stop offset="1" stopColor={t.bottom} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} rx={height / 2} fill={`url(#${t.id})`} />
      <Path d={blades} stroke={t.blade} strokeWidth="0.9" strokeLinecap="round" opacity={t.bladeOpacity} />
    </Svg>
  );
}

export function BallSwitch({ value, onChange, disabled, accessibilityLabel }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string }) {
  const [p] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    Animated.timing(p, { toValue: value ? 1 : 0, duration: 260, easing: Easing.out(Easing.back(1.4)), useNativeDriver: native }).start();
  }, [value, p]);

  const x = p.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });
  // The ball rolls: most of a turn across the track (its seam shows it spinning).
  const spin = p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '300deg'] });
  const grass = p.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      aria-checked={value}
      style={({ pressed }) => [styles.track, disabled && styles.off, pressed && styles.pressed]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: grass }]} pointerEvents="none">
        <Grass />
      </Animated.View>
      <View style={styles.rim} pointerEvents="none" />
      <Animated.View style={[styles.ball, { transform: [{ translateX: x }, { rotate: spin }] }]} pointerEvents="none">
        <Ball />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, backgroundColor: '#27302B', justifyContent: 'center', overflow: 'hidden' },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: H / 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  ball: {
    position: 'absolute',
    left: PAD,
    width: BALL,
    height: BALL,
    borderRadius: BALL / 2,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  off: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.96 }] },
});
