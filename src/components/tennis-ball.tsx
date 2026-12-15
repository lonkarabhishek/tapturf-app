import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * The loading mark: a tennis ball that bounces and spins, with its shadow
 * squashing under it. Drawn with views (a felt-yellow ball, two white seams),
 * so it looks the same on every phone. size: the ball's width.
 */
/** spin: its own endless turn (off where something else turns it, as the sign-in screen's ball, which turns as it rolls). */
export function TennisBall({ size = 28, bounce = true, spin: turning = true }: { size?: number; bounce?: boolean; spin?: boolean }) {
  const [spin] = useState(() => new Animated.Value(0));
  const [hop] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const turn = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    const jump = Animated.loop(
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    if (turning) turn.start();
    if (bounce) jump.start();
    return () => {
      turn.stop();
      jump.stop();
    };
  }, [spin, hop, bounce, turning]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const lift = hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.6] });
  const shadowScale = hop.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] });
  const shadowFade = hop.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.12] });
  const seam = size * 0.7;
  const line = Math.max(1.5, size * 0.07);

  return (
    <View
      style={{ alignItems: 'center', height: bounce ? size * 1.75 : size, justifyContent: 'flex-end' }}
      accessibilityRole={turning || bounce ? 'progressbar' : undefined}
      accessibilityLabel={turning || bounce ? 'Loading' : undefined}>
      <Animated.View style={{ transform: [{ translateY: bounce ? lift : 0 }, { rotate }] }}>
        <View style={[styles.ball, { width: size, height: size, borderRadius: size / 2 }]}>
          <View style={[styles.seam, { width: seam, height: seam, borderRadius: seam / 2, borderWidth: line, left: -seam * 0.55, top: (size - seam) / 2 }]} />
          <View style={[styles.seam, { width: seam, height: seam, borderRadius: seam / 2, borderWidth: line, right: -seam * 0.55, top: (size - seam) / 2 }]} />
          <View style={[styles.shine, { width: size * 0.3, height: size * 0.18, borderRadius: size, top: size * 0.16, left: size * 0.22 }]} />
        </View>
      </Animated.View>
      {bounce ? <Animated.View style={[styles.shadow, { width: size * 0.8, height: size * 0.16, borderRadius: size, opacity: shadowFade, transform: [{ scaleX: shadowScale }] }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ball: { backgroundColor: '#D7F03A', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  seam: { position: 'absolute', borderColor: '#FFFFFF' },
  shine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.45)', transform: [{ rotate: '-25deg' }] },
  shadow: { backgroundColor: '#808890', marginTop: 3 },
});
