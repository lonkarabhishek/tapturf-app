import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { Segmented, SwitchRow, TextField } from '@/components/inputs';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { ballsToOvers, changeTournament, oversToBalls } from '@/lib/tournamentDesk';
import type { Innings, ResultChoice } from '@/shared/cricket/nrr';
import { startKind } from '@/shared/tournament/scoring';
import type { Resolved } from '@/shared/tournament/standings';
import type { ManualResult } from '@/shared/tournament/types';

/**
 * A match's More sheet for whoever runs the tournament on this phone (the website's MatchActionsSheet, inventory
 * Part 1 #7): Score live, the result by hand (enter, edit, correct or clear), taking a scorecard off the match, and
 * moving it in the list. A scorer sees only what a scorer may do. Every change is the website's own op.
 */
type Role = 'host' | 'manager' | 'scorer';
type Side = { runs: string; wickets: string; overs: string; allOut: boolean };

const sideOf = (i: Innings | undefined): Side => (i ? { runs: String(i.runs), wickets: String(i.wickets), overs: ballsToOvers(i.balls), allOut: !!i.allOut } : { runs: '', wickets: '', overs: '', allOut: false });

export function MatchSheet({
  open,
  onClose,
  code,
  r,
  title,
  role,
  order,
  onScore,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  code: string;
  r: Resolved;
  title: string;
  role: Role;
  /** The tournament's fixture ids in list order, for Move up and Move down. */
  order: number[];
  onScore?: () => void;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const f = r.fixture;
  const home = r.homeName ?? r.homeLabel;
  const away = r.awayName ?? r.awayLabel;
  const manual = f.result ?? null;
  const fromLive = !manual && f.liveResult ? f.liveResult : null;
  const [editing, setEditing] = useState(false);
  const [when, setWhen] = useState(false);
  const [day, setDay] = useState<string | null>(f.day ?? null);
  const [time, setTime] = useState(f.time ?? '');
  const [days] = useState(() => Array.from({ length: 14 }, (_, i) => new Date(Date.now() + 5.5 * 3_600_000 + i * 86_400_000).toISOString().slice(0, 10)));
  const [a, setA] = useState<Side>(sideOf(manual?.a ?? fromLive?.a));
  const [b, setB] = useState<Side>(sideOf(manual?.b ?? fromLive?.b));
  const [first, setFirst] = useState<'a' | 'b'>(manual?.battedFirst ?? fromLive?.battedFirst ?? 'a');
  const [choice, setChoice] = useState<ResultChoice>(manual?.result ?? 'auto');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const pin = r.filled && r.home != null && r.away != null ? { home: r.home, away: r.away } : {};
  const canMove = role !== 'scorer';
  const at = order.indexOf(f.id);

  const run = async (ops: Parameters<typeof changeTournament>[1], done: string, close = true) => {
    setBusy(true);
    setNote(null);
    const res = await changeTournament(code, ops);
    setBusy(false);
    if (!res.ok) return setNote(res.error);
    haptic.success();
    onChanged();
    if (close) onClose();
    else setNote(done);
  };

  const innings = (s: Side): Innings | null => {
    const runs = Number(s.runs);
    const wickets = Number(s.wickets || '0');
    const balls = oversToBalls(s.overs || '0');
    if (!/^\d{1,3}$/.test(s.runs) || !Number.isInteger(wickets) || wickets < 0 || wickets > 30 || balls == null) return null;
    return { runs, wickets, balls, allOut: s.allOut };
  };

  const saveResult = () => {
    const ia = innings(a);
    const ib = innings(b);
    if (!ia || !ib) return setNote('Fill in runs, wickets and overs for both teams. Overs like 5.3.');
    const result: ManualResult = { a: ia, b: ib, result: choice, battedFirst: first };
    void run([{ op: 'result', id: f.id, result, ...pin }], 'Result saved.');
  };

  const move = (to: number) => {
    const ids = [...order];
    ids.splice(at, 1);
    ids.splice(to, 0, f.id);
    void run([{ op: 'fixture_order', ids }], `Now ${to === 0 ? 'first' : `number ${to + 1}`} in the list.`, false);
  };

  const sideFields = (label: string, s: Side, set: (v: Side) => void) => (
    <View style={styles.side}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label="Runs" value={s.runs} onChangeText={(v) => set({ ...s, runs: v.replace(/\D/g, '').slice(0, 3) })} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <TextField label="Wickets" value={s.wickets} onChangeText={(v) => set({ ...s, wickets: v.replace(/\D/g, '').slice(0, 2) })} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <TextField label="Overs" value={s.overs} onChangeText={(v) => set({ ...s, overs: v.replace(/[^\d.]/g, '').slice(0, 4) })} keyboardType="decimal-pad" placeholder="5.3" />
        </View>
      </View>
      <SwitchRow label="All out (counts the full overs for NRR)" value={s.allOut} onChange={(v) => set({ ...s, allOut: v })} />
    </View>
  );

  return (
    <Sheet title={`${title} · ${home} v ${away}`} open={open} onClose={onClose}>
      <View style={styles.body}>
        {when ? (
          <>
            <ThemedText type="smallBold">Day</ThemedText>
            <View style={styles.wrap}>
              <Pressable
                onPress={() => setDay(null)}
                accessibilityRole="radio"
                accessibilityState={{ checked: day === null }}
                style={[styles.choice, { borderColor: day === null ? theme.link : theme.border, backgroundColor: day === null ? theme.backgroundSelected : theme.background }]}>
                <ThemedText type="small">No day yet</ThemedText>
              </Pressable>
              {days.map((d, i) => (
                <Pressable
                  key={d}
                  onPress={() => setDay(d)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: day === d }}
                  style={[styles.choice, { borderColor: day === d ? theme.link : theme.border, backgroundColor: day === d ? theme.backgroundSelected : theme.background }]}>
                  <ThemedText type="small">{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${d}T00:00:00Z`).toUTCString().slice(0, 11)}</ThemedText>
                </Pressable>
              ))}
            </View>
            <TextField label="Time (24 hour)" value={time} onChangeText={(v) => setTime(v.replace(/[^\d:]/g, '').slice(0, 5))} placeholder="18:30" keyboardType="numbers-and-punctuation" />
            <Button
              label={busy ? 'Saving…' : 'Save day and time'}
              onPress={() => {
                if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return setNote('Time is like 18:30.');
                void run([{ op: 'fixture_edit', id: f.id, round: f.round, home: f.home, away: f.away, day, time: time || null }], 'Saved.');
              }}
              disabled={busy}
            />
            <Button label="Back" variant="secondary" onPress={() => setWhen(false)} />
          </>
        ) : !editing ? (
          <>
            {onScore && startKind(r) === 'start' ? <Button label="Score live" onPress={onScore} /> : null}
            <Button label={manual ? 'Edit the result' : r.state === 'done' ? 'Correct the result' : 'Enter the result by hand'} variant="secondary" onPress={() => setEditing(true)} disabled={busy} />
            {manual ? (
              <Button
                label={f.live ? "Use the live scorecard's result" : 'Clear the result'}
                variant="secondary"
                onPress={() => void run([{ op: 'result', id: f.id, result: null, ...pin }], 'Result cleared.')}
                disabled={busy}
              />
            ) : null}
            {canMove ? <Button label="Day and time" variant="secondary" onPress={() => setWhen(true)} disabled={busy} /> : null}
            {f.live ? (
              <Button
                label="Take the scorecard off this match"
                variant="secondary"
                onPress={() =>
                  Alert.alert('Take the live scorecard off this match?', 'Its score stops showing here. The scorecard itself is not erased.', [
                    { text: 'Keep it', style: 'cancel' },
                    { text: 'Take it off', style: 'destructive', onPress: () => void run([{ op: 'live_unlink', id: f.id }], 'Taken off.') },
                  ])
                }
                disabled={busy}
              />
            ) : null}
            {canMove && f.stage === 'league' ? (
              // Deleting a match (the site owner, 16 Dec 2026: "adding or deleting a match should be easy").
              <Button
                label="Delete this match"
                variant="danger"
                onPress={() =>
                  Alert.alert(`Delete ${title}?`, `${home} v ${away} comes off the tournament${r.state === 'done' ? ', with its result, and the points table changes' : ''}. A live scorecard of it is not erased.`, [
                    { text: 'Keep it', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => void run([{ op: 'fixture_remove', id: f.id }], 'Match deleted.') },
                  ])
                }
                disabled={busy}
              />
            ) : null}
            {canMove && at >= 0 ? (
              <>
                <ThemedText type="smallBold">Order</ThemedText>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button label="Play this next" variant="secondary" onPress={() => move(0)} disabled={busy || at === 0} />
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button label="Move up" variant="secondary" onPress={() => move(at - 1)} disabled={busy || at === 0} />
                  </View>
                  <View style={styles.flex}>
                    <Button label="Move down" variant="secondary" onPress={() => move(at + 1)} disabled={busy || at === order.length - 1} />
                  </View>
                </View>
              </>
            ) : null}
          </>
        ) : (
          <>
            {fromLive ? (
              <ThemedText type="small" themeColor="textSecondary">
                Filled in from the live scorecard. Change anything that is wrong; your result then counts instead.
              </ThemedText>
            ) : null}
            {sideFields(home, a, setA)}
            {sideFields(away, b, setB)}
            <ThemedText type="smallBold">Batted first</ThemedText>
            <Segmented
              options={[
                { value: 'a', label: home },
                { value: 'b', label: away },
              ]}
              value={first}
              onChange={(v) => setFirst(v as 'a' | 'b')}
            />
            <ThemedText type="smallBold">Result</ThemedText>
            <View style={styles.wrap}>
              {(
                [
                  ['auto', 'From the scores'],
                  ['a', `${home} won`],
                  ['b', `${away} won`],
                  ['tie', 'Tie'],
                  ['nr', 'No result'],
                ] as [ResultChoice, string][]
              ).map(([v, label]) => (
                <Pressable
                  key={v}
                  onPress={() => setChoice(v)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: choice === v }}
                  style={[styles.choice, { borderColor: choice === v ? theme.link : theme.border, backgroundColor: choice === v ? theme.backgroundSelected : theme.background }]}>
                  <ThemedText type="small">{label}</ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              For a DLS result or a super over, pick the winner.
            </ThemedText>
            <Button label={busy ? 'Saving…' : 'Save result'} onPress={saveResult} disabled={busy} />
            <Button label="Back" variant="secondary" onPress={() => setEditing(false)} />
          </>
        )}
        {note ? (
          <ThemedText type="small" themeColor={note.endsWith('.') && !note.startsWith('Fill') && !note.includes("couldn't") && !note.includes("can't") ? 'textSecondary' : 'danger'} accessibilityLiveRegion="polite">
            {note}
          </ThemedText>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two, paddingBottom: Spacing.three },
  side: { gap: Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, minHeight: 40, justifyContent: 'center' },
  flex: { flex: 1 },
});
