import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HoldButton } from '@/components/hold-button';
import { Icon, sportIconName, type IconName } from '@/components/icons';
import { TextField } from '@/components/inputs';
import { OwnerTagField } from '@/components/owner-tag-field';
import { useSession } from '@/lib/auth';
import type { PlayerHit } from '@/lib/gameEdit';
import { PLAYER_SPORTS } from '@/shared/board/common';
import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { readKey, writeKey } from '@/lib/store';
import { SPORT_ENGINES, SPORT_LIST, newBoard } from '@/shared/board/index';
import { markStep } from '@/lib/started';
import type { AnyRules, Board, BoardSport, RulePreset } from '@/shared/board/types';

/** The team names and rules used last for each sport, kept on this phone only. */
const LAST_KEY = 'tapturf_app_board_last_v1';
type Last = Partial<Record<BoardSport, { teamA: string; teamB: string; rules: AnyRules }>>;

const optionOn = (rules: AnyRules, option: RulePreset<AnyRules>['options'][number]) => Object.entries(option.rules).every(([k, v]) => (rules as Record<string, unknown>)[k] === v);
const iconOf = (s: BoardSport): IconName => (s === 'other' ? 'board' : sportIconName(s));
const STAGE = ['#33493B', '#2A3B30', '#16211A'] as const;

/** The rules picked, in words: "2 x 20 · Off · Draw". */
function rulesLine(rules: AnyRules, presets: RulePreset<AnyRules>[]) {
  return presets
    .map((p) => p.options.find((o) => optionOn(rules, o))?.label)
    .filter(Boolean)
    .join(' · ');
}

/**
 * Setting up a match: the sport as icon cards, a scoreboard preview that
 * follows what you type and pick, the two sides with a swap, and the rules.
 * The names and rules used last for a sport come back next time.
 */
export function BoardSetup({ onStart, first, wallNow }: { onStart: (b: Board) => void; first?: BoardSport; wallNow: () => number }) {
  const theme = useTheme();
  const [sport, setSport] = useState<BoardSport>(first ?? 'football');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [rules, setRules] = useState<AnyRules>(() => ({ ...SPORT_ENGINES[first ?? 'football'].defaults }));
  const [last, setLast] = useState<Last>({});
  // Singles in a racquet sport: each side can be a tagged TapTurf player (website board/Sheets.tsx, setup.tags).
  const [tagA, setTagA] = useState<PlayerHit | null>(null);
  const [tagB, setTagB] = useState<PlayerHit | null>(null);
  const signedIn = !!useSession();
  const singles = PLAYER_SPORTS.includes(sport) && (rules as { doubles?: unknown }).doubles === false;
  const engine = SPORT_ENGINES[sport];
  const presets = engine.presets as RulePreset<AnyRules>[];
  const label = SPORT_LIST.find((s) => s.sport === sport)?.label ?? 'Match';

  const fill = (s: BoardSport, from: Last) => {
    const l = from[s];
    const e = SPORT_ENGINES[s];
    let r: AnyRules = { ...e.defaults };
    if (l?.rules) {
      try {
        r = e.normalizeRules({ ...e.defaults, ...l.rules });
      } catch {
        r = { ...e.defaults };
      }
    }
    setRules(r);
    setTeamA(l?.teamA ?? '');
    setTeamB(l?.teamB ?? '');
  };

  // Last time's names and rules for the first sport, unless something was typed already.
  useEffect(() => {
    readKey(LAST_KEY).then((raw) => {
      let saved: Last = {};
      try {
        const v = raw ? JSON.parse(raw) : {};
        if (v && typeof v === 'object' && !Array.isArray(v)) saved = v as Last;
      } catch {
        saved = {};
      }
      setLast(saved);
      const l = saved[first ?? 'football'];
      if (!l) return;
      setTeamA((a) => a || (typeof l.teamA === 'string' ? l.teamA.slice(0, 40) : ''));
      setTeamB((b) => b || (typeof l.teamB === 'string' ? l.teamB.slice(0, 40) : ''));
      if (l.rules) {
        const e = SPORT_ENGINES[first ?? 'football'];
        try {
          setRules(e.normalizeRules({ ...e.defaults, ...l.rules }));
        } catch {
          /* keep the defaults */
        }
      }
    });
  }, [first]);

  const pick = (s: BoardSport) => {
    if (s === sport) return;
    haptic.select();
    setSport(s);
    fill(s, last);
  };

  const swap = () => {
    haptic.tap();
    setTeamA(teamB);
    setTeamB(teamA);
    setTagA(tagB);
    setTagB(tagA);
  };

  const start = () => {
    const a = teamA.trim();
    const b = teamB.trim();
    const next: Last = { ...last, [sport]: { teamA: a, teamB: b, rules } };
    void writeKey(LAST_KEY, JSON.stringify(next));
    haptic.success();
    markStep('tool');
    onStart(
      newBoard(
        sport,
        { teamA: a || undefined, teamB: b || undefined, rules, ...(singles && (tagA || tagB) ? { tags: { ...(tagA ? { a: { u: tagA.u } } : {}), ...(tagB ? { b: { u: tagB.u } } : {}) } } : {}) },
        { now: wallNow() },
      ),
    );
  };

  const nameA = teamA.trim() || 'Red';
  const nameB = teamB.trim() || 'Blue';

  return (
    <>
      <LinearGradient colors={STAGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.preview}>
        <View style={styles.previewTop}>
          <View style={styles.pill}>
            <Icon name={iconOf(sport)} size={15} color={Brand.onAccent} />
            <ThemedText style={styles.pillText}>{label}</ThemedText>
          </View>
          <ThemedText style={styles.previewRules} numberOfLines={1}>
            {rulesLine(rules, presets)}
          </ThemedText>
        </View>
        <View style={styles.previewRow}>
          <ThemedText style={styles.previewName} numberOfLines={2}>
            {nameA}
          </ThemedText>
          <ThemedText style={styles.previewScore}>0 : 0</ThemedText>
          <ThemedText style={[styles.previewName, styles.right]} numberOfLines={2}>
            {nameB}
          </ThemedText>
        </View>
      </LinearGradient>

      <ThemedText style={styles.h}>Sport</ThemedText>
      <View style={styles.grid}>
        {SPORT_LIST.map((s) => {
          const on = s.sport === sport;
          return (
            <Pressable
              key={s.sport}
              onPress={() => pick(s.sport)}
              accessibilityRole="radio"
              accessibilityLabel={s.label}
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.cell, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }, pressed && styles.pressed]}>
              <Icon name={iconOf(s.sport)} size={24} color={on ? Brand.onPrimary : theme.text} />
              <ThemedText type="smallBold" numberOfLines={1} style={[styles.cellText, { color: on ? Brand.onPrimary : theme.text }]}>
                {s.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <ThemedText style={styles.h}>Sides</ThemedText>
      <View style={styles.sides}>
        <View style={styles.flex}>
          <TextField label="Team or player 1" value={teamA} onChangeText={setTeamA} placeholder="Red" autoCapitalize="words" maxLength={40} />
          <TextField label="Team or player 2" value={teamB} onChangeText={setTeamB} placeholder="Blue" autoCapitalize="words" maxLength={40} />
        </View>
        <Pressable onPress={swap} accessibilityRole="button" accessibilityLabel="Swap sides" hitSlop={8} style={({ pressed }) => [styles.swap, { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
          <Icon name="swap" size={18} color={theme.text} />
          <ThemedText type="small" style={styles.swapText}>
            Swap
          </ThemedText>
        </Pressable>
      </View>
      {singles ? (
        <>
          <OwnerTagField
            tag={tagA}
            signedIn={signedIn}
            taken={tagB ? [tagB.u] : []}
            label="Tag player 1's TapTurf profile (optional)"
            hint="The match shows on their profile. Only people who let others find them show up."
            tagged="player 1"
            onPick={(h) => {
              setTagA(h);
              setTeamA(h.name.slice(0, 40));
            }}
            onClear={() => setTagA(null)}
          />
          <OwnerTagField
            tag={tagB}
            signedIn={signedIn}
            taken={tagA ? [tagA.u] : []}
            label="Tag player 2's TapTurf profile (optional)"
            hint="Only people who let others find them show up."
            tagged="player 2"
            onPick={(h) => {
              setTagB(h);
              setTeamB(h.name.slice(0, 40));
            }}
            onClear={() => setTagB(null)}
          />
        </>
      ) : null}

      {presets.length ? <ThemedText style={styles.h}>Rules</ThemedText> : null}
      {presets.map((p) => (
        <View key={p.key} style={styles.preset}>
          <ThemedText type="small" themeColor="textSecondary">
            {p.label}
          </ThemedText>
          <View style={styles.chips}>
            {p.options.map((o) => {
              const on = optionOn(rules, o);
              return (
                <Pressable
                  key={o.label}
                  onPress={() => {
                    haptic.select();
                    setRules(engine.normalizeRules({ ...rules, ...o.rules }));
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundSelected }]}>
                  <ThemedText type="small" style={{ color: on ? Brand.onPrimary : theme.text, fontWeight: on ? 700 : 500 }}>
                    {o.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      <View style={styles.row}>
        <HoldButton label={`Start ${label.toLowerCase() === 'other sport' ? 'the match' : label.toLowerCase()}`} onConfirm={start} hint="Press and hold to start scoring" />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Scored on this phone, even without internet. Signed in, you can turn on a live link once the match starts, so anyone can follow it.
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800, marginBottom: -Spacing.one },

  preview: { borderRadius: 24, padding: Spacing.three, gap: Spacing.three },
  previewTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Brand.lilac, borderRadius: Radius.pill, paddingHorizontal: 11, paddingVertical: 5 },
  pillText: { color: Brand.onAccent, fontSize: 13, lineHeight: 18, fontWeight: 800 },
  previewRules: { flex: 1, textAlign: 'right', color: 'rgba(246,241,231,0.75)', fontSize: 13, lineHeight: 18, fontWeight: 600 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  previewName: { flex: 1, color: Brand.onPrimary, fontSize: 18, lineHeight: 23, fontWeight: 800 },
  right: { textAlign: 'right' },
  previewScore: { color: Brand.lilac, fontSize: 40, lineHeight: 46, fontWeight: 800, fontVariant: ['tabular-nums'] },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  cell: { flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 6, borderRadius: Radius.card, borderWidth: 1, paddingVertical: Spacing.three, paddingHorizontal: 4 },
  cellText: { fontSize: 13, textAlign: 'center' },

  sides: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  swap: { width: 56, paddingVertical: 10, borderRadius: Radius.card, alignItems: 'center', gap: 2 },
  swapText: { fontSize: 12, fontWeight: 700 },

  preset: { gap: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8, minHeight: 38, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: Spacing.two },
});
