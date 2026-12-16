import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useHome, YourTournaments } from '@/components/yours-box';
import { KindPicker, useLastKind } from '@/components/kind-picker';
import { Text } from '@/components/app-text';

import { Button } from '@/components/button';
import { HoldButton } from '@/components/hold-button';
import { Card } from '@/components/card';
import { Segmented, TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { Loading } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { addDaysIST, todayIST } from '@/lib/games';
import { createTournament, draftFromText, keepTournament, newSecret, searchVenues, tournamentError, tournamentsReady } from '@/lib/tournamentHost';
import { ASSIST_COPY, ASSIST_TEXT_MAX, ASSIST_TEXT_MIN, assistOffers, assistPreview, didOf, withOffer, type AssistField } from '@/shared/tournament/assist';
import { AWARD_KEYS, AWARDS_COPY, AWARDS_DEFAULT, awardTitle, type AwardKey } from '@/shared/tournament/awards';
import { draftSettings, SIGN_IN_COPY, type Draft } from '@/shared/tournament/draft';
import { eachChoices, fixtureCount, makeFixtures } from '@/shared/tournament/fixtures';
import { whenLabel } from '@/shared/tournament/format';
import { readCreate, readShort, teamRange } from '@/shared/tournament/payload';
import { EACH_LABEL, eachNote, eachSays, leagueEach, pickEach, PLAYOFF_COPY, planSummary, playoffChoices, SERIES_MATCHES, TRI_FINAL_DEFAULT, TRI_FINAL_LABEL, TRI_FINAL_SAYS, TRI_MATCHES } from '@/shared/tournament/plan';
import { act, readAuction } from '@/lib/auctionApi';
import { deskSecret } from '@/lib/auctionStore';
import { AUCTION_CODE_RE } from '@/shared/auction/types';
import { DEFAULT_TOURNAMENT_POINTS, MAX_TEAMS, NAME_MAX, SHORT_MAX, TEAM_MAX, type Legs, type Playoffs, type Points, type Venue } from '@/shared/tournament/types';

/**
 * Setting up a live tournament (website /tournament/new,
 * components/tournament/TournamentCreate.tsx): the setup helper ("describe
 * it"), then name, format, teams, matches, overs, awards and, folded away,
 * the venue, the dates and the points; Public or Private. The fixtures are
 * made on the phone with the website's own code (shared/tournament/
 * fixtures.ts) and can all be changed later. Creating takes a sign-in.
 */

type Kind = Draft['kind'];
const KINDS: { value: Kind; label: string; blurb: string }[] = [
  { value: 'league', label: 'League', blurb: 'Everyone plays everyone; top of the table wins.' },
  { value: 'playoffs', label: 'League + playoffs', blurb: 'Then semi-finals, IPL-style playoffs or a final.' },
  { value: 'bilateral', label: 'Bilateral series', blurb: 'Two teams, a few matches.' },
  { value: 'tri', label: 'Tri-series', blurb: 'Three teams, a table, then a final for the top two.' },
];
const OVERS = [5, 6, 8, 10, 20];
const PLACEHOLDERS = ['Titans', 'Strikers', 'Royals', 'Kings', 'Blasters', 'Warriors', 'Chargers', 'Mavericks'];
const DAYS_AHEAD = 60;

type TeamRow = { name: string; short: string };

function teamsFor(kind: Kind, prev: TeamRow[]): TeamRow[] {
  const [lo, hi] = teamRange(kind === 'playoffs' ? 'league' : kind);
  const want = kind === 'playoffs' ? Math.max(4, Math.min(hi, prev.length)) : Math.max(lo, Math.min(hi, prev.length));
  const next = prev.slice(0, want);
  while (next.length < want) next.push({ name: '', short: '' });
  return next;
}

const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function NewTournamentScreen() {
  const theme = useTheme();
  const session = useSession();
  const today = todayIST();
  const [ready, setReady] = useState<boolean | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('playoffs');
  const [legs, setLegs] = useState<Legs>(1);
  const [each, setEach] = useState<number | null>(null);
  const [playoffs, setPlayoffs] = useState<Exclude<Playoffs, 'none'>>('semis');
  const [triFinal, setTriFinal] = useState<boolean>(TRI_FINAL_DEFAULT);
  const [awards, setAwards] = useState<AwardKey[]>([...AWARDS_DEFAULT]);
  const [cricket, setCricket] = useLastKind(null);
  const [series, setSeries] = useState(3);
  const [teams, setTeams] = useState<TeamRow[]>(() =>
    teamsFor(
      'playoffs',
      Array.from({ length: 5 }, () => ({ name: '', short: '' })),
    ),
  );
  const [overs, setOvers] = useState(6);
  const [points, setPoints] = useState<Points>(DEFAULT_TOURNAMENT_POINTS);
  const [venue, setVenue] = useState<Venue | null>(null);
  const [listed, setListed] = useState(true);
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [more, setMore] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  // Mine first (his ask, 16 Dec 2026: "show my tournaments first below that Start a new tournament button and then the rest"):
  // with tournaments of your own, the form waits behind Start a new tournament.
  const home = useHome();
  const hasMine = !!home && home.tournaments.length + (home.playedIn?.length ?? 0) > 0;
  // Start a new tournament opens the form as its own screen (his ask, 16 Dec 2026: "i want it to be next").
  const [error, setError] = useState<string | null>(null);
  // From an auction's desk ("Start a tournament with these teams", the website's /tournament/new?auction=<code>):
  // the auction's name and teams fill the form, and the new tournament is linked to the auction once it is made.
  const { auction: fromAuction, form: formParam } = useLocalSearchParams<{ auction?: string; form?: string }>();
  const [auctionName, setAuctionName] = useState<string | null>(null);
  useEffect(() => {
    if (typeof fromAuction !== 'string' || !AUCTION_CODE_RE.test(fromAuction)) return;
    let on = true;
    void readAuction(fromAuction).then((a) => {
      if (!on || !a || a === 'gone') return;
      const names = a.teams.map((x) => ({ name: x.name.slice(0, TEAM_MAX), short: (x.short ?? '').slice(0, SHORT_MAX) }));
      const k: Kind = names.length === 2 ? 'bilateral' : names.length === 3 ? 'tri' : 'playoffs';
      setAuctionName(a.name);
      setName(a.name.slice(0, NAME_MAX));
      setKind(k);
      setTeams(teamsFor(k, names));
    });
    return () => {
      on = false;
    };
  }, [fromAuction]);

  useEffect(() => {
    let on = true;
    void tournamentsReady().then((r) => on && setReady(r));
    return () => {
      on = false;
    };
  }, []);

  const form = (): Draft => ({ name, kind, legs, ...(each !== null ? { each } : {}), playoffs, triFinal, series, teams, overs, points, venue, starts, ends, listed, awards, cricket });
  const applyForm = (d: Draft) => {
    setName(d.name);
    setKind(d.kind);
    setLegs(d.legs);
    setEach(d.each ?? null);
    setPlayoffs(d.playoffs);
    setTriFinal(d.triFinal);
    if (d.awards) setAwards(d.awards);
    if (d.cricket !== undefined) setCricket(d.cricket);
    setSeries(d.series);
    setTeams(d.teams);
    setOvers(d.overs);
    setPoints(d.points);
    setVenue(d.venue);
    setListed(d.listed !== false);
    setStarts(d.starts);
    setEnds(d.ends);
  };

  const pick = (k: Kind) => {
    setKind(k);
    setTeams((prev) => teamsFor(k, prev));
    if (k === 'playoffs' && teams.length < 4) setPlayoffs('semis');
    if ((k === 'tri') !== (kind === 'tri')) setLegs(1);
  };

  const settings = useMemo(
    () => draftSettings({ name: '', kind, legs, ...(each !== null ? { each } : {}), playoffs, triFinal, series, teams, overs, points, venue, starts, ends, listed, awards, cricket }),
    [kind, legs, each, series, playoffs, triFinal, overs, points, venue, starts, ends, listed, awards, teams, cricket],
  );
  const counts = fixtureCount(settings, teams.length);
  const oversShown = OVERS.includes(overs) ? OVERS : [...OVERS, overs].sort((a, b) => a - b);
  const [, maxTeams] = teamRange(settings.format);
  const fixed = kind === 'bilateral' || kind === 'tri';

  const submit = async () => {
    setError(null);
    const secret = newSecret();
    const body = {
      secret,
      name: name.trim(),
      settings,
      teams: teams.map((t) => ({ name: t.name.trim(), short: readShort(t.short) })),
      fixtures: makeFixtures(
        settings,
        teams.map((_, i) => i + 1),
      ),
    };
    const checked = readCreate(body);
    if ('error' in checked) return setError(tournamentError('bad', checked.field));
    if (!session && !(await askSignIn())) return;
    setBusy(true);
    const r = await createTournament(body);
    setBusy(false);
    if (!r.ok) return setError(tournamentError(r.status === 401 ? 'login' : r.error, r.field));
    const { code } = r.body;
    await keepTournament(code, { secret, name: checked.ok.name, at: Date.now(), ...(r.body.kept && session ? { acct: session.user.id } : {}) });
    // Made from an auction this phone runs: link the auction to it (the auction's op link), as the website does.
    if (typeof fromAuction === 'string' && AUCTION_CODE_RE.test(fromAuction)) {
      const desk = await deskSecret(fromAuction);
      if (desk) await act(fromAuction, desk, { op: 'link', tournament: code }).catch(() => null);
    }
    router.replace({ pathname: '/tournament/[code]', params: { code, new: '1' } });
  };

  if (ready === undefined) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Host a tournament' }} />
        <Loading />
      </Screen>
    );
  }
  if (ready === false) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Host a tournament' }} />
        <Card>
          <ThemedText type="smallBold">Coming soon</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Live tournaments are almost here on TapTurf. Until then, the scorer and the auction tools work as always.
          </ThemedText>
        </Card>
      </Screen>
    );
  }

  const num = (k: keyof Points) => (v: string) => setPoints({ ...points, [k]: v === '' ? 0 : Math.max(0, Math.min(99, Number(v.replace(/\D/g, '')) || 0)) });
  const chip = (on: boolean) => [styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }];
  const chipText = (on: boolean) => [styles.chipText, { color: on ? '#fff' : theme.text }];

  return (
    <Screen>
      <Stack.Screen options={{ title: formParam === '1' ? 'New tournament' : 'Host a tournament' }} />
      {auctionName ? (
        <Card>
          <ThemedText type="smallBold">From the auction {auctionName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Its teams are filled in. Once you create the tournament, the auction is linked to it and its squads show there.
          </ThemedText>
        </Card>
      ) : null}
      <YourTournaments />
      {hasMine && !auctionName && formParam !== '1' ? (
        <View style={styles.gap}>
          <Button label="Start a new tournament" onPress={() => router.push({ pathname: '/tournament/new', params: { form: '1' } })} />
          <Button label="See other tournaments" variant="secondary" onPress={() => router.push({ pathname: '/live', params: { tab: 'tournaments' } })} />
        </View>
      ) : (
        <>
          <Assist
            form={form()}
            userId={session?.user.id ?? null}
            onApply={(d) => {
              if (d.starts !== starts || d.ends !== ends || JSON.stringify(d.points) !== JSON.stringify(points)) setMore(true);
              setError(null);
              applyForm(d);
            }}
            onBusy={setReading}
            disabled={busy}
          />

          <View style={[styles.gap, reading ? styles.held : null]} pointerEvents={reading ? 'none' : 'auto'}>
            <TextField label="Tournament name" value={name} onChangeText={setName} maxLength={60} placeholder="Sunday Box League" />

            <ThemedText type="smallBold">Format</ThemedText>
            <View style={styles.grid}>
              {KINDS.map((k) => {
                const on = kind === k.value;
                return (
                  <Pressable
                    key={k.value}
                    onPress={() => pick(k.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.kind, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.backgroundSelected : theme.background }]}>
                    <ThemedText type="smallBold">{k.label}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {k.blurb}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <Choices
              kind={kind}
              teams={teams.length}
              legs={legs}
              onLegs={setLegs}
              each={leagueEach(teams.length, each, legs).each}
              onEach={(n) => {
                const p = pickEach(teams.length, n);
                setEach(p.each);
                setLegs(p.legs);
              }}
              series={series}
              onSeries={setSeries}
              playoffs={kind === 'playoffs' ? (teams.length < 4 ? 'final' : playoffs) : null}
              onPlayoffs={(v) => v !== 'none' && setPlayoffs(v)}
              triFinal={triFinal}
              onTriFinal={setTriFinal}
            />

            <View style={styles.between}>
              <ThemedText type="smallBold">Teams</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {teams.length}
                {fixed ? '' : ` of ${maxTeams}`}
              </ThemedText>
            </View>
            {teams.map((t, i) => (
              <View key={i} style={styles.teamRow}>
                <Text style={[styles.teamNo, { color: theme.textSecondary }]}>{i + 1}</Text>
                <TextInput
                  value={t.name}
                  onChangeText={(s) => setTeams(teams.map((x, j) => (j === i ? { ...x, name: s } : x)))}
                  placeholder={PLACEHOLDERS[i] ?? `Team ${i + 1}`}
                  placeholderTextColor={theme.textSecondary}
                  maxLength={30}
                  accessibilityLabel={`Team ${i + 1} name`}
                  style={[styles.input, styles.flex, styles.minW, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                />
                <TextInput
                  value={t.short}
                  onChangeText={(s) =>
                    setTeams(
                      teams.map((x, j) =>
                        j === i
                          ? {
                              ...x,
                              short: s
                                .toUpperCase()
                                .replace(/[^A-Z0-9]/g, '')
                                .slice(0, 4),
                            }
                          : x,
                      ),
                    )
                  }
                  placeholder="Code"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="characters"
                  accessibilityLabel={`Team ${i + 1} short code, optional`}
                  style={[styles.input, styles.code, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                />
                {!fixed && teams.length > 3 ? (
                  <Pressable onPress={() => setTeams(teams.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove team ${i + 1}`} style={styles.remove}>
                    <Text style={{ color: theme.danger, fontSize: 18 }}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {!fixed && teams.length < Math.min(MAX_TEAMS, maxTeams) ? (
              <Pressable onPress={() => setTeams([...teams, { name: '', short: '' }])} accessibilityRole="button" style={styles.add}>
                <ThemedText type="smallBold" style={{ color: theme.link }}>
                  ＋ Add a team
                </ThemedText>
              </Pressable>
            ) : null}

            <ThemedText type="smallBold">Overs a side</ThemedText>
            <View style={styles.wrapRow}>
              {oversShown.map((n) => (
                <Pressable key={n} onPress={() => setOvers(n)} accessibilityRole="radio" accessibilityState={{ selected: overs === n }} accessibilityLabel={`${n} overs`} style={[styles.numBtn, ...chip(overs === n)]}>
                  <Text style={[styles.numText, ...chipText(overs === n)]}>{n}</Text>
                </Pressable>
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              The live scorer starts with these; a side bowled out counts the full overs for NRR.
            </ThemedText>

            <KindPicker value={cricket} onChange={setCricket} note="Every match takes it, and players' stats are kept apart by type. You can skip it." />

            <ThemedText type="smallBold">{AWARDS_COPY.heading}</ThemedText>
            <View style={styles.wrapRow}>
              {AWARD_KEYS.map((k) => {
                const on = awards.includes(k);
                return (
                  <Pressable key={k} onPress={() => setAwards(AWARD_KEYS.filter((x) => (x === k ? !on : awards.includes(x))))} accessibilityRole="switch" accessibilityState={{ checked: on }} style={chip(on)}>
                    <Text style={chipText(on)}>
                      {on ? '✓ ' : ''}
                      {awardTitle(k, settings.format)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {AWARDS_COPY.setup}
            </ThemedText>

            <Card onPress={() => setMore((v) => !v)} accessibilityLabel="Venue, dates and points">
              <View style={styles.between}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">Venue, dates and points</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {[venue?.name, whenLabel({ format: settings.format, starts: starts || null, ends: settings.ends }), `win ${points.win}, tie ${points.tie}, no result ${points.nr}`].filter(Boolean).join(' · ')}
                  </ThemedText>
                </View>
                <ThemedText themeColor="textSecondary">{more ? '▴' : '▾'}</ThemedText>
              </View>
            </Card>
            {more ? (
              <View style={styles.gap}>
                <VenuePick value={venue} onChange={setVenue} />
                <ThemedText type="smallBold">{kind === 'tri' ? 'Date' : 'Starts'}</ThemedText>
                <DayChips
                  today={today}
                  value={starts}
                  onChange={(d) => {
                    setStarts(d);
                    if (ends && d && ends < d) setEnds('');
                  }}
                />
                {kind !== 'tri' ? (
                  <>
                    <ThemedText type="smallBold">Ends</ThemedText>
                    <DayChips today={starts || today} value={ends} onChange={setEnds} />
                  </>
                ) : null}
                <ThemedText type="smallBold">Points</ThemedText>
                <View style={styles.pointsRow}>
                  {(['win', 'tie', 'nr', 'loss'] as const).map((k) => (
                    <View key={k} style={styles.flex}>
                      <TextField label={k === 'nr' ? 'No result' : k[0].toUpperCase() + k.slice(1)} value={String(points[k])} onChangeText={num(k)} keyboardType="number-pad" maxLength={2} />
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <ThemedText type="smallBold">Who can see it</ThemedText>
            <Segmented
              options={[
                { value: 'public', label: 'Public' },
                { value: 'private', label: 'Private' },
              ]}
              value={listed ? 'public' : 'private'}
              onChange={(v) => setListed(v === 'public')}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {listed ? 'Shown on the Live page for anyone to follow.' : 'Only people with the link can see it.'}
            </ThemedText>

            <Card>
              <ThemedText type="smallBold">{planSummary(settings, teams.length)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {counts.league + counts.playoffs} matches made for you. Change, move or add any of them later.
              </ThemedText>
            </Card>

            {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}
            {session ? (
              <HoldButton label="Create and get the link" onConfirm={() => void submit()} disabled={busy} loading={busy} hint="Press and hold to create the tournament" />
            ) : (
              <Button label={busy ? 'Creating...' : SIGN_IN_COPY.button} onPress={() => void submit()} disabled={busy} loading={busy} />
            )}
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {session ? SIGN_IN_COPY.kept : SIGN_IN_COPY.why}
            </ThemedText>
          </View>
        </>
      )}
    </Screen>
  );
}

/** What decides the fixtures (website FixtureChoices): a series' length; a tri-series' rounds and final; a league's matches per team and playoffs. */
function Choices({
  kind,
  teams,
  legs,
  onLegs,
  each,
  onEach,
  series,
  onSeries,
  playoffs,
  onPlayoffs,
  triFinal,
  onTriFinal,
}: {
  kind: Kind;
  teams: number;
  legs: Legs;
  onLegs: (n: Legs) => void;
  each: number;
  onEach: (n: number) => void;
  series: number;
  onSeries: (n: number) => void;
  playoffs: Playoffs | null;
  onPlayoffs: (p: Playoffs) => void;
  triFinal: boolean;
  onTriFinal: (on: boolean) => void;
}) {
  const theme = useTheme();
  const box = (on: boolean) => [styles.numBtn, styles.flex, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }];
  const txt = (on: boolean) => [styles.numText, { color: on ? '#fff' : theme.text }];

  if (kind === 'bilateral') {
    const lengths = SERIES_MATCHES.includes(series) ? SERIES_MATCHES : [...SERIES_MATCHES, series].sort((a, b) => a - b);
    return (
      <View style={styles.gap}>
        <ThemedText type="smallBold">Matches in the series</ThemedText>
        <View style={styles.row}>
          {lengths.map((n) => (
            <Pressable key={n} onPress={() => onSeries(n)} accessibilityRole="radio" accessibilityState={{ selected: series === n }} style={box(series === n)}>
              <Text style={txt(series === n)}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  if (kind === 'tri') {
    const picked = TRI_MATCHES.find((x) => x.legs === legs) ?? TRI_MATCHES[0];
    return (
      <View style={styles.gap}>
        <ThemedText type="smallBold">{EACH_LABEL}</ThemedText>
        <View style={styles.row}>
          {TRI_MATCHES.map((x) => (
            <Pressable
              key={x.legs}
              onPress={() => onLegs(x.legs)}
              accessibilityRole="radio"
              accessibilityState={{ selected: picked.legs === x.legs }}
              accessibilityLabel={`${x.each} matches per team`}
              style={box(picked.legs === x.legs)}>
              <Text style={txt(picked.legs === x.legs)}>{x.each}</Text>
            </Pressable>
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {picked.says} {picked.matches} league matches.
        </ThemedText>
        <ThemedText type="smallBold">{TRI_FINAL_LABEL}</ThemedText>
        <Segmented
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          value={triFinal ? 'yes' : 'no'}
          onChange={(v) => onTriFinal(v === 'yes')}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {triFinal ? TRI_FINAL_SAYS.yes : TRI_FINAL_SAYS.no}
        </ThemedText>
      </View>
    );
  }
  const offered = playoffs === null ? [] : playoffChoices(teams, false);
  const shown = playoffs !== null && offered.includes(playoffs) ? playoffs : (offered[0] ?? null);
  const numbers = eachChoices(teams);
  const at = numbers.indexOf(each);
  const full = teams - 1;
  const note = eachNote(teams);
  const quick = (on: boolean) => [styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }];
  return (
    <View style={styles.gap}>
      <ThemedText type="smallBold">{EACH_LABEL}</ThemedText>
      <View style={styles.row}>
        <Pressable
          disabled={at <= 0}
          onPress={() => onEach(numbers[at - 1])}
          accessibilityRole="button"
          accessibilityLabel="One fewer match per team"
          style={[styles.numBtn, styles.step, { borderColor: theme.border, opacity: at <= 0 ? 0.35 : 1 }]}>
          <Text style={[styles.numText, { color: theme.text }]}>−</Text>
        </Pressable>
        <View style={[styles.numBtn, styles.flex, { borderColor: theme.border, backgroundColor: theme.backgroundSelected }]}>
          <Text style={[styles.numText, { color: theme.text, fontSize: 20 }]}>{each}</Text>
        </View>
        <Pressable
          disabled={at < 0 || at >= numbers.length - 1}
          onPress={() => onEach(numbers[at + 1])}
          accessibilityRole="button"
          accessibilityLabel="One more match per team"
          style={[styles.numBtn, styles.step, { borderColor: theme.border, opacity: at < 0 || at >= numbers.length - 1 ? 0.35 : 1 }]}>
          <Text style={[styles.numText, { color: theme.text }]}>+</Text>
        </Pressable>
      </View>
      <View style={styles.wrapRow}>
        <Pressable onPress={() => onEach(full)} style={quick(each === full)} accessibilityRole="button">
          <Text style={[styles.chipText, { color: each === full ? '#fff' : theme.text }]}>Everyone once ({full})</Text>
        </Pressable>
        {numbers.includes(2 * full) ? (
          <Pressable onPress={() => onEach(2 * full)} style={quick(each === 2 * full)} accessibilityRole="button">
            <Text style={[styles.chipText, { color: each === 2 * full ? '#fff' : theme.text }]}>Home and away ({2 * full})</Text>
          </Pressable>
        ) : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {eachSays(teams, each)}
        {note && each !== full && each !== 2 * full ? ` ${note}` : ''}
      </ThemedText>
      {shown ? (
        <>
          <ThemedText type="smallBold">After the league</ThemedText>
          <View style={styles.row}>
            {offered.map((p) => (
              <Pressable key={p} onPress={() => onPlayoffs(p)} accessibilityRole="radio" accessibilityState={{ selected: shown === p }} style={[...box(shown === p), styles.poBtn]}>
                <Text style={[styles.chipText, { color: shown === p ? '#fff' : theme.text, textAlign: 'center' }]}>{PLAYOFF_COPY[p].label}</Text>
              </Pressable>
            ))}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {PLAYOFF_COPY[shown].says}
          </ThemedText>
        </>
      ) : null}
    </View>
  );
}

/** "Describe it, and it is set up" (website TournamentAssist): the message is read onto the form by POST /api/tournament/draft; nothing is created. */
function Assist({ form, userId, onApply, onBusy, disabled }: { form: Draft; userId: string | null; onApply: (d: Draft) => void; onBusy: (b: boolean) => void; disabled: boolean }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<{ said: AssistField[]; notes: string[]; before: Draft; settledBefore: AssistField[]; after: string } | null>(null);
  const [settled, setSettled] = useState<AssistField[]>([]);
  const [example, setExample] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setExample((i) => (i + 1) % ASSIST_COPY.examples.length), 4000);
    return () => clearInterval(t);
  }, []);

  const run = async () => {
    const v = text.replace(/\s+/g, ' ').trim();
    if (v.length < ASSIST_TEXT_MIN || busy || disabled) return;
    let uid = userId;
    if (!uid) {
      if (!(await askSignIn())) return;
      setError('Signed in. Tap "Set it up" again.');
      return;
    }
    setBusy(true);
    onBusy(true);
    setError(null);
    const r = await draftFromText(v, form, uid);
    setBusy(false);
    onBusy(false);
    if (!r.ok) {
      setError(r.status === 401 ? ASSIST_COPY.signInWhy : r.status === 429 ? ASSIST_COPY.busy : r.status === 503 ? ASSIST_COPY.off : ASSIST_COPY.failed);
      return;
    }
    const out = r.body;
    if (!out || !out.form) return setError(ASSIST_COPY.failed);
    setLast({ said: out.said, notes: out.notes, before: form, settledBefore: settled, after: JSON.stringify(out.form) });
    const league = (k: Kind) => (k === 'playoffs' ? 'league' : k);
    setSettled(league(out.form.kind) === league(form.kind) ? [...new Set([...settled, ...out.said])] : out.said);
    onApply(out.form);
    setText('');
    uid = null;
  };

  const preview = last ? assistPreview(form) : null;
  const did = last ? didOf(last.before, form, last.said) : [];
  const offers = last ? assistOffers(form, settled) : [];
  const untouched = !!last && JSON.stringify(form) === last.after;
  const chip = (on: boolean) => [styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }];

  return (
    <Card>
      <ThemedText type="smallBold">{ASSIST_COPY.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {last ? ASSIST_COPY.again : ASSIST_COPY.hint}
      </ThemedText>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={ASSIST_TEXT_MAX}
        placeholder={ASSIST_COPY.examples[example]}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={ASSIST_COPY.title}
        style={[styles.input, styles.assistBox, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
      <Button label={busy ? 'Working on it...' : ASSIST_COPY.button} onPress={() => void run()} disabled={busy || disabled || text.trim().length < ASSIST_TEXT_MIN} loading={busy} variant="secondary" />
      {busy ? <ActivityIndicator color={theme.link} /> : null}
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
      {last && preview ? (
        <View style={[styles.assistOut, { backgroundColor: theme.backgroundSelected }]}>
          {did.length ? (
            <>
              <Text style={[styles.kicker, { color: theme.textSecondary }]}>{ASSIST_COPY.did.toUpperCase()}</Text>
              <View style={styles.wrapRow}>
                {did.map((d) => (
                  <View key={d} style={[styles.chip, styles.maxW, { borderColor: theme.border, backgroundColor: theme.background }]}>
                    <Text style={[styles.chipText, { color: theme.text }]}>✓ {d}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : last.notes.length === 0 ? (
            <ThemedText type="small">{ASSIST_COPY.nothing}</ThemedText>
          ) : null}
          {last.notes.map((n) => (
            <ThemedText key={n} type="small" themeColor="textSecondary">
              {n}
            </ThemedText>
          ))}
          <View style={[styles.previewBox, { borderColor: theme.border, backgroundColor: theme.background }]}>
            <ThemedText type="smallBold">{preview.summary}</ThemedText>
            {preview.opens.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                Starts with {preview.opens.join(', ')}
                {preview.more > 0 ? `, then ${preview.more} more.` : '.'}
              </ThemedText>
            ) : null}
            {preview.after ? (
              <ThemedText type="small" themeColor="textSecondary">
                {preview.after}
              </ThemedText>
            ) : null}
          </View>
          {offers.length ? <Text style={[styles.kicker, { color: theme.textSecondary }]}>{ASSIST_COPY.pick.toUpperCase()}</Text> : null}
          {offers.map((o) =>
            o.field === 'teams' ? (
              <ThemedText key={o.field} type="small" themeColor="textSecondary">
                {o.label}
              </ThemedText>
            ) : (
              <View key={o.field} style={styles.gapSmall}>
                <ThemedText type="smallBold">{o.label}</ThemedText>
                <View style={styles.wrapRow}>
                  {o.choices.map((c) => (
                    <Pressable
                      key={String(c.value)}
                      disabled={disabled}
                      onPress={() => {
                        const picked = withOffer(form, o.field as 'each' | 'playoffs' | 'overs', c.value, todayIST());
                        setLast({ ...last, after: JSON.stringify(picked) });
                        onApply(picked);
                      }}
                      style={chip(o.value === c.value)}>
                      <Text style={[styles.chipText, { color: o.value === c.value ? '#fff' : theme.text }]}>{c.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ),
          )}
          <View style={styles.between}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              {ASSIST_COPY.check}
            </ThemedText>
            {untouched ? (
              <Pressable
                onPress={() => {
                  onApply(last.before);
                  setSettled(last.settledBefore);
                  setLast(null);
                }}
                style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.background }]}
                accessibilityRole="button">
                <Text style={[styles.chipText, { color: theme.text }]}>{ASSIST_COPY.undo}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/** A TapTurf turf as the venue (website VenuePicker); optional. */
function VenuePick({ value, onChange }: { value: Venue | null; onChange: (v: Venue | null) => void }) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Venue[]>([]);
  useEffect(() => {
    const t = setTimeout(() => {
      void searchVenues(q).then(setHits);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  if (value) {
    return (
      <View style={styles.gapSmall}>
        <ThemedText type="smallBold">Venue</ThemedText>
        <Card>
          <View style={styles.between}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{value.name}</ThemedText>
              {value.area ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {value.area}
                </ThemedText>
              ) : null}
            </View>
            <Pressable onPress={() => onChange(null)} accessibilityRole="button" style={styles.remove}>
              <ThemedText type="smallBold" style={{ color: theme.danger }}>
                Change
              </ThemedText>
            </Pressable>
          </View>
        </Card>
      </View>
    );
  }
  return (
    <View style={styles.gapSmall}>
      <TextField label="Venue (a TapTurf turf, optional)" value={q} onChangeText={setQ} placeholder="Search turfs by name or area" />
      {hits.map((h) => (
        <Card key={h.id} onPress={() => onChange({ id: h.id, slug: h.slug, name: h.name, area: h.area })}>
          <ThemedText type="smallBold">{h.name}</ThemedText>
          {h.area ? (
            <ThemedText type="small" themeColor="textSecondary">
              {h.area}
            </ThemedText>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

function DayChips({ today, value, onChange }: { today: string; value: string; onChange: (d: string) => void }) {
  const theme = useTheme();
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysIST(today, i)), [today]);
  const chip = (on: boolean) => [styles.chip, { borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : theme.background }];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
      <Pressable onPress={() => onChange('')} style={chip(value === '')} accessibilityRole="radio" accessibilityState={{ selected: value === '' }}>
        <Text style={[styles.chipText, { color: value === '' ? '#fff' : theme.text }]}>Not set</Text>
      </Pressable>
      {days.map((d) => (
        <Pressable key={d} onPress={() => onChange(d)} style={chip(value === d)} accessibilityRole="radio" accessibilityState={{ selected: value === d }}>
          <Text style={[styles.chipText, { color: value === d ? '#fff' : theme.text }]}>{dayLabel(d)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.three },
  gapSmall: { gap: Spacing.two },
  held: { opacity: 0.6 },
  flex: { flex: 1 },
  minW: { minWidth: 0 },
  maxW: { maxWidth: '100%' },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: Spacing.two },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  kind: { width: '48%', flexGrow: 1, minHeight: 84, borderWidth: 2, borderRadius: 16, padding: 12, gap: 4 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  teamNo: { width: 22, textAlign: 'right', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16 },
  code: { width: 70, fontWeight: '600', paddingHorizontal: 8 },
  remove: { paddingHorizontal: 8, paddingVertical: 10 },
  add: { minHeight: 44, justifyContent: 'center' },
  numBtn: { height: 48, minWidth: 48, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  numText: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  step: { width: 48 },
  poBtn: { height: undefined, minHeight: 48, paddingVertical: 6 },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '600' },
  pointsRow: { flexDirection: 'row', gap: Spacing.two },
  dayRow: { gap: Spacing.two, paddingRight: Spacing.three },
  assistBox: { minHeight: 70, textAlignVertical: 'top', marginTop: Spacing.two },
  assistOut: { borderRadius: 12, padding: 12, gap: Spacing.two, marginTop: Spacing.two },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  previewBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
});
