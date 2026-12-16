import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Stepper, SwitchRow, TextField } from '@/components/inputs';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { changeTournament } from '@/lib/tournamentDesk';
import { forgetTournament } from '@/lib/tournamentHost';
import { forgetRecentLive } from '@/lib/recentLive';
import { NAME_MAX, SHORT_MAX, TEAM_MAX, type Op, type Tournament } from '@/shared/tournament/types';

/**
 * The tournament's Manage sheet in the app (the website's Manage rows, inventory Part 1 #2, #4, #6, #16, #24): name,
 * overs, points, dates, public or private, team names, add a match, and take it down. Every change is the website's own
 * op on PATCH /api/tournament/<code> with this phone's secret. A manager may do all but take it down; a scorer sees
 * none of this (the page does not open the sheet for a scorer).
 */
type Role = 'host' | 'manager';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function ManageSheet({ open, onClose, t, role, onChanged }: { open: boolean; onClose: () => void; t: Tournament; role: Role; onChanged: () => void }) {
  const theme = useTheme();
  const s = t.settings;
  const [name, setName] = useState(t.name);
  const [overs, setOvers] = useState<number | null>(s.overs);
  const [win, setWin] = useState<number | null>(s.points.win);
  const [tie, setTie] = useState<number | null>(s.points.tie);
  const [nr, setNr] = useState<number | null>(s.points.nr);
  const [starts, setStarts] = useState(s.starts ?? '');
  const [ends, setEnds] = useState(s.ends ?? '');
  const [listed, setListed] = useState(s.listed !== false);
  const [teams, setTeams] = useState(t.teams.map((x) => ({ id: x.id, name: x.name, short: x.short ?? '' })));
  const [home, setHome] = useState<number | null>(null);
  const [away, setAway] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const run = async (ops: Op[], done: string) => {
    setBusy(true);
    setNote(null);
    const r = await changeTournament(t.code, ops);
    setBusy(false);
    if (!r.ok) return setNote({ text: r.error, bad: true });
    haptic.success();
    setNote({ text: done, bad: false });
    onChanged();
  };

  const saveSettings = () => {
    const n = name.trim().replace(/\s+/g, ' ');
    if (n.length < 2 || n.length > NAME_MAX) return setNote({ text: 'Give the tournament a name.', bad: true });
    if ((starts && !DAY.test(starts)) || (ends && !DAY.test(ends))) return setNote({ text: 'Dates are like 2026-12-20.', bad: true });
    if (starts && ends && ends < starts) return setNote({ text: 'The last day is before the first.', bad: true });
    void run(
      [
        {
          op: 'settings',
          name: n,
          settings: { ...s, overs: overs ?? null, points: { ...s.points, win: win ?? 0, tie: tie ?? 0, nr: nr ?? 0 }, starts: starts || null, ends: ends || null, listed },
        },
      ],
      'Saved.',
    );
  };

  const saveTeams = () => {
    const changed = teams.filter((x) => {
      const was = t.teams.find((y) => y.id === x.id);
      return was && (was.name !== x.name.trim() || (was.short ?? '') !== x.short.trim());
    });
    if (!changed.length) return setNote({ text: 'Nothing changed.', bad: false });
    if (changed.some((x) => !x.name.trim())) return setNote({ text: 'A team needs a name.', bad: true });
    void run(
      changed.map((x) => ({ op: 'team', id: x.id, name: x.name.trim().slice(0, TEAM_MAX), short: x.short.trim().toUpperCase().slice(0, SHORT_MAX) || null })),
      'Team names saved.',
    );
  };

  const addMatch = () => {
    if (home == null || away == null || home === away) return setNote({ text: 'Pick two different teams.', bad: true });
    const round = Math.max(1, ...t.fixtures.filter((f) => f.stage === 'league').map((f) => f.round));
    void run([{ op: 'fixture_add', stage: 'league', slot: null, round, home, away, day: null, time: null }], 'Match added at the end of the list.');
  };

  const takeDown = () =>
    Alert.alert(`Take ${t.name} down?`, 'It is gone for everyone: its page, its link and its matches. It cannot be undone from the app.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Take it down',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const r = await changeTournament(t.code, [{ op: 'remove' }]);
          setBusy(false);
          if (!r.ok) return setNote({ text: r.error, bad: true });
          await forgetTournament(t.code);
          await forgetRecentLive(t.code);
          onClose();
          router.replace('/live');
        },
      },
    ]);

  const teamChip = (id: number, label: string, on: boolean, pick: (v: number) => void) => (
    <Pressable
      key={id}
      onPress={() => pick(id)}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[styles.chip, { borderColor: on ? theme.link : theme.border, backgroundColor: on ? theme.backgroundSelected : theme.background }]}>
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );

  return (
    <Sheet title="Manage the tournament" open={open} onClose={onClose}>
      <View style={styles.body}>
        <ThemedText accessibilityRole="header" style={styles.h}>
          Settings
        </ThemedText>
        <TextField label="Name" value={name} onChangeText={(v) => setName(v.slice(0, NAME_MAX))} />
        <Stepper label="Overs a side" value={overs} min={1} max={50} onChange={setOvers} />
        <ThemedText type="smallBold">Points</ThemedText>
        <Stepper label="A win" value={win} min={0} max={10} onChange={setWin} />
        <Stepper label="A tie" value={tie} min={0} max={10} onChange={setTie} />
        <Stepper label="No result" value={nr} min={0} max={10} onChange={setNr} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField label="First day" value={starts} onChangeText={setStarts} placeholder="2026-12-20" autoCapitalize="none" />
          </View>
          <View style={styles.flex}>
            <TextField label="Last day" value={ends} onChangeText={setEnds} placeholder="2026-12-21" autoCapitalize="none" />
          </View>
        </View>
        <SwitchRow label={listed ? "Public: on TapTurf's Live page" : 'Private: by its link only'} value={listed} onChange={setListed} />
        <Button label={busy ? 'Saving…' : 'Save settings'} onPress={saveSettings} disabled={busy} />

        <ThemedText accessibilityRole="header" style={styles.h}>
          Team names
        </ThemedText>
        {teams.map((x, i) => (
          <View key={x.id} style={styles.row}>
            <View style={styles.grow}>
              <TextField label={`Team ${i + 1}`} value={x.name} onChangeText={(v) => setTeams((l) => l.map((y) => (y.id === x.id ? { ...y, name: v.slice(0, TEAM_MAX) } : y)))} />
            </View>
            <View style={styles.short}>
              <TextField label="Code" value={x.short} onChangeText={(v) => setTeams((l) => l.map((y) => (y.id === x.id ? { ...y, short: v.slice(0, SHORT_MAX) } : y)))} autoCapitalize="characters" />
            </View>
          </View>
        ))}
        <Button label="Save team names" variant="secondary" onPress={saveTeams} disabled={busy} />

        <ThemedText accessibilityRole="header" style={styles.h}>
          Add a match
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Any two teams. It goes at the end of the list; set its day and time from its More.
        </ThemedText>
        <View style={styles.wrap}>{t.teams.map((x) => teamChip(x.id, x.name, home === x.id, setHome))}</View>
        <ThemedText type="small" themeColor="textSecondary">
          v
        </ThemedText>
        <View style={styles.wrap}>{t.teams.map((x) => teamChip(x.id, x.name, away === x.id, setAway))}</View>
        <Button label="Add the match" variant="secondary" onPress={addMatch} disabled={busy} />

        {role === 'host' ? (
          <>
            <ThemedText accessibilityRole="header" style={styles.h}>
              Take it down
            </ThemedText>
            <Button label="Take this tournament down" variant="danger" onPress={takeDown} disabled={busy} />
          </>
        ) : null}
        {note ? (
          <ThemedText type="small" themeColor={note.bad ? 'danger' : 'textSecondary'} accessibilityLiveRegion="polite">
            {note.text}
          </ThemedText>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two, paddingBottom: Spacing.four },
  h: { fontSize: 18, lineHeight: 24, fontWeight: 800, marginTop: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, minHeight: 40, justifyContent: 'center' },
  flex: { flex: 1 },
  grow: { flex: 3 },
  short: { flex: 1 },
});

/**
 * Add a match from the Matches list itself (the site owner, 16 Dec 2026: "adding or deleting a match should be easy in
 * tournaments"): tap two teams, Add. It goes at the end of the list; its day and time are set from its own More.
 * The server checks the phone is the organiser's or a manager's.
 */
export function AddMatchSheet({ open, onClose, t, onChanged }: { open: boolean; onClose: () => void; t: Tournament; onChanged: () => void }) {
  const theme = useTheme();
  const [home, setHome] = useState<number | null>(null);
  const [away, setAway] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const pick = (id: number) => {
    haptic.select();
    setNote(null);
    // First tap is the first team, the next one the other; tapping a picked team takes it back.
    if (home === id) return setHome(null);
    if (away === id) return setAway(null);
    if (home == null) return setHome(id);
    setAway(id);
  };
  const add = async () => {
    if (home == null || away == null || home === away) return setNote('Pick two different teams.');
    setBusy(true);
    const round = Math.max(1, ...t.fixtures.filter((f) => f.stage === 'league').map((f) => f.round));
    const r = await changeTournament(t.code, [{ op: 'fixture_add', stage: 'league', slot: null, round, home, away, day: null, time: null }]);
    setBusy(false);
    if (!r.ok) return setNote(r.error);
    haptic.success();
    setHome(null);
    setAway(null);
    onChanged();
    onClose();
  };
  const nameOf = (id: number | null) => (id == null ? '?' : (t.teams.find((x) => x.id === id)?.name ?? '?'));
  return (
    <Sheet title="Add a match" open={open} onClose={onClose}>
      <View style={styles.body}>
        <ThemedText type="small" themeColor="textSecondary">
          Tap two teams. The match goes at the end of the list; set its day and time from its More.
        </ThemedText>
        <View style={styles.wrap}>
          {t.teams.map((x) => {
            const on = home === x.id || away === x.id;
            return (
              <Pressable
                key={x.id}
                onPress={() => pick(x.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[styles.chip, { borderColor: on ? theme.link : theme.border, backgroundColor: on ? theme.backgroundSelected : theme.background }]}>
                <ThemedText type="small">{x.name}</ThemedText>
              </Pressable>
            );
          })}
        </View>
        <ThemedText type="smallBold" style={{ textAlign: 'center' }}>{`${nameOf(home)}  v  ${nameOf(away)}`}</ThemedText>
        <Button label={busy ? 'Adding...' : 'Add the match'} onPress={() => void add()} disabled={busy || home == null || away == null} loading={busy} />
        {note ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {note}
          </ThemedText>
        ) : null}
      </View>
    </Sheet>
  );
}
