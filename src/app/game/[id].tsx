import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { BlockSheet } from '@/components/block-sheet';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FactTiles, GameHero, PlacePanel, SpotsGrid, gameClock, useNow } from '@/components/game-parts';
import { Icon } from '@/components/icons';
import { JoinBar, JoinPanel, useJoin } from '@/components/join-panel';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addToGoogle, addToPhone, gameEvent } from '@/lib/calendar';
import { useSession } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { answerTag, fetchGame, isGameId, myTag, ownTitle, removeUpdate, resolveGameId, skillWords, type GameDetail, type Player } from '@/lib/games';
import { activityLog, activityView, activityWhen } from '@/shared/games/activity';
import { cityLabel } from '@/lib/turfs';
import { updatesList, updateWhen } from '@/shared/games/updates';
import { FillCard, InvitedCard } from '@/components/invites';
import { clockWords, dayWords } from '@/shared/games/when';

const cap = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

/**
 * The game's page: a hero with the turf's photo (or the sport's pitch or
 * court), the facts in tiles, who is in as a grid of spots, where it is
 * (turf card, map, Directions, Call turf), the host's updates, and a
 * pinned bar to ask to join (sign-in first; the server decides).
 */
/** A game's length in minutes, from its start and end (HH:MM[:SS]); 60 when it can't be read. */
function gameMinutes(start: string | null, end: string | null): number {
  const m = (t: string | null) => (t && /^\d{2}:\d{2}/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : NaN);
  const d = m(end) - m(start);
  return Number.isFinite(d) && d > 0 ? d : 60;
}

/**
 * A website link (/game/<words>-<code>) is turned into the game's id first, then the screen opens again with it,
 * so everything below works with the real id.
 */
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ok = typeof id === 'string' && isGameId(id);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (ok || typeof id !== 'string') return;
    let live = true;
    void resolveGameId(id).then((real) => {
      if (!live) return;
      if (real) router.replace({ pathname: '/game/[id]', params: { id: real } });
      else setMissing(true);
    });
    return () => {
      live = false;
    };
  }, [id, ok]);
  if (ok) return <GameView />;
  return missing ? <Notice title="Game not found" body="This game is not on TapTurf any more, or the link is not complete." /> : <Loading kind="page" />;
}

function GameView() {
  const theme = useTheme();
  const { id, posted } = useLocalSearchParams<{ id: string; posted?: string }>();
  const session = useSession();
  const [game, setGame] = useState<GameDetail | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchGame>>) => {
    if (r.game) {
      setGame(r.game);
      setPlayers(r.players);
    }
    setError(r.error);
  }, []);

  useEffect(() => {
    let live = true;
    fetchGame(id).then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [id, apply]);

  const refresh = async () => {
    setRefreshing(true);
    apply(await fetchGame(id));
    setRefreshing(false);
  };
  const join = useJoin(id, () => void refresh());

  const link = `https://www.tapturf.in/game/${id}`;
  const turf = game?.turfFull ?? null;
  const venueName = turf?.name ?? game?.venue_name ?? 'Venue to be confirmed';
  const venueLine = turf ? turf.address || [turf.area, cityLabel(turf.city)].filter(Boolean).join(', ') : [game?.venue_address, game?.venue_area, cityLabel(game?.venue_city)].filter(Boolean).join(', ');
  const max = game?.max_players ?? null;
  const count = game?.current_players ?? players.length;
  const time = [clockWords(game?.start_time), clockWords(game?.end_time)].filter(Boolean).join(' to ');
  const updates = game ? updatesList(game as { updates?: unknown; created_at?: unknown }, game.description && game.description.trim() !== `${cap(game.sport)} game` ? game.description : null) : [];
  const named = (game?.confirmed_names ?? []).filter((n) => typeof n === 'string' && n.trim());
  const mapsLink = game?.venue_maps_url && game.venue_maps_url.startsWith('https://') ? game.venue_maps_url : null;
  // A full game is not closed: it shows Full, and its waitlist.
  const closed = game && !['open', 'upcoming', 'active', 'full'].includes(game.status);

  const title = game ? (ownTitle(game.title, game.sport) ?? `${cap(game.sport) || 'Pickup'} game`) : '';
  const clock = game ? gameClock(game.date, game.start_time, game.end_time, now) : null;
  const price = game?.price_per_player ? `₹${game.price_per_player.toLocaleString('en-IN')}` : null;
  const taken = Math.max(count, players.length + named.length + (game?.confirmed_extra ?? 0));
  const spotsLeft = max != null ? Math.max(0, max - taken) : null;

  const spotsWords = spotsLeft == null ? `${taken} in` : spotsLeft === 0 ? 'No spots left' : `${spotsLeft} of ${max} spots left`;
  // Everything a player needs to decide from the chat itself: day, time, place, price and spots.
  const shareGame = () => {
    if (!game) return;
    const where = [venueName, turf?.area ?? game.venue_area, cityLabel(turf?.city ?? game.venue_city)].filter(Boolean).join(', ');
    const lines = [title, [dayWords(game.date) || game.date, time].filter(Boolean).join(', '), where, `${price ? `${price} a player` : 'Free'} · ${spotsWords}`, `Ask to join: ${link}`];
    void Share.share({ message: lines.join('\n') }).catch(() => {});
  };
  const isHost = !!game && !!session && session.user.id === game.creator_id;
  // A tag waiting for this player's answer (the host added them as confirmed).
  const [tag, setTag] = useState<'pending' | null>(null);
  const [tagBusy, setTagBusy] = useState(false);
  const gameId = game?.id ?? null;
  useEffect(() => {
    if (!session || !gameId || isHost) return;
    let live = true;
    void myTag(gameId).then((t) => live && setTag(t));
    return () => {
      live = false;
    };
  }, [session, gameId, isHost]);
  const answer = async (a: 'yes' | 'no' | 'played' | 'not_played') => {
    if (!gameId) return;
    setTagBusy(true);
    const ok = await answerTag(gameId, a);
    setTagBusy(false);
    if (ok) {
      haptic.success();
      setTag(null);
      void refresh();
    } else Alert.alert('Not saved', 'That did not go through. Try again.');
  };
  const [allActivity, setAllActivity] = useState(false);
  const [reporting, setReporting] = useState(false);
  const log = game ? activityLog({ game: game as never, hostFirst: (game.host_name ?? '').split(' ')[0] || 'the host', participants: players as never }) : [];
  const shownLog = activityView(log, allActivity);
  // Straight after posting, the share sheet opens once, as soon as the game has loaded.
  const askedShare = useRef(false);
  useEffect(() => {
    if (posted !== '1' || !game || !isHost || askedShare.current) return;
    askedShare.current = true;
    const t = setTimeout(shareGame, 500);
    return () => clearTimeout(t);
    // shareGame reads the loaded game; it runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posted, game, isHost]);

  const addToCalendar = () => {
    if (!game) return;
    haptic.tap();
    const e = gameEvent({ ...game, turf: turf ? { name: turf.name, area: turf.area, city: turf.city } : null });
    if (Platform.OS === 'web') {
      void addToGoogle(e);
      return;
    }
    Alert.alert('Add to calendar', 'You check it and save it yourself.', [
      {
        text: 'Phone calendar',
        onPress: async () => {
          const r = await addToPhone(e);
          if (r === 'saved') haptic.success();
          if (r === 'unavailable') Alert.alert("Could not open this phone's calendar", 'Try Google Calendar instead.');
        },
      },
      { text: 'Google Calendar', onPress: () => void addToGoogle(e) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Game' }} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {!game && !error ? <Loading kind="page" /> : null}
        {error && !game ? <Notice title="Could not load this game" body={error} onRetry={refresh} /> : null}
        {game ? (
          <>
            <GameHero sport={game.sport} title={title} host={game.host_name} level="" photo={turf?.photos[0] ?? null} clock={clock} status={game.status === 'cancelled' ? 'cancelled' : closed ? 'closed' : 'open'} />

            {tag === 'pending' ? (
              <Card>
                <ThemedText type="smallBold">{clock?.over ? 'Did you play?' : `${(game.host_name ?? 'The host').split(' ')[0]} added you to this game`}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {clock?.over ? 'Say yes and it counts on your Passport: games, medals and Turfers.' : "You're on the list. Say yes to confirm, or remove yourself if you can't make it."}
                </ThemedText>
                <View style={styles.row}>
                  <Button label={clock?.over ? 'Yes, I played' : "Yes, I'm in"} onPress={() => void answer(clock?.over ? 'played' : 'yes')} loading={tagBusy} />
                  <Button label={clock?.over ? "No, I didn't" : 'Remove me'} variant="secondary" onPress={() => void answer(clock?.over ? 'not_played' : 'no')} />
                </View>
              </Card>
            ) : null}

            {isHost && !closed ? (
              <Card>
                <ThemedText type="smallBold">Your game is up</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Share it in your groups so players can ask to join. Requests show here and on the Me tab.
                </ThemedText>
                <Button label="Share with players" onPress={shareGame} />
              </Card>
            ) : null}

            {isHost && !closed && !clock?.over && spotsLeft !== 0 ? <FillCard gameId={id} spots={spotsLeft ?? 0} cityLabel={cityLabel(turf?.city ?? game.venue_city) || 'this city'} /> : null}
            {session && !isHost && !closed && !clock?.over ? <InvitedCard gameId={id} onJoined={() => void refresh()} /> : null}

            <FactTiles
              items={[
                { icon: 'calendar', label: 'Day', value: dayWords(game.date) || game.date },
                { icon: 'clock', label: 'Time', value: time || 'Time not set' },
                { icon: 'rupee', label: 'Each player', value: price ?? 'Free', sub: price ? 'Paid at the game, not on TapTurf' : undefined },
                { icon: 'chart', label: 'Level', value: skillWords(game.skill_level) || 'All levels' },
              ]}
            />

            <SpotsGrid players={players} hostId={game.creator_id} named={named} extra={game.confirmed_extra ?? 0} count={count} max={max} closed={!!closed} />

            <PlacePanel turf={turf} venue={venueName} venueLine={venueLine} mapsLink={mapsLink} booked={!!game.turf_booked} />

            {updates.length ? (
              <Card>
                <View style={styles.updatesHead}>
                  <Icon name="megaphone" size={18} color={theme.text} />
                  <ThemedText type="smallBold">From the host</ThemedText>
                </View>
                {updates.map((u, i) => {
                  const when = updateWhen(u, now);
                  return (
                    <View key={u.id ?? `note-${i}`} style={[styles.update, { borderColor: theme.accent }]}>
                      <ThemedText type="small">{u.text}</ThemedText>
                      <View style={styles.updateFoot}>
                        <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                          {u.original ? 'Posted with the game' : ''}
                          {u.original && when.ago ? ' · ' : ''}
                          {when.ago}
                        </ThemedText>
                        {isHost && !u.original && u.id ? (
                          <Pressable
                            onPress={() =>
                              Alert.alert('Remove this update?', 'Players who were told keep the message they got.', [
                                { text: 'Keep it', style: 'cancel' },
                                { text: 'Remove', style: 'destructive', onPress: async () => ((await removeUpdate(game.id, u.id!)) ? void refresh() : Alert.alert('Not removed', 'Try again.')) },
                              ])
                            }
                            accessibilityRole="button"
                            hitSlop={8}>
                            <ThemedText type="small" style={{ color: theme.danger }}>
                              Remove
                            </ThemedText>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            {closed ? (
              <Notice
                title={game.status === 'cancelled' ? 'This game was called off' : 'Joining is closed'}
                body={game.status === 'cancelled' ? 'The host called it off. Everyone in it was told.' : 'This game is no longer taking players.'}
              />
            ) : (
              <JoinPanel join={join} full={spotsLeft === 0} link={link} />
            )}

            {isHost && (closed || clock?.over) ? (
              <Button
                label="Host again"
                onPress={() =>
                  router.push({
                    pathname: '/game/new',
                    params: {
                      ...(game.turf_id && turf ? { turfId: game.turf_id, turfName: turf.name } : {}),
                      sport: game.sport ?? '',
                      players: String(game.max_players ?? ''),
                      price: String(game.price_per_player ?? 0),
                      skill: game.skill_level ?? 'all',
                      start: (game.start_time ?? '').slice(0, 5),
                      mins: String(gameMinutes(game.start_time, game.end_time)),
                    },
                  })
                }
              />
            ) : null}
            <View style={styles.row}>
              {!closed && !clock?.over ? <Button label="Add to calendar" variant="secondary" onPress={addToCalendar} /> : null}
              <Button label="Share game" variant="secondary" onPress={shareGame} />
            </View>

            {log.length ? (
              <Card>
                <ThemedText type="smallBold">Activity</ThemedText>
                {shownLog.shown.map((e) => {
                  const w = activityWhen(e, now);
                  return (
                    <View key={e.key} style={styles.logRow}>
                      <ThemedText type="small">{e.text}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">{`${w.ago} · ${w.stamp}`}</ThemedText>
                    </View>
                  );
                })}
                {shownLog.more > 0 || allActivity ? (
                  <Pressable onPress={() => setAllActivity((v) => !v)} accessibilityRole="button" hitSlop={6}>
                    <ThemedText type="smallBold" style={{ color: theme.link }}>
                      {allActivity ? 'Show fewer' : `Show all (${shownLog.more} more)`}
                    </ThemedText>
                  </Pressable>
                ) : null}
              </Card>
            ) : null}
            {session && !isHost && game.creator_id ? (
              <>
                <Pressable onPress={() => setReporting(true)} accessibilityRole="button" hitSlop={8} style={styles.reportLink}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.underline}>
                    {`Block or report ${(game.host_name ?? 'the host').split(' ')[0]}`}
                  </ThemedText>
                </Pressable>
                <BlockSheet
                  who={{ id: game.creator_id }}
                  name={(game.host_name ?? 'the host').split(' ')[0]}
                  context="game"
                  open={reporting}
                  onClose={() => setReporting(false)}
                  onBlocked={() => (router.canGoBack() ? router.back() : undefined)}
                />
              </>
            ) : null}
          </>
        ) : null}
      </Screen>
      {game && !closed ? <JoinBar join={join} full={spotsLeft === 0} price={price ? `${price} a player` : 'Free game'} spots={spotsWords} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reportLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.two },
  underline: { textDecorationLine: 'underline' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.two },
  updateFoot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  logRow: { gap: 1, paddingVertical: 4 },
  updatesHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: 2 },
  update: { gap: 2, marginTop: Spacing.one, borderLeftWidth: 3, paddingLeft: Spacing.two },
});
