import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchGame, ownTitle, skillWords, type GameDetail, type Player } from '@/lib/games';
import { cityLabel, directions } from '@/lib/turfs';
import { updatesList, updateWhen } from '@/shared/games/updates';
import { clockWords, dayWords } from '@/shared/games/when';

const cap = (s: string | null | undefined) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const firstName = (n: string | null | undefined) => (n ? n.trim().split(/\s+/)[0] : '');

/** The game's page: what, when, where, who is in, the host's updates. Asking to join needs sign-in, so it opens tapturf.in for now. */
export default function GameScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game, setGame] = useState<GameDetail | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(0);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchGame>>) => {
    if (r.game) {
      setGame(r.game);
      setPlayers(r.players);
    }
    setError(r.error);
    setNow(Date.now());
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

  const link = `https://www.tapturf.in/game/${id}`;
  const turf = game?.turfFull ?? null;
  const venueName = turf?.name ?? game?.venue_name ?? 'Venue to be confirmed';
  const venueLine = turf ? turf.address || [turf.area, cityLabel(turf.city)].filter(Boolean).join(', ') : [game?.venue_address, game?.venue_area, cityLabel(game?.venue_city)].filter(Boolean).join(', ');
  const max = game?.max_players ?? null;
  const count = game?.current_players ?? players.length;
  const left = max != null ? Math.max(0, max - count) : null;
  const time = [clockWords(game?.start_time), clockWords(game?.end_time)].filter(Boolean).join(' to ');
  const updates = game ? updatesList(game as { updates?: unknown; created_at?: unknown }, game.description && game.description.trim() !== `${cap(game.sport)} game` ? game.description : null) : [];
  const named = [...(game?.confirmed_names ?? [])];
  const mapsLink = game?.venue_maps_url && game.venue_maps_url.startsWith('https://') ? game.venue_maps_url : null;
  const closed = game && !['open', 'upcoming', 'active'].includes(game.status);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: game ? `${cap(game.sport)} game` : 'Game' }} />
      {!game && !error ? <Loading /> : null}
      {error && !game ? <Notice title="Could not load this game" body={error} onRetry={refresh} /> : null}
      {game ? (
        <>
          <View style={styles.head}>
            <ThemedText type="small" themeColor="textSecondary">
              {[ownTitle(game.title, game.sport) ? cap(game.sport) : null, skillWords(game.skill_level)].filter(Boolean).join(' · ')}
            </ThemedText>
            <ThemedText style={styles.title}>{ownTitle(game.title, game.sport) ?? `${cap(game.sport) || 'Pickup'} game`}</ThemedText>
            {game.host_name ? (
              <ThemedText type="small" themeColor="textSecondary">
                Hosted by {firstName(game.host_name)}
              </ThemedText>
            ) : null}
          </View>

          <Card>
            <ThemedText type="smallBold">{dayWords(game.date) || game.date}</ThemedText>
            {time ? <ThemedText type="small">{time}</ThemedText> : null}
            <View style={styles.gap} />
            <ThemedText type="smallBold">{venueName}</ThemedText>
            {venueLine ? (
              <ThemedText type="small" themeColor="textSecondary">
                {venueLine}
              </ThemedText>
            ) : null}
            {game.turf_booked ? (
              <ThemedText type="small" style={{ color: theme.primary }}>
                Turf booked
              </ThemedText>
            ) : null}
            {turf || mapsLink ? (
              <View style={styles.row}>
                <Button
                  label="Directions"
                  variant="secondary"
                  onPress={() => (turf ? directions(turf) : Linking.openURL(mapsLink!)).catch(() => {})}
                />
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={styles.between}>
              <ThemedText type="smallBold">Players</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {max != null ? `${count}/${max}` : count}
                {left != null && !closed ? ` · ${left === 0 ? 'Full' : `${left} ${left === 1 ? 'spot' : 'spots'} left`}` : ''}
              </ThemedText>
            </View>
            {max ? (
              <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.fill, { backgroundColor: theme.primary, width: `${Math.min(100, (count / max) * 100)}%` }]} />
              </View>
            ) : null}
            {players.map((p) => (
              <ThemedText key={p.user_id} type="small">
                {firstName(p.name) || 'Player'}
                {p.user_id === game.creator_id ? ' (host)' : ''}
              </ThemedText>
            ))}
            {named.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                Also playing: {named.map(firstName).join(', ')}
              </ThemedText>
            ) : null}
            {game.confirmed_extra ? (
              <ThemedText type="small" themeColor="textSecondary">
                + {game.confirmed_extra} more with the host
              </ThemedText>
            ) : null}
          </Card>

          {game.price_per_player ? (
            <Card>
              <ThemedText type="smallBold">₹{game.price_per_player.toLocaleString('en-IN')} a player</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Paid to the host or the turf, not through TapTurf.
              </ThemedText>
            </Card>
          ) : null}

          {updates.length ? (
            <Card>
              <ThemedText type="smallBold">From the host</ThemedText>
              {updates.map((u, i) => {
                const when = updateWhen(u, now);
                return (
                  <View key={u.id ?? `note-${i}`} style={styles.update}>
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
            <Notice title="Joining is closed" body="This game is no longer taking players." />
          ) : (
            <>
              <View style={styles.row}>
                <Button label="Ask to join on tapturf.in" onPress={() => Linking.openURL(link).catch(() => {})} />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                Joining needs a TapTurf sign-in, which comes to the app soon. Until then, the button opens this game on the website.
              </ThemedText>
            </>
          )}
          <View style={styles.row}>
            <Button label="Share game" variant="secondary" onPress={() => Share.share({ message: `${game.title || `${cap(game.sport)} game`} on TapTurf: ${link}` }).catch(() => {})} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 2 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: 700 },
  gap: { height: Spacing.two },
  row: { flexDirection: 'row', marginTop: Spacing.two },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bar: { height: 8, borderRadius: Radius.pill, overflow: 'hidden', marginVertical: Spacing.one },
  fill: { height: 8, borderRadius: Radius.pill },
  update: { gap: 2, marginTop: Spacing.one },
});
