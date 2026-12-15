import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Polygon, RadialGradient, Stop } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { TennisBall } from '@/components/tennis-ball';

/**
 * Two bits of fun on the Night match sign-in screen (his ask, 15 Dec 2026): a finger held in the floodlights casts a
 * shadow away from each lamp and catches a little light itself, and the ball on the centre spot can be tapped up and
 * kept in the air (keepy-uppy), with a count while it stays up. Only the picture reacts: the sign-in buttons below
 * work as before. Everything here is drawn in the picture's own box (width x picH).
 */

const BALL = 40;
const R = BALL / 2;
const GRAVITY = 2300; // px/s/s
const KICK = 1150; // px/s up on a tap
const BOUNCE = 0.42; // speed kept off the ground
const WALL = 0.6; // speed kept off a side
const ROLL = 240; // px/s/s the grass takes off a rolling ball
const FINGER = 10; // half the width of the shadow a finger casts

type P = { x: number; y: number };

const tap = (strong: boolean) => {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/** The shadow a finger at f casts away from the lamp at l, softening and fading with distance, and its lit rim. k: how much of
 * each lamp's beam is on the finger right now (0 to 1): only a beam that crosses the finger casts its shadow. */
function FingerShadows({ f, lamps, k, width, height }: { f: P; lamps: P[]; k: number[]; width: number; height: number }) {
  const len = height * 0.9;
  return (
    <Svg width={width} height={height}>
      <Defs>
        {lamps.map((l, i) => {
          const dx = f.x - l.x;
          const dy = f.y - l.y;
          const d = Math.hypot(dx, dy) || 1;
          return (
            <SvgGradient key={i} id={`sh${i}`} x1={String(f.x)} y1={String(f.y)} x2={String(f.x + (dx / d) * len)} y2={String(f.y + (dy / d) * len)} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#030604" stopOpacity={0.62 * (k[i] ?? 0)} />
              <Stop offset="0.45" stopColor="#030604" stopOpacity={0.22 * (k[i] ?? 0)} />
              <Stop offset="1" stopColor="#030604" stopOpacity="0" />
            </SvgGradient>
          );
        })}
        <RadialGradient id="lit" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF3D6" stopOpacity="0.55" />
          <Stop offset="0.6" stopColor="#FFE2A8" stopOpacity="0.12" />
          <Stop offset="1" stopColor="#FFE2A8" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {lamps.map((l, i) => {
        if ((k[i] ?? 0) < 0.02) return null;
        const dx = f.x - l.x;
        const dy = f.y - l.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        // The shadow widens the further it falls (the lamp is close, so it spreads like a real one).
        const far = FINGER * (1 + len / d);
        const nx = -uy;
        const ny = ux;
        const pts = [
          [f.x + nx * FINGER, f.y + ny * FINGER],
          [f.x + ux * len + nx * far, f.y + uy * len + ny * far],
          [f.x + ux * len - nx * far, f.y + uy * len - ny * far],
          [f.x - nx * FINGER, f.y - ny * FINGER],
        ]
          .map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`)
          .join(' ');
        return <Polygon key={i} points={pts} fill={`url(#sh${i})`} />;
      })}
      <Circle cx={f.x} cy={f.y} r={34} fill="url(#lit)" opacity={Math.max(0, ...k)} />
    </Svg>
  );
}

/**
 * The picture's play: returns the touch handlers for the screen's root view and the layers to draw. rest: where the
 * ball sits (its centre). lamps: the two floodlights. roll: the ball's roll-in (it plays once that is done).
 */
export function useNightPlay({
  width,
  picH,
  lamps,
  rest,
  still,
  sweep,
  swing,
}: {
  width: number;
  picH: number;
  lamps: P[];
  rest: P;
  still: boolean;
  /** The beams' sweep (0 to 1) and each lamp's beam angle at 0 and at 1, in degrees (0 points straight down, plus turns clockwise). */
  sweep: Animated.Value;
  swing: [number, number][];
}) {
  // Where the root view sits on screen, so a touch's page position maps into the picture.
  const origin = useRef<P>({ x: 0, y: 0 });
  const root = useRef<ComponentRef<typeof View>>(null);
  const onLayout = () => root.current?.measureInWindow((x, y) => (origin.current = { x, y }));

  // The finger's shadow.
  const [finger, setFinger] = useState<{ f: P; k: number[] } | null>(null);
  // Where the beams point now: followed only while a finger is down.
  const beamAt = useRef(0.5);
  const watching = useRef<string | null>(null);
  /** How much of each lamp's beam is on p: full near the beam's middle, none past its edge. */
  const litBy = (p: P) =>
    lamps.map((l, i) => {
      const [a0, a1] = swing[i] ?? [0, 0];
      const a = ((a0 + (a1 - a0) * beamAt.current) * Math.PI) / 180;
      const off = (Math.abs(Math.atan2(-Math.sin(a), Math.cos(a)) - Math.atan2(p.x - l.x, p.y - l.y)) * 180) / Math.PI;
      return p.y <= l.y ? 0 : Math.max(0, Math.min(1, (14 - off) / 8));
    });
  const [shade] = useState(() => new Animated.Value(0));
  const frame = useRef<number | null>(null);
  const pending = useRef<P | null>(null);
  const show = (p: P) => {
    pending.current = p;
    if (frame.current != null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const f = pending.current;
      setFinger(f ? { f, k: litBy(f) } : null);
    });
  };
  const follow = (on: boolean) => {
    if (on && watching.current == null) {
      watching.current = sweep.addListener(({ value }) => {
        beamAt.current = value;
        if (pending.current) show(pending.current);
      });
    } else if (!on && watching.current != null) {
      sweep.removeListener(watching.current);
      watching.current = null;
    }
  };

  // The ball: position (its centre, as an offset from rest), velocity, spin, and the keepy-up count.
  const pos = useRef<P>({ x: 0, y: 0 });
  const vel = useRef<P>({ x: 0, y: 0 });
  const [xy] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [spin] = useState(() => new Animated.Value(0));
  const turn = useRef(0);
  const loop = useRef<number | null>(null);
  const last = useRef(0);
  const [count, setCount] = useState(0);
  const ups = useRef(0);
  const [countFade] = useState(() => new Animated.Value(0));

  const step = (now: number) => {
    const dt = Math.min(0.032, (now - last.current) / 1000 || 0.016);
    last.current = now;
    const p = pos.current;
    const v = vel.current;
    v.y += GRAVITY * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    // Sides of the picture and a ceiling just under the top.
    const minX = R + 4 - rest.x;
    const maxX = width - R - 4 - rest.x;
    if (p.x < minX) {
      p.x = minX;
      v.x = Math.abs(v.x) * WALL;
    }
    if (p.x > maxX) {
      p.x = maxX;
      v.x = -Math.abs(v.x) * WALL;
    }
    const minY = R + 8 - rest.y;
    if (p.y < minY) {
      p.y = minY;
      v.y = Math.abs(v.y) * 0.3;
    }
    // The ground: bounce lower each time, then settle; a landing ends the keepy-ups.
    let moving = true;
    if (p.y > 0) {
      p.y = 0;
      if (ups.current > 0) {
        ups.current = 0;
        Animated.timing(countFade, {
          toValue: 0,
          duration: 500,
          delay: 400,
          useNativeDriver: true,
        }).start();
      }
      if (v.y > 260) {
        if (v.y > 900) tap(false);
        v.y = -v.y * BOUNCE;
        v.x *= 0.92;
      } else {
        // On the ground it rolls on with what speed it has, slowed by the grass, until it comes to rest.
        v.y = 0;
        v.x -= Math.sign(v.x) * Math.min(Math.abs(v.x), ROLL * dt);
        if (Math.abs(v.x) < 3) moving = false;
      }
    }
    turn.current += (v.x * dt * 180) / (Math.PI * R);
    xy.setValue({ x: p.x, y: p.y });
    spin.setValue(turn.current);
    loop.current = moving ? requestAnimationFrame(step) : null;
  };

  const kick = (t: P) => {
    const bx = rest.x + pos.current.x;
    const by = rest.y + pos.current.y;
    const airborne = pos.current.y < -2;
    // A generous reach, a bit more once it is up, so keeping it up is possible with a thumb.
    if (Math.hypot(t.x - bx, t.y - by) > (airborne ? 62 : 46)) return false;
    vel.current = {
      x: Math.max(-380, Math.min(380, (bx - t.x) * 12 + (Math.random() - 0.5) * 60)),
      y: -KICK,
    };
    tap(true);
    ups.current += 1;
    setCount(ups.current);
    if (ups.current >= 2) countFade.setValue(1);
    if (loop.current == null) {
      last.current = performance.now();
      loop.current = requestAnimationFrame(step);
    }
    return true;
  };

  useEffect(
    () => () => {
      if (loop.current != null) cancelAnimationFrame(loop.current);
      if (frame.current != null) cancelAnimationFrame(frame.current);
      if (watching.current != null) sweep.removeListener(watching.current);
    },
    [sweep],
  );

  const at = (e: GestureResponderEvent): P | null => {
    const t = e.nativeEvent.touches?.[0] ?? e.nativeEvent;
    const p = { x: t.pageX - origin.current.x, y: t.pageY - origin.current.y };
    return p.y >= 0 && p.y <= picH ? p : null;
  };

  const handlers = {
    onTouchStart: (e: GestureResponderEvent) => {
      const p = at(e);
      if (!p) return;
      if (kick(p)) return;
      if (still) return;
      shade.stopAnimation();
      follow(true);
      Animated.timing(shade, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }).start();
      show(p);
    },
    onTouchMove: (e: GestureResponderEvent) => {
      if (still) return;
      const p = at(e);
      if (p) show(p);
    },
    onTouchEnd: () =>
      Animated.timing(shade, {
        toValue: 0,
        duration: 380,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => follow(false)),
    onTouchCancel: () =>
      Animated.timing(shade, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => follow(false)),
  };

  // The ball's height off the ground, 0 to 1, for its shadow.
  const lift = xy.y.interpolate({
    inputRange: [-picH, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  /** The finger's shadow layer: goes over the floodlights and under the ball. */
  const shadows = finger ? (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shade }]}>
      <FingerShadows f={finger.f} k={finger.k} lamps={lamps} width={width} height={picH} />
    </Animated.View>
  ) : null;

  /** The ball with its ground shadow, and the keepy-up count. */
  const ball = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ground,
          { left: rest.x - 18, top: rest.y + R - 5 },
          {
            opacity: lift.interpolate({
              inputRange: [0, 1],
              outputRange: [0.32, 0.05],
            }),
            transform: [
              { translateX: xy.x },
              {
                scaleX: lift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.35],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        testID="night-ball"
        style={{
          position: 'absolute',
          left: rest.x - R,
          top: rest.y - R,
          transform: [
            { translateX: xy.x },
            { translateY: xy.y },
            {
              rotate: spin.interpolate({
                inputRange: [-360, 360],
                outputRange: ['-360deg', '360deg'],
              }),
            },
          ],
        }}>
        <TennisBall size={BALL} bounce={false} spin={false} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.count, { top: picH * 0.24, opacity: countFade }]}>
        <Text style={styles.countNum}>{count >= 2 ? String(count) : ''}</Text>
        <Text style={styles.countLabel}>{count >= 2 ? 'keepy-ups' : ''}</Text>
      </Animated.View>
    </>
  );

  return { root, onLayout, handlers, shadows, ball };
}

const styles = StyleSheet.create({
  ground: {
    position: 'absolute',
    width: 36,
    height: 10,
    borderRadius: 18,
    backgroundColor: '#000',
  },
  count: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  countNum: {
    color: '#F6F1E7',
    fontSize: 52,
    lineHeight: 56,
    fontWeight: '900',
    letterSpacing: -1.5,
  },
  countLabel: {
    color: '#9DB8A4',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});
