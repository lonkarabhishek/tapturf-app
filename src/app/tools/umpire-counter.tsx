import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { markStep } from '@/lib/started';
import { useLiveCard } from '@/lib/liveCard';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Stepper, SwitchRow } from '@/components/inputs';
import { ResumedNote, resumedText } from '@/components/resumed-note';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { readKey, writeKey } from '@/lib/store';
import {
  activityText,
  countOf,
  DEFAULT_PREFS,
  extrasWords,
  newState,
  parsePrefs,
  parseState,
  placeWords,
  PREFS_KEY,
  RULE_LIMITS,
  SHARE_LINK_TAPS,
  stateJson,
  TAP_MARKS,
  UMPIRE_COPY as C,
  UMPIRE_KEY,
  withRules,
  withTap,
  type TapKind,
  type UmpirePrefs,
  type UmpireState,
} from '@/shared/umpire/counter';

const KEEP_AWAKE_TAG = 'umpire-counter';

/** The time of a tap (called only from tap handlers). */
const now = () => Date.now();

const clock = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** How the phone buzzes, by what was tapped (the website's BUZZ patterns, as native haptics). */
function buzz(kind: TapKind | 'undo' | 'innings', overDone: boolean) {
  if (overDone) return haptic.success();
  if (kind === 'wicket' || kind === 'wicketOnly') return haptic.wicket();
  if (kind === 'innings') return haptic.heavy();
  if (kind === 'ball' || kind === 'undo') return haptic.tap();
  return haptic.bump();
}

export default function UmpireCounterScreen() {
  useEffect(() => markStep('tool'), []);
  const theme = useTheme();
  const [state, setState] = useState<UmpireState | null>(null);
  const [prefs, setPrefs] = useState<UmpirePrefs>(DEFAULT_PREFS);
  const [showRules, setShowRules] = useState(false);
  const [showMore, setShowMore] = useState(false);
  /** Set when the screen opened on a count kept from last time; gone after the first tap. */
  const [resumed, setResumed] = useState<string | null>(null);

  // Read back the last count and the phone switches, kept on this phone only (as the website keeps them in the browser).
  useEffect(() => {
    (async () => {
      const [raw, rawPrefs] = await Promise.all([readKey(UMPIRE_KEY), readKey(PREFS_KEY)]);
      const kept = parseState(raw);
      setState(kept);
      if (kept.taps.length) setResumed(resumedText(null, kept.taps[kept.taps.length - 1].at, C.newMatch));
      setPrefs(parsePrefs(rawPrefs));
    })();
  }, []);

  useEffect(() => {
    if (!prefs.awake) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [prefs.awake]);

  const count = useMemo(() => (state ? countOf(state) : null), [state]);
  // The lock-screen live card while counting (src/lib/liveCard.ts): the over and ball, wickets and extras.
  const umpireCard = useMemo(() => {
    if (!state || !count || !count.deliveries) return null;
    const pl = placeWords(count, state.rules);
    return { title: `${pl.over} · ${pl.ball}`, subtitle: `Innings ${count.innings} · ${count.overs} ov · ${count.wickets} wkt · ${extrasWords(count)}` };
  }, [state, count]);
  useLiveCard('umpire', umpireCard, !!umpireCard, '/tools/umpire-counter');

  if (!state || !count) return <Screen>{null}</Screen>;

  const save = (next: UmpireState) => {
    setState(next);
    setResumed(null);
    writeKey(UMPIRE_KEY, stateJson(next));
  };
  const savePrefs = (next: UmpirePrefs) => {
    setPrefs(next);
    writeKey(PREFS_KEY, JSON.stringify(next));
  };

  const tap = (k: TapKind | 'undo' | 'innings') => {
    const next = withTap(state, k, now());
    save(next);
    if (prefs.buzz) buzz(k, k !== 'undo' && countOf(next).overDone);
  };

  const newMatch = () =>
    Alert.alert(C.newMatch, C.newMatchAsk, [
      { text: C.keep, style: 'cancel' },
      { text: C.newMatchYes, style: 'destructive', onPress: () => save({ ...newState(), rules: state.rules }) },
    ]);

  const share = () => Share.share({ message: activityText(state, clock, SHARE_LINK_TAPS) }).catch(() => {});

  const place = placeWords(count, state.rules);
  const done = count.inningsDone;
  const setRule = <K extends keyof UmpireState['rules']>(key: K, v: UmpireState['rules'][K]) => save(withRules(state, { ...state.rules, [key]: v }, now()));

  const small = (k: TapKind, label: string, color?: string) => (
    <Pressable
      key={k}
      onPress={() => tap(k)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.smallTap, { backgroundColor: color ?? theme.backgroundSelected }, pressed && styles.pressed]}>
      <Text style={[styles.smallTapText, { color: color ? '#fff' : theme.text }]}>{label}</Text>
    </Pressable>
  );

  const recent = count.activity.slice(-30).reverse();

  return (
    <Screen>
      {resumed ? <ResumedNote text={resumed} /> : null}
      <Card style={styles.board}>
        <ThemedText type="small" themeColor="textSecondary">
          Innings {count.innings}
        </ThemedText>
        <ThemedText style={styles.big} accessibilityLiveRegion="polite">
          {count.overs}
          <ThemedText style={styles.bigSmall}> ov · {count.wickets} wkt</ThemedText>
        </ThemedText>
        <ThemedText type="smallBold">
          {place.over} · {place.ball}
        </ThemedText>
        <View style={styles.marks}>
          {count.thisOver.length ? (
            count.thisOver.map((k, i) => (
              <View key={i} style={[styles.mark, { backgroundColor: k === 'wicket' || k === 'wicketOnly' ? theme.danger : theme.backgroundSelected }]}>
                <Text style={[styles.markText, { color: k === 'wicket' || k === 'wicketOnly' ? '#fff' : theme.text }]}>{TAP_MARKS[k]}</Text>
              </View>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              No balls yet this over
            </ThemedText>
          )}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {extrasWords(count)}
        </ThemedText>
        {count.freeHit ? <ThemedText style={[styles.flag, { color: theme.danger }]}>{C.freeHit}</ThemedText> : null}
        {done ? <ThemedText style={[styles.flag, { color: theme.danger }]}>{C.inningsDone[done]}</ThemedText> : null}
      </Card>

      {done ? (
        <View style={styles.row}>
          <Button label={C.newInnings} onPress={() => tap('innings')} />
        </View>
      ) : (
        <Pressable onPress={() => tap('ball')} accessibilityRole="button" accessibilityLabel={C.ball} style={({ pressed }) => [styles.ballTap, pressed && styles.pressed]}>
          <Text style={styles.ballTapText}>{C.ball}</Text>
        </Pressable>
      )}

      <View style={styles.row}>
        {small('wide', 'Wide')}
        {small('noBall', 'No ball')}
        {small('wicket', 'Wicket', theme.danger)}
      </View>

      <Pressable onPress={() => setShowMore((v) => !v)} accessibilityRole="button" hitSlop={12}>
        <ThemedText type="smallBold" style={{ color: theme.link }}>
          {showMore ? 'Hide' : C.more}
        </ThemedText>
      </Pressable>
      {showMore ? (
        <>
          <View style={styles.row}>
            {small('bye', 'Bye')}
            {small('legBye', 'Leg bye')}
            {small('dead', 'Dead ball')}
          </View>
          <View style={styles.row}>{small('wicketOnly', 'Wicket, no ball counted', theme.danger)}</View>
          <ThemedText type="small" themeColor="textSecondary">
            {C.wicketOnlyHint}
          </ThemedText>
        </>
      ) : null}

      <View style={styles.row}>
        <Button label={count.canUndo ? `${C.undo}: ${count.canUndo}` : C.nothingToUndo} variant="secondary" onPress={() => tap('undo')} disabled={!count.canUndo} />
      </View>
      <View style={styles.row}>{!done ? <Button label={C.nextInnings} variant="secondary" onPress={() => tap('innings')} /> : null}</View>

      <Card>
        <Pressable onPress={() => setShowRules((v) => !v)} accessibilityRole="button" style={styles.rowBetween}>
          <ThemedText type="smallBold">{C.rules}</ThemedText>
          <ThemedText type="small" style={{ color: theme.link }}>
            {showRules ? 'Hide' : 'Change'}
          </ThemedText>
        </Pressable>
        {showRules ? (
          <View style={styles.rules}>
            <ThemedText type="small" themeColor="textSecondary">
              {C.rulesNote}
            </ThemedText>
            <Stepper label={C.ballsPerOver} value={state.rules.ballsPerOver} min={RULE_LIMITS.ballsPerOver[0]} max={RULE_LIMITS.ballsPerOver[1]} onChange={(v) => setRule('ballsPerOver', v ?? 6)} />
            <Stepper label={C.overs} value={state.rules.overs} min={RULE_LIMITS.overs[0]} max={RULE_LIMITS.overs[1]} onChange={(v) => setRule('overs', v)} allowNone noneLabel={C.noLimit} />
            <Stepper label={C.wickets} value={state.rules.wickets} min={RULE_LIMITS.wickets[0]} max={RULE_LIMITS.wickets[1]} onChange={(v) => setRule('wickets', v)} allowNone noneLabel={C.noLimit} />
            <SwitchRow label={C.wideRebowled} value={state.rules.wideRebowled} onChange={(v) => setRule('wideRebowled', v)} />
            <SwitchRow label={C.noBallRebowled} value={state.rules.noBallRebowled} onChange={(v) => setRule('noBallRebowled', v)} />
            <SwitchRow label={C.freeHitRule} value={state.rules.freeHit} onChange={(v) => setRule('freeHit', v)} />
            <SwitchRow label={C.haptics} value={prefs.buzz} onChange={(v) => savePrefs({ ...prefs, buzz: v })} />
            <SwitchRow label={C.awake} value={prefs.awake} onChange={(v) => savePrefs({ ...prefs, awake: v })} />
          </View>
        ) : null}
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <ThemedText type="smallBold">{C.activity}</ThemedText>
          {count.activity.length ? (
            <Pressable onPress={share} accessibilityRole="button" hitSlop={12}>
              <ThemedText type="small" style={{ color: theme.link }}>
                {C.share}
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {C.activityNote}
        </ThemedText>
        {recent.length ? (
          recent.map((l) => (
            <ThemedText key={l.n} type="small" style={l.undone && l.k !== 'undo' ? styles.struck : undefined}>
              {clock(l.at)} {l.label}
              {l.undone && l.k !== 'undo' ? ` (${C.takenBack})` : ''}
              {l.where ? `  ·  ${l.where}` : ''}
            </ThemedText>
          ))
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {C.noActivity}
          </ThemedText>
        )}
        {count.activity.length > recent.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            Showing the last {recent.length} of {count.activity.length}. Share sends the last {SHARE_LINK_TAPS}.
          </ThemedText>
        ) : null}
      </Card>
      {/* At the very bottom, away from the counting buttons. */}
      <View style={styles.row}>
        <Button label={C.newMatch} variant="secondary" onPress={newMatch} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {C.saved}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  board: { alignItems: 'center', gap: Spacing.two },
  big: { fontSize: 56, lineHeight: 64, fontWeight: 800 },
  bigSmall: { fontSize: 22, fontWeight: 600 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', minHeight: 32 },
  mark: { minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  markText: { fontSize: 13, fontWeight: 700 },
  flag: { fontWeight: 700 },
  ballTap: { backgroundColor: Brand.primary, borderRadius: Radius.card * 1.5, height: 140, alignItems: 'center', justifyContent: 'center' },
  ballTapText: { color: '#fff', fontSize: 40, fontWeight: 800 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  row: { flexDirection: 'row', gap: Spacing.two },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  smallTap: { flex: 1, borderRadius: Radius.card, minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  smallTapText: { fontSize: 17, fontWeight: 700, textAlign: 'center' },
  rules: { gap: Spacing.one, marginTop: Spacing.two },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
});
