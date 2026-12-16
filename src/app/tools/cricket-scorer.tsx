import { KindPicker, useLastKind } from '@/components/kind-picker';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { useHasScores, YourScores } from '@/components/yours-box';
import { Text } from '@/components/app-text';

import { Button } from '@/components/button';
import { HoldButton } from '@/components/hold-button';
import { Card } from '@/components/card';
import { Chips, InningsCard, Row } from '@/components/cricket';
import { Drop } from '@/components/drop';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { RosterField, type RosterPlayer } from '@/components/roster-field';
import { OwnerTagField } from '@/components/owner-tag-field';
import type { PlayerHit } from '@/lib/gameEdit';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { LivePanel } from '@/components/live-panel';
import { ResumedNote, resumedText } from '@/components/resumed-note';
import { haptic } from '@/lib/haptics';
import { useSession } from '@/lib/auth';
import { linkRecordFor, liveLinkUrl, restoreLinkRecord, useLiveLink } from '@/lib/liveSend';
import { readKey, writeKey } from '@/lib/store';
import { openShelved, shelve } from '@/lib/matchShelf';
import { YourMatches, WHERE_SAVED } from '@/components/your-matches';
import { markStep } from '@/lib/started';
import { logToolUse } from '@/lib/toolUse';
import { linkFor, linkScorecard, readHandoff, rememberLink, type Handoff, type ScoreLink } from '@/lib/tournamentScore';
import {
  allowedWicketKinds,
  apply,
  check,
  derive,
  newMatch,
  newPlayerId,
  restoreMatch,
  shareText,
  undo,
  WICKET_LABELS,
  type BallEvent,
  type BallWicketKind,
  type End,
  type Extra,
  type Match,
  type MatchEvent,
  type MatchView,
  type Need,
} from '@/shared/cricket/scoring';

/** The match being scored, kept on this phone after every ball. */
const MATCH_KEY = 'tapturf_app_match_v1';
const KEEP_AWAKE_TAG = 'cricket-scorer';

/** The time of a tap (called only from tap handlers). */
const wallNow = () => Date.now();

function Setup({ onStart }: { onStart: (m: Match) => void }) {
  // From the toss's Match Mode ("Start scoring A vs B"): the two teams to start with.
  const from = useLocalSearchParams<{ teamA?: string; teamB?: string; tournament?: string; fixture?: string }>();
  const [teamA, setTeamA] = useState(typeof from.teamA === 'string' ? from.teamA.slice(0, 40) : '');
  const [teamB, setTeamB] = useState(typeof from.teamB === 'string' ? from.teamB.slice(0, 40) : '');
  const [overs, setOvers] = useState<number | null>(6);
  // What kind of cricket (src/components/kind-picker.tsx): the last one picked on this phone, or the tournament's.
  const [kind, setKind] = useLastKind(null);
  // From a tournament's "Score live" (src/lib/tournamentScore.ts): its two teams and overs, and the match to link to.
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  useEffect(() => {
    if (typeof from.tournament !== 'string' || typeof from.fixture !== 'string') return;
    let live = true;
    void readHandoff(from.tournament, from.fixture).then((h) => {
      if (!live || !h) return;
      setHandoff(h);
      setTeamA(h.teamA.slice(0, 40));
      setTeamB(h.teamB.slice(0, 40));
      if (h.overs) setOvers(h.overs);
      if (h.kind) setKind(h.kind);
    });
    return () => {
      live = false;
    };
  }, [from.tournament, from.fixture, setKind]);
  const [players, setPlayers] = useState<number | null>(8);
  const [asking, setAsking] = useState(false);
  const [wideRun, setWideRun] = useState(true);
  const [freeHit, setFreeHit] = useState(true);
  const [lastMan, setLastMan] = useState(false);
  const [rosterA, setRosterA] = useState<RosterPlayer[]>([]);
  const [rosterB, setRosterB] = useState<RosterPlayer[]>([]);
  const signedIn = !!useSession();
  const taken = [...rosterA, ...rosterB].map((p) => p.tag?.u).filter((u): u is string => !!u);
  const a = teamA.trim() || 'Team A';
  const b = teamB.trim() || 'Team B';
  // The rosters come in as players added in order, each with its tag, so batting order and tags are kept.
  const start = (first: 'a' | 'b') => {
    let m = newMatch(
      {
        teamA: a,
        teamB: b,
        overs: overs ?? 6,
        playersPerSide: players ?? 8,
        battingFirst: first,
        rules: { wideRuns: wideRun ? 1 : 0, noBallRuns: 1, freeHit, lastManStands: lastMan },
        players: { a: [], b: [] },
        kind,
      },
      { now: wallNow() },
    );
    for (const [team, roster] of [['a', rosterA] as const, ['b', rosterB] as const]) {
      for (const p of roster) {
        const player = newPlayerId(m, team);
        m = { ...m, events: [...m.events, { type: 'addPlayer', team, player, name: p.name, ...(p.tag ? { tag: { u: p.tag.u } } : {}) }] };
      }
    }
    markStep('tool');
    logToolUse('live_scorer', 'started', { once: m.id });
    // The tournament link is kept before the match starts, so the scorer finds it at once.
    if (handoff) void rememberLink(m.id, handoff).finally(() => onStart(m));
    else onStart(m);
  };
  return (
    <>
      {handoff ? (
        <Card>
          <ThemedText type="smallBold">
            {handoff.title} of {handoff.tournamentName}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {signedIn
              ? 'Its live link goes on by itself and the match is linked to the tournament: the score shows there, and the result goes on the table when the match ends.'
              : 'Sign in so the score can go to the tournament. Its live link then goes on by itself and the result goes on the table when the match ends.'}
          </ThemedText>
        </Card>
      ) : null}
      <KindPicker value={kind} onChange={setKind} locked={!!handoff?.kind} note={handoff?.kind ? 'Set by the tournament.' : undefined} />
      <TextField label="Team A" value={teamA} onChangeText={setTeamA} placeholder="Team A" autoCapitalize="words" />
      <TextField label="Team B" value={teamB} onChangeText={setTeamB} placeholder="Team B" autoCapitalize="words" />
      <Card>
        <Stepper label="Overs an innings" value={overs} min={1} max={50} onChange={setOvers} />
        <Stepper label="Players a side" value={players} min={2} max={11} onChange={setPlayers} />
      </Card>
      <Card>
        <SwitchRow label="A wide gives a run" value={wideRun} onChange={setWideRun} />
        <SwitchRow label="Free hit after a no-ball" value={freeHit} onChange={setFreeHit} />
        <SwitchRow label="Last man stands" value={lastMan} onChange={setLastMan} />
      </Card>
      <RosterField label={`${a} players`} players={rosterA} onChange={setRosterA} max={players ?? 8} signedIn={signedIn} taken={taken} />
      <RosterField label={`${b} players`} players={rosterB} onChange={setRosterB} max={players ?? 8} signedIn={signedIn} taken={taken} />
      <View style={styles.row}>
        <HoldButton label="Start match" onConfirm={() => setAsking(true)} hint="Press and hold to start scoring" />
      </View>
      {asking ? (
        <BatFirstSheet
          teamA={a}
          teamB={b}
          onPick={(side) => {
            setAsking(false);
            start(side);
          }}
          onClose={() => setAsking(false)}
        />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        Scored on this phone, even without internet. Once the match starts you can turn on a live link anyone can follow (needs Google sign-in).
      </ThemedText>
    </>
  );
}

/** The question that starts a match: who bats first. Two big buttons, one per team; current marks the side batting now. */
function BatFirstSheet({ teamA, teamB, current, onPick, onClose }: { teamA: string; teamB: string; current?: 'a' | 'b'; onPick: (side: 'a' | 'b') => void; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <ThemedText type="subtitle" style={styles.sheetTitle}>
          Who bats first?
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.sheetTitle}>
          {current ? 'You can change this until the first ball.' : 'Tap the team that bats first. You can change it until the first ball.'}
        </ThemedText>
        {(['a', 'b'] as const).map((side) => {
          const on = current === side;
          return (
            <Pressable
              key={side}
              onPress={() => onPick(side)}
              accessibilityRole="button"
              accessibilityLabel={`${side === 'a' ? teamA : teamB} bat first`}
              style={({ pressed }) => [styles.batBtn, { backgroundColor: on ? theme.primary : theme.backgroundSelected }, pressed && styles.pressed]}>
              <Text style={[styles.batBtnText, { color: on ? '#fff' : theme.text }]} numberOfLines={1}>
                {side === 'a' ? teamA : teamB}
              </Text>
              <Text style={[styles.batBtnSub, { color: on ? '#fff' : theme.textSecondary }]}>{on ? 'Batting first now' : 'Bat first'}</Text>
            </Pressable>
          );
        })}
        <Button label="Cancel" variant="secondary" onPress={onClose} />
      </View>
    </Modal>
  );
}

/**
 * Before the first ball, the other side bats first: the match is the same
 * setup with battingFirst flipped. Openers and bowler already picked are
 * kept as players of their own team (as addPlayer), so their names are
 * still there to pick, and are picked again for the right sides.
 */
function flipBattingFirst(m: Match): Match {
  const was = m.setup.battingFirst === 'b' ? 'b' : 'a';
  const other = was === 'a' ? 'b' : 'a';
  const events: MatchEvent[] = [];
  for (const e of m.events) {
    if (e.type === 'setBatter' || e.type === 'setBowler') {
      if (e.name) events.push({ type: 'addPlayer', team: e.type === 'setBatter' ? was : other, player: e.player, name: e.name, ...(e.tag ? { tag: e.tag } : {}), ...(e.at ? { at: e.at } : {}) });
    } else if (e.type !== 'swapStrike') {
      events.push(e);
    }
  }
  return { ...m, setup: { ...m.setup, battingFirst: other }, events };
}

/** No ball, retirement or innings end yet: who bats first can still change. */
const beforeFirstBall = (m: Match) => !m.events.some((e) => e.type === 'ball' || e.type === 'retire' || e.type === 'endInnings');

const NEED_TITLE: Record<Need, string> = { striker: 'Who is on strike?', nonStriker: 'Who is the non-striker?', bowler: 'Who bowls this over?' };

/** Pick a batter or bowler from the engine's list, or type a new name. */
function Picker({ match, view, need, onEvent }: { match: Match; view: MatchView; need: Need; onEvent: (e: MatchEvent) => void }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const signedIn = !!useSession();
  const side = need === 'bowler' ? view.current.bowling : view.current.batting;
  // A TapTurf player picked from search comes in under their profile name, tagged (website scorer/PlayerSearch.tsx).
  const tagged = new Set([...view.teams.a.players, ...view.teams.b.players].map((x) => x.tag?.u).filter((u): u is string => !!u));
  const addTagged = (h: PlayerHit) => {
    const player = newPlayerId(match, side);
    const n = h.name.trim().slice(0, 40) || h.u;
    onEvent(need === 'bowler' ? { type: 'setBowler', player, name: n, tag: { u: h.u } } : { type: 'setBatter', player, name: n, tag: { u: h.u }, end: need === 'striker' ? 'striker' : 'nonStriker' });
  };
  const add = () => {
    const n = name.trim();
    if (!n) return;
    const player = newPlayerId(match, side);
    onEvent(need === 'bowler' ? { type: 'setBowler', player, name: n } : { type: 'setBatter', player, name: n, end: need === 'striker' ? 'striker' : 'nonStriker' });
    setName('');
  };
  const options =
    need === 'bowler'
      ? view.bowlerOptions.map((o) => ({ id: o.id, label: o.name, sub: o.balls ? `${o.overs} ov, ${o.wickets}/${o.runs}` : '', blocked: o.blocked }))
      : view.batterOptions.map((o) => ({ id: o.id, label: o.name, sub: o.retiredHurt ? `retired hurt, ${o.runs} (${o.balls})` : o.tag ? `@${o.tag.u}` : '', blocked: null as null | string }));
  return (
    <Card>
      <ThemedText type="smallBold">{NEED_TITLE[need]}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {need === 'bowler' ? view.current.bowlingName : view.current.battingName}
      </ThemedText>
      {/* Big tap-to-pick buttons, as "Who bats first?" (the site owner, 16 Dec 2026: "Who is the batter bowler etc can be like who bats first type thing"). */}
      <View style={styles.pickGrid}>
        {options.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => {
              haptic.select();
              onEvent(need === 'bowler' ? { type: 'setBowler', player: o.id } : { type: 'setBatter', player: o.id, end: need === 'striker' ? 'striker' : 'nonStriker' });
            }}
            accessibilityRole="button"
            accessibilityLabel={`${o.label}${need === 'bowler' ? ' bowls' : need === 'striker' ? ' on strike' : ' at the other end'}`}
            style={({ pressed }) => [styles.pickBig, { backgroundColor: theme.backgroundSelected }, o.blocked && { opacity: 0.5 }, pressed && styles.pressed]}>
            <Text style={[styles.pickBigText, { color: theme.text }]} numberOfLines={1}>
              {o.label}
            </Text>
            {o.sub || o.blocked ? (
              <Text style={[styles.batBtnSub, { color: theme.textSecondary }]} numberOfLines={1}>
                {o.blocked === 'lastOver' ? 'bowled the last over' : o.blocked === 'quota' ? 'out of overs' : o.sub}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <TextField label="New player" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" onSubmitEditing={add} returnKeyType="done" />
        </View>
        <View style={styles.addBtn}>
          <Button label="Add" onPress={add} disabled={!name.trim()} />
        </View>
      </View>
      <OwnerTagField
        tag={null}
        signedIn={signedIn}
        taken={[...tagged]}
        label="Or tag a TapTurf player (optional)"
        hint="They come in under their profile name, and the match shows on their profile. Only people who let others find them show up."
        tagged="tagged"
        onPick={addTagged}
        onClear={() => {}}
      />
    </Card>
  );
}

const EXTRAS: { value: Extra; label: string }[] = [
  { value: 'none', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
  { value: 'noBall', label: 'No ball' },
  { value: 'bye', label: 'Bye' },
  { value: 'legBye', label: 'Leg bye' },
];

/** What a ball feels like: a six celebrates, a four bumps, a wicket knocks twice, anything else is a light tap. */
function feelBall(e: { type: string; runs?: number; extra?: string; wicket?: unknown }) {
  if (e.type !== 'ball') return haptic.tap();
  if (e.wicket) return haptic.wicket();
  const offBat = e.extra === 'none' || e.extra === 'noBall' ? (e.runs ?? 0) : 0;
  if (offBat >= 6) return haptic.celebrate();
  if (offBat === 4) return haptic.bump();
  haptic.tap();
}

/** A ball in words for the Undo button: "1 run", "dot ball", "wide", "wicket". */
function ballWords(e: BallEvent): string {
  if (e.wicket) return 'wicket';
  const r = (e.runs ?? 0) + (e.extraRuns ?? 0);
  const x = e.extra === 'wide' ? 'wide' : e.extra === 'noBall' ? 'no ball' : e.extra === 'bye' ? 'bye' : e.extra === 'legBye' ? 'leg bye' : '';
  if (x) return r ? `${x} + ${r}` : x;
  return r === 0 ? 'dot ball' : r === 4 ? 'four' : r === 6 ? 'six' : `${r} ${r === 1 ? 'run' : 'runs'}`;
}

/** The ball as the engine takes it: runs off the bat on a fair ball or a no-ball, else runs taken as extras. */
function ballOf(extra: Extra, runs: number): BallEvent {
  if (extra === 'none' || extra === 'noBall') return { type: 'ball', extra, runs };
  return { type: 'ball', extra, runs: 0, extraRuns: runs };
}

/** The usual ways out, one tap each when the striker is out off a ball with no runs. Run out and the rare ones ask more. */
const ONE_TAP: BallWicketKind[] = ['bowled', 'caught', 'lbw', 'stumped'];
const RARE: BallWicketKind[] = ['hitWicket', 'obstructing'];

function WicketPanel({ view, extra, onBall, onClose }: { view: MatchView; extra: Extra; onBall: (e: BallEvent) => void; onClose: () => void }) {
  const theme = useTheme();
  const [mode, setMode] = useState<'pick' | 'runOut' | 'other'>('pick');
  const [out, setOut] = useState<End>('striker');
  const [runs, setRuns] = useState(0);
  const [fielder, setFielder] = useState('');
  const quick = allowedWicketKinds(extra, { freeHit: view.freeHit, out: 'striker', runs: 0 });
  const oneTap = ONE_TAP.filter((k) => quick.includes(k));
  const rare = RARE.filter((k) => allowedWicketKinds(extra, { freeHit: view.freeHit, out, runs: 0 }).includes(k));
  const striker = view.current.striker?.name ?? 'Striker';
  const non = view.current.nonStriker?.name ?? 'Non-striker';
  const send = (kind: BallWicketKind, who: End, r: number) => onBall({ ...ballOf(extra, r), wicket: { kind, out: who, ...(fielder.trim() ? { fielder: fielder.trim() } : {}) } });
  const chip = (label: string, onPress: () => void, strong = false) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.wkChip, { backgroundColor: strong ? theme.danger : theme.backgroundSelected }, pressed && styles.pressed]}>
      <ThemedText type="smallBold" style={{ color: strong ? '#fff' : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
  const who = view.current.nonStriker ? (
    <Segmented
      options={[
        { value: 'striker', label: striker },
        { value: 'nonStriker', label: non },
      ]}
      value={out}
      onChange={setOut}
    />
  ) : null;
  return (
    <Card>
      <ThemedText type="smallBold">Wicket{extra !== 'none' ? ` on a ${EXTRAS.find((e) => e.value === extra)!.label.toLowerCase()}` : ''}</ThemedText>
      {mode === 'pick' ? (
        <>
          {oneTap.some((k) => k === 'caught' || k === 'stumped') ? <TextField label="Catcher or keeper (optional, type first)" value={fielder} onChangeText={setFielder} autoCapitalize="words" /> : null}
          <ThemedText type="small" themeColor="textSecondary">
            {oneTap.length ? `Tap how ${striker} got out.` : view.freeHit ? 'Free hit: only a run out counts.' : 'Only a run out counts on this ball.'}
          </ThemedText>
          <View style={styles.chips}>
            {oneTap.map((k) => chip(WICKET_LABELS[k], () => send(k, 'striker', 0), true))}
            {chip('Run out', () => setMode('runOut'))}
            {RARE.some((k) => allowedWicketKinds(extra, { freeHit: view.freeHit, out: 'striker', runs: 0 }).includes(k) || allowedWicketKinds(extra, { freeHit: view.freeHit, out: 'nonStriker', runs: 0 }).includes(k))
              ? chip('Other', () => setMode('other'))
              : null}
          </View>
        </>
      ) : null}
      {mode === 'runOut' ? (
        <>
          {who}
          <ThemedText type="small" themeColor="textSecondary">
            Runs completed before the run out
          </ThemedText>
          <Segmented options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: String(n) }))} value={String(runs)} onChange={(v) => setRuns(Number(v))} />
          <TextField label="Fielder (optional)" value={fielder} onChangeText={setFielder} autoCapitalize="words" />
          <Button label="Run out" onPress={() => send('runOut', out, runs)} />
        </>
      ) : null}
      {mode === 'other' ? (
        <>
          {who}
          <View style={styles.chips}>
            {rare.length ? rare.map((k) => chip(WICKET_LABELS[k], () => send(k, out, 0), true)) : <ThemedText type="small">Not possible for {out === 'striker' ? striker : non} on this ball.</ThemedText>}
          </View>
        </>
      ) : null}
      <View style={styles.row}>
        <Button label={mode === 'pick' ? 'Cancel' : 'Back'} variant="secondary" onPress={mode === 'pick' ? onClose : () => setMode('pick')} />
      </View>
    </Card>
  );
}

export default function CricketScorerScreen() {
  const theme = useTheme();
  const [match, setMatch] = useState<Match | null | undefined>(undefined);
  const [keptCount, setKeptCount] = useState(0);
  const hasScores = useHasScores('cricket');
  // Setup shows at once with nothing of yours to list, or on its own screen (his ask, 16 Dec 2026: Score a new match
  // opens "next", with Back to the list), or after New match on a match.
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const [starting, setStarting] = useState(fresh === '1');
  const [extra, setExtra] = useState<Extra>('none');
  const [wicket, setWicket] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [changingFirst, setChangingFirst] = useState(false);
  /** Set when the screen opened on a match kept from last time; gone after the first change. */
  const [resumed, setResumed] = useState<string | null>(null);
  const [shelfTick, setShelfTick] = useState(0);
  // Back from a match started on its own screen: the list reads the phone's matches again, so it is there.
  useFocusEffect(
    useCallback(() => {
      setShelfTick((n) => n + 1);
    }, []),
  );

  useEffect(() => {
    readKey(MATCH_KEY).then((raw) => {
      let m: Match | null = null;
      try {
        m = raw ? restoreMatch(JSON.parse(raw)) : null;
      } catch {
        m = null;
      }
      setMatch(m);
      if (m) void linkRecordFor(m.id).then((l) => shelve(m!, l));
      if (m) {
        const last = [...m.events].reverse().find((e) => typeof e.at === 'number')?.at ?? m.createdAt;
        setResumed(resumedText(`${m.setup.teamA} vs ${m.setup.teamB}`, last, 'Start a new match'));
      }
    });
  }, []);

  const view = useMemo(() => {
    if (!match) return null;
    try {
      return derive(match);
    } catch {
      return null;
    }
  }, [match]);

  useEffect(() => {
    if (!match || view?.status === 'done') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [match, view?.status]);

  const session = useSession();
  const signedInAs = session ? (session.user.email ?? session.user.user_metadata?.full_name ?? 'Google') : null;
  const liveLink = useLiveLink(match ?? null, view ? `${view.status}-${view.innings.length}` : '');
  // A tournament's match (src/lib/tournamentScore.ts): its live link goes on by itself, and once it has a code the
  // match is linked to the tournament. Tried again every 20 s at most after a refusal, as the website does.
  const [tLink, setTLink] = useState<ScoreLink | null>(null);
  const [tNote, setTNote] = useState<string | null>(null);
  const autoStarted = useRef<string | null>(null);
  const lastTry = useRef(0);
  useEffect(() => {
    let live = true;
    void (match ? linkFor(match.id) : Promise.resolve(null)).then((l) => live && setTLink(l));
    return () => {
      live = false;
    };
  }, [match]);
  useEffect(() => {
    if (!match || !tLink || tLink.linked) return;
    if (liveLink.state.kind === 'off' && session && autoStarted.current !== match.id) {
      autoStarted.current = match.id;
      void liveLink.start().then((r) => {
        if (r !== 'ok') setTNote(r === 'login' ? 'Sign in again to send the score to the tournament.' : r);
      });
      return;
    }
    if (liveLink.state.kind !== 'on' || Date.now() - lastTry.current < 20_000) return;
    lastTry.current = Date.now();
    const code = liveLink.state.link.code;
    void linkScorecard(tLink, code).then((r) => {
      if (r === 'ok') {
        setTLink({ ...tLink, linked: true });
        setTNote(`Linked to ${tLink.title} of ${tLink.tournamentName}. The score shows on the tournament page.`);
        haptic.success();
      } else setTNote(r);
    });
  }, [match, tLink, liveLink, session]);

  // Opened from a tournament's "Score live" while this phone holds another match: ask before starting the new one.
  // The old match stops here; its live link is left as it is (followers keep its last score), never deleted.
  const params = useLocalSearchParams<{ tournament?: string; fixture?: string }>();
  const askedSwitch = useRef(false);
  useEffect(() => {
    if (askedSwitch.current || !match || typeof params.tournament !== 'string' || typeof params.fixture !== 'string') return;
    askedSwitch.current = true;
    const want = { code: params.tournament, fixture: Number(params.fixture) };
    void linkFor(match.id).then(async (l) => {
      if (l && l.code === want.code && l.fixture === want.fixture) return;
      const h = await readHandoff(want.code, params.fixture!);
      if (!h) return;
      Alert.alert(`Score ${h.title} of ${h.tournamentName}?`, `The match on this phone now (${match.setup.teamA} vs ${match.setup.teamB}) stops here. Its live link keeps its last score.`, [
        { text: 'Keep this match', style: 'cancel' },
        {
          text: 'Start the new match',
          onPress: () => {
            void (async () => {
              await shelve(match, await linkRecordFor(match.id));
              liveLink.forget();
              setMatch(null);
              setResumed(null);
              await writeKey(MATCH_KEY, '');
            })();
          },
        },
      ]);
    });
  }, [match, params.tournament, params.fixture, liveLink]);

  // A match scored to its end, once per match (with the live link's code when one is on: the On Air medal).
  const liveCode = liveLink.state.kind === 'on' ? liveLink.state.link.code : null;
  useEffect(() => {
    if (match && view?.status === 'done') logToolUse('live_scorer', 'finished', { once: match.id, code: liveCode });
  }, [match, view?.status, liveCode]);

  const save = (m: Match | null) => {
    if (!m) {
      // A cleared match takes its live link down with it.
      if (liveLink.state.kind === 'on') void liveLink.stop().then((ok) => (ok ? null : liveLink.forget()));
    }
    setMatch(m);
    setResumed(null);
    writeKey(MATCH_KEY, m ? JSON.stringify(m) : '');
    if (m) void linkRecordFor(m.id).then((l) => shelve(m, l));
  };

  /**
   * Put the match away to start another (the site owner, 16 Dec 2026: a new match was overwriting the last one).
   * It stays in Your matches with its live link left on, so followers keep its score and it can be opened again.
   */
  const putAway = async () => {
    if (match) await shelve(match, await linkRecordFor(match.id));
    liveLink.forget();
    setMatch(null);
    setResumed(null);
    await writeKey(MATCH_KEY, '');
    setStarting(true);
    setShelfTick((n) => n + 1);
  };

  /** Open a kept match: the one on screen is put away first, then the kept one comes up with its live link. */
  const openKept = async (id: string) => {
    const got = await openShelved(id);
    if (!got) {
      Alert.alert('Could not open that match', 'It may have been deleted on this phone.');
      setShelfTick((n) => n + 1);
      return;
    }
    if (match) await shelve(match, await linkRecordFor(match.id));
    liveLink.forget();
    await restoreLinkRecord(got.link);
    await writeKey(MATCH_KEY, JSON.stringify(got.match));
    haptic.tap();
    setMatch(got.match);
    setResumed(null);
  };

  const send = (e: MatchEvent) => {
    if (!match) return;
    const ev = { ...e, at: wallNow() } as MatchEvent;
    const c = check(match, ev);
    if (c.error) {
      Alert.alert('Not now', c.error);
      return;
    }
    setWarning(c.warnings[0] ?? null);
    save(apply(match, ev));
    setExtra('none');
    setWicket(false);
    feelBall(e);
  };

  const confirm = (title: string, body: string, yes: string, run: () => void) =>
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: yes, style: 'destructive', onPress: run },
    ]);

  if (match === undefined) return <Screen key="wait">{null}</Screen>;
  // Different keys, so starting a match opens the scorer at the top, not where setup was scrolled to.
  if (!match || !view)
    return (
      <Screen key="setup">
        {/* Mine first (his ask, 16 Dec 2026: "Put them in one screen and have a button to score another"): your matches, then the button, then setup. */}
        <YourMatches current={null} onOpen={(id) => void openKept(id)} reload={shelfTick} onCount={setKeptCount} />
        <YourScores kind="cricket" />
        {(keptCount || hasScores) && !starting ? <Button label="Score a new match" onPress={() => router.push({ pathname: '/tools/cricket-scorer', params: { fresh: '1' } })} /> : <Setup onStart={save} />}
      </Screen>
    );

  const cur = view.current;
  const need = view.needs[0] ?? null;
  const live = view.status === 'live';
  const link = liveLink.state.kind === 'on' ? liveLinkUrl(liveLink.state.link.code) : undefined;
  const shareScore = () => Share.share({ message: shareText(view, { link }) }).catch(() => {});
  const overs = (n: number) => `${n} ${n === 1 ? 'over' : 'overs'}`;
  const last = match.events[match.events.length - 1];
  const undoLabel = !last ? 'Undo' : last.type === 'ball' ? `Undo last ball (${ballWords(last)})` : view.lastAction ? `Undo: ${view.lastAction}` : 'Undo';

  return (
    <Screen key="match">
      {resumed ? <ResumedNote text={resumed} /> : null}
      <Card style={styles.center}>
        <ThemedText type="small" themeColor="textSecondary">
          {view.setup.teamA} vs {view.setup.teamB} · {overs(view.setup.overs)}
        </ThemedText>
        <ThemedText style={styles.score}>
          {cur.battingName} {cur.score}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {cur.overs} of {overs(view.setup.overs)}
          {cur.crr != null ? ` · RR ${cur.crr.toFixed(2)}` : ''}
          {view.chase?.rrr != null ? ` · Req ${view.chase.rrr.toFixed(2)}` : ''}
        </ThemedText>
        <ThemedText type="smallBold" style={{ color: view.result ? theme.primary : theme.text, textAlign: 'center' }}>
          {view.result ? view.result.text : (view.chase?.text ?? (view.innings.length > 1 ? `${view.innings[0].battingName} ${view.innings[0].score}` : ''))}
        </ThemedText>
        {view.freeHit && live ? <ThemedText style={{ color: theme.danger, fontWeight: 700 }}>Free hit</ThemedText> : null}
        {view.onHatTrick && live ? <ThemedText style={{ color: theme.danger, fontWeight: 700 }}>On a hat-trick</ThemedText> : null}
      </Card>

      {live && beforeFirstBall(match) ? (
        <Pressable
          onPress={() => setChangingFirst(true)}
          accessibilityRole="button"
          accessibilityLabel={`${cur.battingName} bat first. Change who bats first`}
          style={[styles.firstRow, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="smallBold" style={styles.flex}>
            {cur.battingName} bat first
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            Change
          </ThemedText>
        </Pressable>
      ) : null}
      {changingFirst ? (
        <BatFirstSheet
          teamA={view.setup.teamA}
          teamB={view.setup.teamB}
          current={match.setup.battingFirst === 'b' ? 'b' : 'a'}
          onPick={(side) => {
            setChangingFirst(false);
            if (side !== (match.setup.battingFirst === 'b' ? 'b' : 'a') && beforeFirstBall(match)) {
              save(flipBattingFirst(match));
              haptic.tap();
            }
          }}
          onClose={() => setChangingFirst(false)}
        />
      ) : null}

      {live && view.inningsBreak && view.chase ? (
        <Card style={styles.center}>
          <ThemedText type="smallBold">Innings break</ThemedText>
          <ThemedText style={styles.breakLine}>
            {cur.battingName} need {view.chase.target} off {view.chase.ballsLeft} {view.chase.ballsLeft === 1 ? 'ball' : 'balls'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
            Pick the openers and bowler below to start the chase.
          </ThemedText>
          <Button label="Share the target" variant="secondary" onPress={shareScore} />
        </Card>
      ) : null}

      {live && (cur.striker || cur.bowler) ? (
        <Card>
          {[cur.striker, cur.nonStriker]
            .filter((b) => b !== null)
            .map((b) => (
              <Row key={b!.id} cells={[`${b!.name}${b!.onStrike ? '*' : ''}`, `${b!.runs} (${b!.balls})`]} bold={b!.onStrike} />
            ))}
          {cur.bowler ? <Row cells={[cur.bowler.name, `${cur.bowler.overs}-${cur.bowler.maidens}-${cur.bowler.runs}-${cur.bowler.wickets}`]} dim /> : null}
          {cur.thisOver ? <Chips balls={cur.thisOver.balls} /> : null}
        </Card>
      ) : null}

      {warning && live ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {warning}
        </ThemedText>
      ) : null}
      {view.retireDue.length && live ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          Due to retire: {view.retireDue.join(', ')}
        </ThemedText>
      ) : null}

      {live && need ? <Picker key={`${need}-${match.events.length}`} match={match} view={view} need={need} onEvent={send} /> : null}

      {live && view.ready && !wicket ? (
        <>
          <Segmented options={EXTRAS} value={extra} onChange={setExtra} />
          <View style={styles.pad}>
            {[0, 1, 2, 3, 4, 6].map((r) => (
              <Pressable
                key={r}
                onPress={() => send(ballOf(extra, r))}
                accessibilityRole="button"
                accessibilityLabel={`${r} ${r === 1 ? 'run' : 'runs'}${extra !== 'none' ? `, ${extra}` : ''}`}
                style={({ pressed }) => [styles.runBtn, { backgroundColor: r === 4 || r === 6 ? theme.primary : theme.backgroundSelected }, pressed && styles.pressed]}>
                <Text style={[styles.runText, { color: r === 4 || r === 6 ? '#fff' : theme.text }]}>{r === 0 && extra === 'none' ? '•' : r}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Button label="5" variant="secondary" onPress={() => send(ballOf(extra, 5))} />
            {/* The biggest moment of a ball: red, as in the umpire counter and scoreboards, never the same teal as 4 and 6. */}
            <Pressable onPress={() => setWicket(true)} accessibilityRole="button" accessibilityLabel="Wicket" style={({ pressed }) => [styles.wicketBtn, pressed && styles.pressed]}>
              <Text style={styles.wicketText}>Wicket</Text>
            </Pressable>
          </View>
          {extra !== 'none' ? (
            <ThemedText type="small" themeColor="textSecondary">
              {extra === 'wide' ? 'Tap the runs taken on the wide (0 if none). The penalty is added.' : extra === 'noBall' ? 'Tap the runs off the bat (0 if none). The penalty is added.' : 'Tap the runs taken.'}
            </ThemedText>
          ) : null}
        </>
      ) : null}
      {live && view.ready && wicket ? <WicketPanel view={view} extra={extra} onBall={send} onClose={() => setWicket(false)} /> : null}

      <View style={styles.row}>
        <Button label={undoLabel} variant="secondary" onPress={() => save(undo(match))} disabled={!match.events.length} />
      </View>
      {live ? (
        <View style={styles.row}>
          <Button label="Swap strike" variant="secondary" onPress={() => send({ type: 'swapStrike' })} disabled={!cur.striker || !cur.nonStriker} />
          <Button label="End innings" variant="secondary" onPress={() => confirm('End this innings?', `${cur.battingName} stop at ${cur.score}.`, 'End innings', () => send({ type: 'endInnings', reason: 'declared' }))} />
        </View>
      ) : null}
      <View style={styles.row}>
        <Button label="Share score" variant="secondary" onPress={shareScore} />
        {live ? <Button label="Abandon" variant="secondary" onPress={() => confirm('Abandon the match?', 'It ends with no result.', 'Abandon', () => send({ type: 'endInnings', reason: 'abandoned' }))} /> : null}
      </View>

      {tLink ? (
        <Card>
          <ThemedText type="smallBold">
            {tLink.title} of {tLink.tournamentName}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
            {tLink.linked ? 'Linked: the tournament page shows this score, and the result goes on the table when the match ends.' : (tNote ?? 'Linking this match to the tournament…')}
          </ThemedText>
          <Button label="Open the tournament" variant="secondary" onPress={() => router.push({ pathname: '/tournament/[code]', params: { code: tLink.code } })} />
        </Card>
      ) : null}
      <LivePanel live={liveLink} signedInAs={signedInAs} what="Send every ball to a link anyone can follow." />

      {/* The full scorecard, folded away so the scoring stays in front (the site owner, 16 Dec 2026: drop downs for anything big). */}
      <Drop
        title="Full scorecard"
        summary={
          view.innings
            .filter((i) => i.legalBalls > 0)
            .map((i) => `${i.battingName} ${i.score}`)
            .join(' · ') || 'Batting and bowling'
        }>
        {[...view.innings].reverse().map((i) => (
          <InningsCard key={i.index} inn={i} plain />
        ))}
      </Drop>

      {/* At the very bottom, away from the scoring buttons. */}
      <View style={styles.row}>
        <Button
          label="Start a new match"
          variant="secondary"
          onPress={() =>
            liveLink.state.kind === 'on' && !liveLink.state.synced
              ? confirm(
                  'Some balls are not online yet',
                  'The live link has not got the latest balls (no internet?). This match stays in Your matches, and they are sent when you open it again with a connection.',
                  'Start a new match',
                  () => void putAway(),
                )
              : void putAway()
          }
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {liveLink.state.kind === 'on' ? `This match stays in Your matches. ${WHERE_SAVED.online}.` : `This match stays in Your matches. ${WHERE_SAVED.phone}.`}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wicketBtn: { flex: 1, minHeight: 50, borderRadius: 999, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center' },
  wicketText: { color: '#fff', fontSize: 16, fontWeight: 800 },
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: Spacing.one },
  score: { fontSize: 48, lineHeight: 56, fontWeight: 800, textAlign: 'center' },
  breakLine: { fontSize: 22, lineHeight: 28, fontWeight: 800, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.three },
  sheetTitle: { textAlign: 'center' },
  batBtn: { minHeight: 76, borderRadius: Radius.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.three },
  batBtnText: { fontSize: 22, fontWeight: 800 },
  batBtnSub: { fontSize: 13, fontWeight: 600, marginTop: 2 },
  firstRow: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.card, paddingHorizontal: Spacing.three, minHeight: 48 },
  wkChip: { borderRadius: Radius.pill, paddingHorizontal: 18, paddingVertical: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pickBig: { width: '48%', flexGrow: 1, minHeight: 68, borderRadius: Radius.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  pickBigText: { fontSize: 18, fontWeight: 800 },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  pick: { borderRadius: Radius.card, paddingHorizontal: 14, paddingVertical: 10 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  addBtn: { width: 90, flexDirection: 'row' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  runBtn: { width: '31.5%', height: 72, borderRadius: Radius.card, alignItems: 'center', justifyContent: 'center' },
  runText: { fontSize: 28, fontWeight: 800 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
});
