import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Card } from '@/components/card';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { fetchOpenGames, type GameRow } from '@/lib/games';

const cap = (s: string | null) => (s ? s[0].toUpperCase() + s.slice(1) : '');

function when(g: GameRow) {
  const d = new Date(`${g.date}T00:00:00`);
  const day = isNaN(d.getTime()) ? g.date : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = g.start_time ? g.start_time.slice(0, 5) : '';
  return time ? `${day}, ${time}` : day;
}

function GameCard({ g }: { g: GameRow }) {
  const venue = g.turf?.name ?? g.venue_name ?? 'Venue to be confirmed';
  const area = g.turf?.area ?? g.venue_area ?? g.turf?.city ?? g.venue_city;
  const spots = g.max_players != null ? `${g.current_players ?? 0}/${g.max_players} players` : null;
  return (
    <Card onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })} accessibilityLabel={g.title || `${cap(g.sport)} game`}>
      <ThemedText type="small" themeColor="textSecondary">
        {[cap(g.sport), cap(g.skill_level)].filter(Boolean).join(' · ')}
      </ThemedText>
      <ThemedText type="smallBold">{g.title || `${cap(g.sport)} game`}</ThemedText>
      <ThemedText type="small">{when(g)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {[venue, area].filter(Boolean).join(', ')}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {[spots, g.price_per_player ? `₹${g.price_per_player} each` : null].filter(Boolean).join(' · ')}
      </ThemedText>
    </Card>
  );
}

export default function GamesScreen() {
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const r = await fetchOpenGames();
    if (r.error) setError(r.error);
    else {
      setGames(r.data);
      setError(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <Screen title="Games" subtitle="Pickup games looking for players." refreshing={refreshing} onRefresh={refresh}>
      {!games && !error ? <Loading /> : null}
      {error && !games ? <Notice title="Could not load games" body={error} onRetry={load} /> : null}
      {games && !games.length ? <Notice title="No open games right now" body="Pull down to check again." /> : null}
      {games?.map((g) => <GameCard key={g.id} g={g} />)}
    </Screen>
  );
}
