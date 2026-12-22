import { Image } from 'expo-image';
import { markStep } from '@/lib/started';
import { useTossSound } from '@/lib/tossSound';
import { SoundButton } from '@/components/auction';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Icon } from '@/components/icons';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { flip, type Face } from '@/lib/toss';
import { haptic } from '@/lib/haptics';
import { logToolUse } from '@/lib/toolUse';
import { currentAuth } from '@/lib/auth';
import { TossCount } from '@/components/toss-total';
import { readKey, writeKey } from '@/lib/store';

/**
 * Cricket toss, drawn as the website's (components/tools/CricketToss.tsx and TossCoin.tsx): the TapTurf
 * coin (the website's own heads and tails pictures), "Call it: heads or tails?", Heads and Tails, a dark
 * Flip coin button, Match Mode with the two teams and who calls, then "It's heads." with who won, Bat or
 * Bowl, the decision line, Share result, New toss, and "Score this match live" into the app's scorer.
 * The flight: the coin turns end over end (its picture squashed by the turn, heads and tails swapping at
 * the edge), rises and falls with its shadow, and settles on the result.
 */

const HEADS = require('@/assets/images/toss/heads.webp');
const TAILS = require('@/assets/images/toss/tails.webp');
const TEAMS_KEY = 'tapturf_toss_teams_v1';
const NAME_MAX = 24;
const FLIGHT_MS = 1700;
const TURNS = 7;
const COIN = 200;
const STEPS = 140;

type Teams = { a: string; b: string; caller: 'a' | 'b' };
type Pick = 'bat' | 'bowl';
const nameOf = (t: Teams, k: 'a' | 'b') => t[k].replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || (k === 'a' ? 'Team A' : 'Team B');

/** The turn as samples: how squashed the coin is and which face shows, at each step of the flight. */
function flight(from: Face, to: Face) {
  const turns = TURNS + (from === to ? 0 : 0.5);
  const input: number[] = [];
  const scale: number[] = [];
  const front: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const eased = 1 - Math.pow(1 - t, 3);
    const c = Math.cos(eased * turns * 2 * Math.PI);
    input.push(t);
    scale.push(Math.max(Math.abs(c), 0.05));
    // front: the face it started on. Odd half-turns show the other face.
    front.push(c >= 0 ? 1 : 0);
  }
  return { input, scale, front };
}

export default function CricketTossScreen() {
  useEffect(() => markStep('tool'), []);
  const sound = useTossSound();
  const theme = useTheme();
  // Tosses finished here that TapTurf counts (signed in only: lib/toolUse.ts): each adds one to the counter's line.
  const [counted, setCounted] = useState(0);
  const signedIn = useRef(false);
  useEffect(() => {
    void currentAuth().then((a) => {
      signedIn.current = !!a;
    });
  }, []);
  const [call, setCall] = useState<Face | null>(null);
  const [nudged, setNudged] = useState(false);
  const [rest, setRest] = useState<Face>('heads');
  const [from, setFrom] = useState<Face>('heads');
  const [result, setResult] = useState<Face | null>(null);
  const [flying, setFlying] = useState(false);
  const [pick, setPick] = useState<Pick | null>(null);
  const [matchOn, setMatchOn] = useState(false);
  const [teams, setTeams] = useState<Teams>({ a: '', b: '', caller: 'a' });
  const [samples, setSamples] = useState(() => flight('heads', 'heads'));
  const [prog] = useState(() => new Animated.Value(1));
  const [lift] = useState(() => new Animated.Value(0));
  // The landing's sound waits for the coin's first touch of the ground (the website's ting lands with it).
  const landing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (landing.current) clearTimeout(landing.current);
    },
    [],
  );

  // Match Mode's teams from last time, kept on this phone only (as the website keeps them in the browser).
  useEffect(() => {
    void readKey(TEAMS_KEY).then((raw) => {
      try {
        const v = raw ? (JSON.parse(raw) as Partial<Teams> & { on?: boolean }) : null;
        if (v && typeof v.a === 'string' && typeof v.b === 'string') {
          setTeams({ a: v.a.slice(0, NAME_MAX), b: v.b.slice(0, NAME_MAX), caller: v.caller === 'b' ? 'b' : 'a' });
          setMatchOn(v.on === true);
        }
      } catch {
        /* start empty */
      }
    });
  }, []);
  const saveTeams = (t: Teams, on: boolean) => {
    setTeams(t);
    setMatchOn(on);
    void writeKey(TEAMS_KEY, JSON.stringify({ ...t, on }));
  };

  const toss = () => {
    if (flying) return;
    if (!call) {
      setNudged(true);
      haptic.warning();
      return;
    }
    const face = flip();
    haptic.tap();
    sound.play('flick');
    // Easing.bounce first meets the ground at 1/2.75 of its fall.
    if (landing.current) clearTimeout(landing.current);
    landing.current = setTimeout(() => sound.play('land'), FLIGHT_MS * (0.45 + 0.55 / 2.75));
    setFrom(rest);
    setSamples(flight(rest, face));
    setResult(null);
    setPick(null);
    setFlying(true);
    prog.setValue(0);
    lift.setValue(0);
    Animated.parallel([
      Animated.timing(prog, { toValue: 1, duration: FLIGHT_MS, easing: Easing.linear, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(lift, { toValue: 1, duration: FLIGHT_MS * 0.45, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: FLIGHT_MS * 0.55, easing: Easing.bounce, useNativeDriver: true }),
      ]),
    ]).start(() => {
      haptic.heavy();
      setTimeout(() => haptic.success(), 120);
      setRest(face);
      setFrom(face);
      setSamples(flight(face, face));
      setResult(face);
      setFlying(false);
      logToolUse('toss', 'finished');
      if (signedIn.current) setCounted((n) => n + 1);
    });
  };

  const reset = () => {
    haptic.select();
    setResult(null);
    setPick(null);
    setCall(null);
    setNudged(false);
  };

  const scaleY = prog.interpolate({ inputRange: samples.input, outputRange: samples.scale });
  const frontOp = prog.interpolate({ inputRange: samples.input, outputRange: samples.front });
  const backOp = prog.interpolate({ inputRange: samples.input, outputRange: samples.front.map((x) => 1 - x) });
  const rise = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -180] });
  const shadowScale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });
  const shadowOp = lift.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0.05] });
  const fromSrc = from === 'heads' ? HEADS : TAILS;
  const otherSrc = from === 'heads' ? TAILS : HEADS;

  const landed = result !== null && !flying;
  const callerName = matchOn ? nameOf(teams, teams.caller) : null;
  const callerWon = landed && result === call;
  const winnerKey = matchOn && landed ? (callerWon ? teams.caller : teams.caller === 'a' ? 'b' : 'a') : null;
  const winnerName = winnerKey ? nameOf(teams, winnerKey) : null;
  const decision = winnerName ? `${winnerName} won the toss${pick ? ` and chose to ${pick}` : ''}.` : callerWon ? `You won the toss${pick ? ` and chose to ${pick}` : ''}.` : 'You lost the toss.';
  const status = flying
    ? 'In the air…'
    : nudged && !call
      ? 'Call it first: heads or tails?'
      : call
        ? `${callerName ?? 'You'} called ${call}. Flip it.`
        : callerName
          ? `${callerName} to call: heads or tails?`
          : 'Call it: heads or tails?';

  const share = () => {
    const line = matchOn ? `${nameOf(teams, 'a')} vs ${nameOf(teams, 'b')}: ${callerName} called ${call}. It's ${result}. ${decision}` : `Called ${call}. It's ${result}. ${decision}`;
    void Share.share({ message: `${line} Tossed on TapTurf: https://www.tapturf.in/tools/cricket-toss` }).catch(() => {});
  };

  const scoreIt = () => {
    haptic.select();
    router.push(matchOn ? { pathname: '/tools/cricket-scorer', params: { teamA: nameOf(teams, 'a'), teamB: nameOf(teams, 'b') } } : '/tools/cricket-scorer');
  };

  const choice = (on: boolean) => [styles.choice, { borderColor: on ? theme.link : theme.border, backgroundColor: on ? `${theme.link}14` : theme.background }];

  return (
    <Screen>
      <View style={styles.introRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.introText}>
          No coin in your pocket? Call heads or tails, flip, and see who bats.
        </ThemedText>
        <SoundButton on={sound.on} toggle={sound.toggle} label="Toss sounds" />
      </View>
      <TossCount mine={counted} />
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View accessibilityLiveRegion="polite" style={styles.status}>
          {landed ? (
            <>
              <Text style={[styles.itsFace, { color: theme.text }]}>{`It's ${result}.`}</Text>
              <Text style={[styles.who, { color: winnerName || callerWon ? theme.link : theme.textSecondary }]}>{winnerName ? `${winnerName} won the toss.` : callerWon ? 'You won the toss.' : 'You lost the toss.'}</Text>
            </>
          ) : (
            <Text style={[styles.statusText, { color: flying ? 'transparent' : nudged && !call ? theme.danger : theme.textSecondary }]}>{status}</Text>
          )}
        </View>

        <View style={styles.stage} accessible accessibilityLabel={landed ? `The coin shows ${result}` : 'The TapTurf coin'}>
          <Animated.View style={[styles.shadow, { opacity: shadowOp, transform: [{ scale: shadowScale }] }]} />
          <Animated.View style={[styles.coin, { transform: [{ translateY: rise }, { scaleY }] }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: frontOp }]}>
              <Image source={fromSrc} style={styles.coinImg} contentFit="contain" />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: backOp }]}>
              <Image source={otherSrc} style={styles.coinImg} contentFit="contain" />
            </Animated.View>
          </Animated.View>
        </View>

        {!landed ? (
          <>
            <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Your call">
              {(['heads', 'tails'] as const).map((s) => (
                <Pressable
                  key={s}
                  disabled={flying}
                  onPress={() => {
                    haptic.select();
                    setCall(s);
                    setNudged(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: call === s, disabled: flying }}
                  style={({ pressed }) => [...choice(call === s), pressed && styles.pressed]}>
                  <Text style={[styles.choiceText, { color: call === s ? theme.link : theme.text }]}>{s === 'heads' ? 'Heads' : 'Tails'}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={toss} disabled={flying} accessibilityRole="button" style={({ pressed }) => [styles.flip, { backgroundColor: theme.text, opacity: flying ? 0.45 : 1 }, pressed && styles.pressed]}>
              <Text style={[styles.flipText, { color: theme.background }]}>{flying ? 'In the air…' : 'Flip coin'}</Text>
            </Pressable>
            <Pressable onPress={() => saveTeams(teams, !matchOn)} disabled={flying} accessibilityRole="button" accessibilityState={{ expanded: matchOn }} style={styles.matchToggle}>
              <ThemedText type="smallBold" style={{ color: theme.link, textDecorationLine: 'underline' }}>
                {matchOn ? 'Match Mode: on. Turn off' : 'Match Mode: add team names'}
              </ThemedText>
            </Pressable>
            {matchOn ? (
              <View style={styles.match}>
                <ThemedText type="small" themeColor="textSecondary">
                  Add the two teams and the result reads as theirs.
                </ThemedText>
                {(['a', 'b'] as const).map((k) => (
                  <TextInput
                    key={k}
                    value={teams[k]}
                    onChangeText={(v) => saveTeams({ ...teams, [k]: v.slice(0, NAME_MAX) }, true)}
                    placeholder={k === 'a' ? 'Team A' : 'Team B'}
                    placeholderTextColor={theme.textSecondary}
                    accessibilityLabel={k === 'a' ? 'Team A' : 'Team B'}
                    autoCapitalize="words"
                    maxLength={NAME_MAX}
                    style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                  />
                ))}
                <ThemedText type="smallBold">Who calls?</ThemedText>
                <View style={styles.row}>
                  {(['a', 'b'] as const).map((k) => (
                    <Pressable
                      key={k}
                      onPress={() => saveTeams({ ...teams, caller: k }, true)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: teams.caller === k }}
                      style={[...choice(teams.caller === k), styles.small]}>
                      <Text numberOfLines={1} style={[styles.smallText, { color: teams.caller === k ? theme.link : theme.text }]}>
                        {nameOf(teams, k)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <>
            {(winnerName || callerWon) && !pick ? (
              <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={winnerName ? `${winnerName} chose to` : 'Bat or bowl'}>
                {(['bat', 'bowl'] as const).map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => {
                      haptic.select();
                      setPick(p);
                    }}
                    accessibilityRole="radio"
                    style={({ pressed }) => [...choice(false), pressed && styles.pressed]}>
                    <Text style={[styles.choiceText, { color: theme.text }]}>{p === 'bat' ? 'Bat' : 'Bowl'}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {(winnerName || callerWon) && pick ? <Text style={[styles.decision, { color: theme.link }]}>{decision}</Text> : null}
            {!winnerName && !callerWon ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                The other side decides whether to bat or bowl.
              </ThemedText>
            ) : null}
            <View style={styles.row}>
              <Pressable onPress={share} accessibilityRole="button" style={({ pressed }) => [styles.ghost, { borderColor: theme.border }, pressed && styles.pressed]}>
                <Icon name="share" size={16} color={theme.text} />
                <ThemedText type="smallBold">Share result</ThemedText>
              </Pressable>
              <Pressable onPress={reset} accessibilityRole="button" style={({ pressed }) => [styles.ghost, { borderColor: theme.border }, pressed && styles.pressed]}>
                <Icon name="undo" size={16} color={theme.text} />
                <ThemedText type="smallBold">New toss</ThemedText>
              </Pressable>
            </View>
            <Pressable onPress={scoreIt} accessibilityRole="button" style={({ pressed }) => [styles.next, { borderColor: `${theme.link}66`, backgroundColor: `${theme.link}12` }, pressed && styles.pressed]}>
              <View style={[styles.nextIcon, { backgroundColor: theme.background, borderColor: `${theme.link}44` }]}>
                <Icon name="bat" size={20} color={theme.link} />
              </View>
              <View style={styles.flex}>
                <ThemedText type="smallBold">{matchOn ? `Start scoring ${nameOf(teams, 'a')} vs ${nameOf(teams, 'b')}` : 'Score this match live'}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Ball by ball, with a link anyone can follow.
                </ThemedText>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 22 }}>›</Text>
            </Pressable>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  introRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  introText: { flex: 1 },
  card: { borderWidth: 1, borderRadius: 24, paddingHorizontal: Spacing.three, paddingBottom: Spacing.three, gap: Spacing.three, overflow: 'visible' },
  status: { minHeight: 76, alignItems: 'center', justifyContent: 'flex-end', paddingTop: Spacing.three },
  statusText: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  itsFace: { fontSize: 27, lineHeight: 31, fontWeight: '800', textAlign: 'center', textTransform: 'none' },
  who: { fontSize: 19, lineHeight: 25, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  stage: { height: COIN + 24, alignItems: 'center', justifyContent: 'flex-end' },
  coin: { width: COIN, height: COIN, marginBottom: 14 },
  coinImg: { width: COIN, height: COIN },
  shadow: { position: 'absolute', bottom: 4, width: COIN * 0.62, height: 12, borderRadius: 100, backgroundColor: '#000' },
  row: { flexDirection: 'row', gap: Spacing.three },
  choice: { flex: 1, minHeight: 56, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontSize: 16, fontWeight: '700' },
  flip: { minHeight: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  flipText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
  matchToggle: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  match: { gap: Spacing.two },
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: Spacing.three, fontSize: 16 },
  small: { minHeight: 48 },
  smallText: { fontSize: 15, fontWeight: '700', paddingHorizontal: Spacing.two },
  decision: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  center: { textAlign: 'center' },
  ghost: { flex: 1, minHeight: 48, borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  next: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 64, borderRadius: 16, borderWidth: 1, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  nextIcon: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
