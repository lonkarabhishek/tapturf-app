import { Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TextField } from '@/components/inputs';
import { askSignIn } from '@/components/live-panel';
import { cap, dayWords, Empty, Line, Section } from '@/components/me-parts';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { splitDemos } from '@/lib/auctionDemo';
import { useSession } from '@/lib/auth';
import { searchPlayers, type PlayerHit } from '@/lib/gameEdit';
import { fetchOpenGames, ownTitle, type GameRow } from '@/lib/games';
import { searchTurfs, type TurfPick } from '@/lib/host';
import { TOOLS } from '@/lib/tools';
import { readAuctionBrowse, type BrowseAuction } from '@/shared/auction/browse';

/**
 * One search over TapTurf (his ask, 15 Dec 2026: "a global search to search for users, turfs, games, tools etc, top
 * right corner"), with nothing new on the website: tools from the app's own list; people through GET
 * /api/players/search (signed in, and only people who let others find them, as tagging); turfs by name or address
 * (the website's turf search); upcoming open games and listed auctions read once and matched on this phone.
 */
const SHOWN = 5;

/** Every word typed is somewhere in the text. */
function hits(words: string[], ...parts: (string | null | undefined)[]): boolean {
  const hay = parts.filter(Boolean).join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

function useDebounced(v: string, ms: number): string {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export default function SearchScreen() {
  const session = useSession();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const words = useMemo(
    () =>
      query
        .toLowerCase()
        .replace(/^@/, '')
        .split(/\s+/)
        .filter((w) => w.length > 0),
    [query],
  );
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [auctions, setAuctions] = useState<BrowseAuction[] | null>(null);
  const [turfs, setTurfs] = useState<{ q: string; list: TurfPick[] } | null>(null);
  const [people, setPeople] = useState<{ q: string; list: PlayerHit[] } | null>(null);
  const [all, setAll] = useState<Record<string, boolean>>({});

  // Games and auctions: one read each, matched here as the person types.
  useEffect(() => {
    let live = true;
    void fetchOpenGames().then((r) => live && setGames(r.data));
    void api<unknown>('/api/auction/browse').then((r) => {
      if (!live) return;
      const list = r.ok ? (readAuctionBrowse(r.body)?.list ?? []) : [];
      setAuctions(splitDemos(list).real);
    });
    return () => {
      live = false;
    };
  }, []);

  // Turfs and people: asked for each search.
  useEffect(() => {
    let live = true;
    if (query.length < 2) return;
    void searchTurfs(query, true).then((list) => live && setTurfs({ q: query, list }));
    if (session) void searchPlayers(query).then((list) => live && setPeople({ q: query, list }));
    return () => {
      live = false;
    };
  }, [query, session]);

  const ready = query.length >= 2;
  const tools = ready ? Object.values(TOOLS).filter((t) => hits(words, t.title, t.body)) : [];
  const gameHits = ready && games ? games.filter((g) => hits(words, g.title, g.sport, g.host_name, g.venue_name, g.venue_area, g.venue_city, g.turf?.name, g.turf?.area, g.turf?.city)) : [];
  const auctionHits = ready && auctions ? auctions.filter((a) => hits(words, a.name, a.host?.name)) : [];
  const turfHits = ready && turfs?.q === query ? turfs.list : [];
  const peopleHits = ready && session && people?.q === query ? people.list : [];
  const waiting = ready && (turfs?.q !== query || (!!session && people?.q !== query) || games === null || auctions === null);
  const none = ready && !waiting && !tools.length && !gameHits.length && !auctionHits.length && !turfHits.length && !peopleHits.length;

  const cut = <T,>(key: string, list: T[]) => (all[key] ? list : list.slice(0, SHOWN));
  const more = (key: string, n: number) =>
    n > SHOWN && !all[key] ? (
      <ThemedText type="small" style={styles.more} onPress={() => setAll((a) => ({ ...a, [key]: true }))} accessibilityRole="button">
        {`Show all ${n}`}
      </ThemedText>
    ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Search' }} />
      <TextField label="Search TapTurf" value={q} onChangeText={setQ} autoFocus autoCorrect={false} autoCapitalize="none" returnKeyType="search" maxLength={40} placeholder="People, turfs, games, auctions, tools" />
      {!ready ? (
        <ThemedText type="small" themeColor="textSecondary">
          Type at least 2 letters. Find a player by name or @username, a turf by name or area, a game by sport or place, an auction, or a tool.
        </ThemedText>
      ) : null}

      {tools.length ? (
        <Section title="Tools" right={String(tools.length)}>
          {cut('tools', tools).map((t) => (
            <Line key={t.id} icon={t.icon} title={t.title} body={t.body} href={t.href} />
          ))}
          {more('tools', tools.length)}
        </Section>
      ) : null}

      {ready && !session && session !== undefined ? (
        <Section title="People">
          <Empty icon="people" text="Sign in to find players by name or @username." action={{ label: 'Sign in', onPress: () => void askSignIn() }} />
        </Section>
      ) : peopleHits.length ? (
        <Section title="People" right={String(peopleHits.length)}>
          {peopleHits.map((p) => (
            <Line key={p.u} icon="user" title={p.name} body={`@${p.u}`} href={`/u/${p.u}`} />
          ))}
        </Section>
      ) : null}

      {turfHits.length ? (
        <Section title="Turfs" right={String(turfHits.length)}>
          {cut('turfs', turfHits).map((t) => (
            <Line key={t.id} icon="venue" title={t.name} body={[t.area, t.city].filter(Boolean).join(', ') || undefined} href={`/turf/${t.id}`} />
          ))}
          {more('turfs', turfHits.length)}
        </Section>
      ) : null}

      {gameHits.length ? (
        <Section title="Games" right={String(gameHits.length)}>
          {cut('games', gameHits).map((g) => (
            <Line
              key={g.id}
              icon="ticket"
              title={ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}
              body={[dayWords(g.date), g.start_time?.slice(0, 5), g.turf?.name ?? g.venue_name, cap(g.sport)].filter(Boolean).join(' · ')}
              href={`/game/${g.id}`}
            />
          ))}
          {more('games', gameHits.length)}
        </Section>
      ) : null}

      {auctionHits.length ? (
        <Section title="Auctions" right={String(auctionHits.length)}>
          {cut('auctions', auctionHits).map((a) => (
            <Line
              key={a.code}
              icon="gavel"
              title={a.name}
              body={[a.status === 'live' ? (a.paused ? 'Paused' : 'Live now') : a.status === 'done' ? 'Finished' : 'Coming up', `${a.teams} teams`, a.host ? `by ${a.host.name}` : null].filter(Boolean).join(' · ')}
              href={`/auction/${a.code}`}
            />
          ))}
          {more('auctions', auctionHits.length)}
        </Section>
      ) : null}

      {waiting ? (
        <ThemedText type="small" themeColor="textSecondary">
          Searching…
        </ThemedText>
      ) : null}
      {none ? <Empty icon="search" text={`Nothing on TapTurf matches "${query}". Try a shorter word, a place or a sport.`} /> : null}
      <View style={styles.end} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  more: { textDecorationLine: 'underline', paddingVertical: Spacing.one },
  end: { height: Spacing.four },
});
