import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { askSignIn } from '@/components/live-panel';
import { Loading, Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { clock, dayTitle, SPORT_ICON } from '@/components/game-card';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import { todayIST } from '@/lib/games';
import { fetchGamesByIds, fetchIncoming, fetchMyGames, fetchMyRequests, gameOver, type MyGame } from '@/lib/me';

/**
 * Games, My games: the games you host and play in that are still to come,
 * and the ones you asked to join that the host has not answered. Read
 * from the same account routes as Me and the calendar.
 */

type Data = { hosting: MyGame[]; playing: MyGame[]; asked: MyGame[]; waitingFor: Map<string, number> };

async function load(userId: string): Promise<Data | string> {
  const [games, mine, incoming] = await Promise.all([fetchMyGames(userId), fetchMyRequests(), fetchIncoming()]);
  if (games.error && !games.data.length) return games.error;
  const upcoming = games.data.filter((g) => !gameOver(g));
  const inIds = new Set(games.data.map((g) => g.id));
  const pendingIds = (mine.ok ? mine.data : []).filter((r) => r.status === 'pending' && !inIds.has(r.game_id)).map((r) => r.game_id);
  const asked = (await fetchGamesByIds(pendingIds)).filter((g) => !gameOver(g));
  const waitingFor = new Map<string, number>();
  for (const r of incoming.ok ? incoming.data : []) if (r.status === 'pending') waitingFor.set(r.game_id, (waitingFor.get(r.game_id) ?? 0) + 1);
  return { hosting: upcoming.filter((g) => g.hosting), playing: upcoming.filter((g) => !g.hosting), asked, waitingFor };
}

function Row({ g, tag, tagColor }: { g: MyGame; tag?: string; tagColor?: string }) {
  const theme = useTheme();
  const sport = (g.sport ?? '').toLowerCase();
  const max = g.max_players;
  const have = g.current_players ?? 0;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && { opacity: 0.8 }]}>
      <View style={[styles.when, { backgroundColor: theme.backgroundSelected }]}>
        <ThemedText style={[styles.day, { color: theme.primary }]} numberOfLines={1}>
          {dayTitle(g.date, todayIST()).toUpperCase()}
        </ThemedText>
        <ThemedText style={styles.time}>{clock(g.start_time) ?? 'Any time'}</ThemedText>
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {`${SPORT_ICON[sport] ?? '🎯'} ${g.title || (g.sport ? g.sport.replace(/_/g, ' ') : 'Game')}`}
        </ThemedText>
        {g.venue ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            📍 {g.venue}
          </ThemedText>
        ) : null}
        {max ? (
          <ThemedText type="small" themeColor="textSecondary">
            {have} of {max} players in
          </ThemedText>
        ) : null}
      </View>
      {tag ? (
        <View style={[styles.tag, { backgroundColor: tagColor ?? theme.backgroundSelected }]}>
          <ThemedText style={[styles.tagText, { color: tagColor ? '#fff' : theme.text }]}>{tag}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
    </View>
  );
}

export function MyGames() {
  const theme = useTheme();
  const session = useSession();
  const [data, setData] = useState<Data | string | null>(null);
  const uid = session?.user.id ?? null;
  const read = useCallback(async () => {
    if (!uid) return;
    setData(await load(uid));
  }, [uid]);
  useEffect(() => {
    const t = setTimeout(() => void read(), 0);
    return () => clearTimeout(t);
  }, [read]);

  if (session === undefined) return <Loading />;
  if (!session) {
    return (
      <View style={[styles.empty, { borderColor: theme.border }]}>
        <ThemedText style={styles.emptyIcon}>🎟️</ThemedText>
        <ThemedText type="smallBold" style={styles.center}>
          Your games, in one place
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Sign in to see the games you host and play in, and the requests you sent.
        </ThemedText>
        <Pressable onPress={() => void askSignIn().then(() => read())} accessibilityRole="button" style={[styles.btn, { backgroundColor: theme.primary }]}>
          <ThemedText style={styles.btnText}>Sign in with Google</ThemedText>
        </Pressable>
      </View>
    );
  }
  if (data === null) return <Loading />;
  if (typeof data === 'string') return <Notice title="Could not load your games" body={data} onRetry={() => void read()} />;
  if (!data.hosting.length && !data.playing.length && !data.asked.length) {
    return (
      <View style={[styles.empty, { borderColor: theme.border }]}>
        <ThemedText style={styles.emptyIcon}>🏟️</ThemedText>
        <ThemedText type="smallBold" style={styles.center}>
          No games coming up
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Join one from Discover, or host your own and invite your people.
        </ThemedText>
        <Pressable onPress={() => router.push('/game/new')} accessibilityRole="button" style={[styles.btn, { backgroundColor: theme.primary }]}>
          <ThemedText style={styles.btnText}>Host a game</ThemedText>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.wrap}>
      {data.hosting.length ? (
        <Group title="You're hosting">
          {data.hosting.map((g) => {
            const n = data.waitingFor.get(g.id) ?? 0;
            return <Row key={g.id} g={g} tag={n ? `${n} waiting` : undefined} tagColor={n ? theme.accent : undefined} />;
          })}
        </Group>
      ) : null}
      {data.playing.length ? (
        <Group title="You're playing">
          {data.playing.map((g) => (
            <Row key={g.id} g={g} tag="In" tagColor={theme.primary} />
          ))}
        </Group>
      ) : null}
      {data.asked.length ? (
        <Group title="Asked to join">
          {data.asked.map((g) => (
            <Row key={g.id} g={g} tag="Waiting" />
          ))}
        </Group>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  group: { gap: Spacing.two },
  flex: { flex: 1, gap: 2 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  when: { width: 84, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 4 },
  day: { fontSize: 10, lineHeight: 13, fontWeight: 800, letterSpacing: 0.5 },
  time: { fontSize: 15, lineHeight: 20, fontWeight: 800 },
  tag: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontSize: 12, lineHeight: 16, fontWeight: 800 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, padding: Spacing.four, alignItems: 'center', gap: Spacing.two },
  emptyIcon: { fontSize: 32, lineHeight: 40 },
  btn: { borderRadius: Radius.pill, paddingVertical: 12, paddingHorizontal: 24, marginTop: Spacing.one, minHeight: 48, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: 800, fontSize: 16 },
});
