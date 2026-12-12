import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Share, StyleSheet, View } from 'react-native';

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
import { haptic } from '@/lib/haptics';
import { fetchGame, ownTitle, skillWords, type GameDetail, type Player } from '@/lib/games';
import { cityLabel } from '@/lib/turfs';
import { updatesList, updateWhen } from '@/shared/games/updates';
import { clockWords, dayWords } from '@/shared/games/when';

const cap = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

/**
 * The game's page: a hero with the turf's photo (or the sport's pitch or
 * court), the facts in tiles, who is in as a grid of spots, where it is
 * (turf card, map, Directions, Call turf), the host's updates, and a
 * pinned bar to ask to join (sign-in first; the server decides).
 */
export default function GameScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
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
  const closed = game && !['open', 'upcoming', 'active'].includes(game.status);

  const title = game ? (ownTitle(game.title, game.sport) ?? `${cap(game.sport) || 'Pickup'} game`) : '';
  const clock = game ? gameClock(game.date, game.start_time, game.end_time, now) : null;
  const price = game?.price_per_player ? `₹${game.price_per_player.toLocaleString('en-IN')}` : null;
  const taken = Math.max(count, players.length + named.length + (game?.confirmed_extra ?? 0));
  const spotsLeft = max != null ? Math.max(0, max - taken) : null;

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
        {!game && !error ? <Loading /> : null}
        {error && !game ? <Notice title="Could not load this game" body={error} onRetry={refresh} /> : null}
        {game ? (
          <>
            <GameHero sport={game.sport} title={title} host={game.host_name} level="" photo={turf?.photos[0] ?? null} clock={clock} status={game.status === 'cancelled' ? 'cancelled' : closed ? 'closed' : 'open'} />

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
                      <ThemedText type="small" themeColor="textSecondary">
                        {u.original ? 'Posted with the game' : ''}
                        {u.original && when.ago ? ' · ' : ''}
                        {when.ago}
                      </ThemedText>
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

            <View style={styles.row}>
              {!closed && !clock?.over ? <Button label="Add to calendar" variant="secondary" onPress={addToCalendar} /> : null}
              <Button label="Share game" variant="secondary" onPress={() => Share.share({ message: `${title} on TapTurf: ${link}` }).catch(() => {})} />
            </View>
          </>
        ) : null}
      </Screen>
      {game && !closed ? (
        <JoinBar join={join} full={spotsLeft === 0} price={price ? `${price} a player` : 'Free game'} spots={spotsLeft == null ? `${taken} in` : spotsLeft === 0 ? 'No spots left' : `${spotsLeft} of ${max} spots left`} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.two },
  updatesHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: 2 },
  update: { gap: 2, marginTop: Spacing.one, borderLeftWidth: 3, paddingLeft: Spacing.two },
});
