import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { haptic } from '@/lib/haptics';

/**
 * The auctioneer's gavel, drawn: a wooden head on a handle that swings down
 * onto a sound block. "sold" is one heavy fall; "next" is two quick knocks
 * for the next player coming up. Decorative: the SOLD stamp and the player's
 * name carry the meaning for screen readers.
 */

const W = 120;
const H = 100;
/** Where the handle is held, in the drawing's units: the gavel turns about this point. */
const PIVOT = { x: 112, y: 70 };

export type Knock = 'sold' | 'next';

export function Hammer({ knock, play = true, size = 120, onHit }: { knock: Knock; play?: boolean; size?: number; onHit?: () => void }) {
  const w = size;
  const h = (size * H) / W;
  const [angle] = useState(() => new Animated.Value(play ? 38 : 0));
  const [flash] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!play) return;
    const hit = () => {
      if (knock === 'sold') haptic.heavy();
      else haptic.bump();
      onHit?.();
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 380, useNativeDriver: true }).start();
    };
    const fall = (ms: number) => Animated.timing(angle, { toValue: 0, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: true });
    const lift = (to: number, ms: number) => Animated.timing(angle, { toValue: to, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true });
    let stopped = false;
    const run = (steps: Animated.CompositeAnimation[], i = 0) => {
      if (stopped || i >= steps.length) return;
      steps[i].start(({ finished }) => {
        if (!finished) return;
        // The main fall (and, for "next", the second knock) lands on the block; the sold bounce is too small to feel.
        if (i === 1 || (knock === 'next' && i === 3)) hit();
        run(steps, i + 1);
      });
    };
    const steps = knock === 'sold' ? [Animated.delay(180), fall(150), lift(5, 90), fall(80)] : [Animated.delay(60), fall(110), lift(24, 110), fall(95), lift(0, 1)];
    run(steps);
    return () => {
      stopped = true;
      angle.stopAnimation();
    };
  }, [play, knock, angle, flash, onHit]);

  // Turn about the handle's grip: move the grip to the centre, turn, move back.
  const dx = ((PIVOT.x - W / 2) / W) * w;
  const dy = ((PIVOT.y - H / 2) / H) * h;
  const rotate = angle.interpolate({ inputRange: [-10, 60], outputRange: ['-10deg', '60deg'] });
  const flashScale = flash.interpolate({ inputRange: [0, 1], outputRange: [1.6, 0.7] });

  return (
    <View style={{ width: w, height: h }} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.flash, { left: w * 0.15, top: h * 0.7, width: w * 0.4, height: h * 0.3, opacity: flash, transform: [{ scale: flashScale }] }]} />
      <Svg width={w} height={h} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="block" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#9A6A3F" />
            <Stop offset="1" stopColor="#5E3D22" />
          </LinearGradient>
        </Defs>
        <Rect x={14} y={82} width={54} height={13} rx={4} fill="url(#block)" />
        <Rect x={14} y={82} width={54} height={3} rx={1.5} fill="#B98656" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: dx }, { translateY: dy }, { rotate }, { translateX: -dx }, { translateY: -dy }] }]}>
        <Svg width={w} height={h} viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <LinearGradient id="wood" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#7A4E2B" />
              <Stop offset="0.5" stopColor="#B07A48" />
              <Stop offset="1" stopColor="#6B4324" />
            </LinearGradient>
          </Defs>
          <Line x1={50} y1={64} x2={113} y2={70} stroke="#8A5A33" strokeWidth={7} strokeLinecap="round" />
          <Line x1={50} y1={63} x2={113} y2={69} stroke="#B98656" strokeWidth={2} strokeLinecap="round" />
          <Rect x={28} y={46} width={23} height={36} rx={6} fill="url(#wood)" />
          <Rect x={28} y={52} width={23} height={4} fill="#F5C451" />
          <Rect x={28} y={72} width={23} height={4} fill="#F5C451" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flash: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(245,196,81,0.55)' },
});
