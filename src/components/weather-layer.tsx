import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import type { Sky } from '@/lib/weather';

/**
 * Behind Home's greeting: a soft sun, the sun behind clouds, or light raindrops (lib/weather.ts). Decoration only:
 * no touches, hidden from screen readers, and still for Reduce Motion.
 */
export function WeatherLayer({ sky }: { sky: Sky }) {
  const [t] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(setStill)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!sky || still) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: sky === 'rain' ? 1400 : 6000, easing: sky === 'rain' ? Easing.linear : Easing.inOut(Easing.sin), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [sky, still, t]);
  if (!sky) return null;

  const glow = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.55, 0.85, 0.55] });
  const drift = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 6, 0] });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {sky !== 'rain' ? (
        <Animated.View style={[styles.sun, { opacity: still ? 0.7 : glow }]}>
          <View style={styles.sunCore} />
        </Animated.View>
      ) : null}
      {sky !== 'sun' ? (
        <Animated.View style={[styles.clouds, { transform: [{ translateX: still ? 0 : drift }] }]}>
          <View style={[styles.cloud, { width: 64, height: 26, right: 34, top: 18 }]} />
          <View style={[styles.cloud, { width: 44, height: 22, right: 70, top: 26 }]} />
          <View style={[styles.cloud, { width: 50, height: 24, right: 8, top: 28 }]} />
        </Animated.View>
      ) : null}
      {sky === 'rain'
        ? [0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Animated.View
              key={i}
              style={[
                styles.drop,
                {
                  right: 14 + i * 13,
                  opacity: still ? 0.35 : t.interpolate({ inputRange: [0, 0.8, 1], outputRange: [0.45, 0.25, 0] }),
                  transform: [{ translateY: still ? 50 : t.interpolate({ inputRange: [0, 1], outputRange: [44 + (i % 3) * 6, 78 + (i % 3) * 6] }) }],
                },
              ]}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sun: { position: 'absolute', right: 16, top: 2, width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,214,102,0.28)', alignItems: 'center', justifyContent: 'center' },
  sunCore: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,200,70,0.75)' },
  clouds: { position: 'absolute', right: 0, top: 0, width: 140, height: 60 },
  cloud: { position: 'absolute', borderRadius: 20, backgroundColor: 'rgba(200,205,210,0.55)' },
  drop: { position: 'absolute', top: 0, width: 2, height: 9, borderRadius: 1, backgroundColor: 'rgba(120,150,200,0.7)' },
});
