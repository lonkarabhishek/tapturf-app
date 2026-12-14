import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert as RNAlert, Pressable, StyleSheet, View } from 'react-native';

import { BlockSheet } from '@/components/block-sheet';
import { Button } from '@/components/button';
import { Empty, Line, LIVE_RED, Section, ask, cap, dayWords, partStyles } from '@/components/me-parts';
import { Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { ownTitle } from '@/lib/games';
import { ago, answerRequest, fetchAlerts, fetchGameNames, fetchIncoming, fetchMyGames, fetchMyRequests, gameOver, markAllRead, markRead, withdrawRequest, type Alert, type GameRequest, type MyGame } from '@/lib/me';
import { Icon } from '@/components/icons';
import { refreshUnread } from '@/lib/unread';

/**
 * The Inbox behind the bell on Me: join requests (to answer, and the ones you
 * sent) and alerts. Moved off the Me tab to give it room.
 */

export type InboxData = {
  /** When this was read: "2h ago" counts from it (render stays pure). */
  readAt: number;
  games: MyGame[];
  gamesError: string | null;
  mine: GameRequest[];
  /** The games requests were sent to, by id. */
  asked: Map<string, Pick<MyGame, 'id' | 'title' | 'sport' | 'date' | 'status'>>;
  incoming: GameRequest[];
  requestsError: string | null;
  alerts: Alert[];
  unread: number;
  alertsError: string | null;
};

export async function loadInbox(profileId: string): Promise<InboxData> {
  const [games, mine, incoming, alerts] = await Promise.all([fetchMyGames(profileId), fetchMyRequests(), fetchIncoming(), fetchAlerts()]);
  // The Me tab's number follows what this screen just read (lib/unread.ts).
  refreshUnread();
  const asked = await fetchGameNames(mine.ok ? [...new Set(mine.data.map((r) => r.game_id))] : []);
  return {
    readAt: Date.now(),
    games: games.data,
    gamesError: games.error,
    mine: mine.ok ? mine.data : [],
    asked,
    incoming: incoming.ok ? incoming.data : [],
    requestsError: !mine.ok ? mine.error : !incoming.ok ? incoming.error : null,
    alerts: alerts.ok ? alerts.data.alerts : [],
    unread: alerts.ok ? alerts.data.unread : 0,
    alertsError: alerts.ok ? null : alerts.error,
  };
}

/** Requests still open (waiting on you for a game not over yet, or yours waiting on a host) and unread alerts: the bell's number. */
export function inboxCounts(d: InboxData): { requests: number; alerts: number } {
  const games = new Map(d.games.map((g) => [g.id, g]));
  const waiting = d.incoming.filter((r) => r.status === 'pending' && games.get(r.game_id) && !gameOver(games.get(r.game_id)!)).length;
  return { requests: waiting + d.mine.filter((r) => r.status === 'pending').length, alerts: d.unread };
}

export function RequestsList({ d, reload }: { d: InboxData; reload: () => Promise<void> }) {
  const theme = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<GameRequest | null>(null);
  const games = useMemo(() => new Map(d.games.map((g) => [g.id, g])), [d.games]);
  const waiting = d.incoming.filter((r) => r.status === 'pending' && games.get(r.game_id) && !gameOver(games.get(r.game_id)!));
  const mine = d.mine.filter((r) => r.status !== 'withdrawn');

  const act = async (id: string, f: () => Promise<string | null>) => {
    setBusy(id);
    const err = await f();
    setBusy(null);
    if (err) {
      haptic.error();
      RNAlert.alert('That did not go through', err);
    } else haptic.success();
    await reload();
  };

  const gameName = (id: string) => {
    const g = games.get(id) ?? d.asked.get(id);
    return g ? `${ownTitle(g.title, g.sport) ?? (cap(g.sport) || 'Game')}, ${dayWords(g.date)}` : 'A game';
  };

  return (
    <>
      {d.requestsError ? <Notice title="Requests could not be read" body={d.requestsError} /> : null}
      {blocking?.user_id ? <BlockSheet who={{ id: blocking.user_id }} name={blocking.requester_name} context="request" open onClose={() => setBlocking(null)} onBlocked={() => void reload()} /> : null}
      <Section title="Waiting for your answer">
        {waiting.length ? (
          waiting.map((r) => (
            <View key={r.id} style={[styles.reqCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <View style={styles.lineRow}>
                <LinearGradient colors={['#4E7A5E', '#2A3B30']} style={styles.reqAvatar}>
                  <ThemedText style={styles.reqInitial}>{r.requester_name[0]?.toUpperCase()}</ThemedText>
                </LinearGradient>
                <View style={styles.flex}>
                  <ThemedText type="smallBold" numberOfLines={1}>{`${r.requester_name} wants to join`}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {gameName(r.game_id)}
                  </ThemedText>
                </View>
              </View>
              {r.note ? (
                <View style={[styles.bubble, { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type="small">{r.note}</ThemedText>
                </View>
              ) : null}
              {r.user_id ? (
                <Pressable onPress={() => setBlocking(r)} accessibilityRole="button" hitSlop={8} style={styles.blockLink}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.underline}>
                    Block or report
                  </ThemedText>
                </Pressable>
              ) : null}
              <View style={styles.buttons}>
                <View style={styles.flex}>
                  <Button label="Accept" loading={busy === `${r.id}:yes`} disabled={busy === `${r.id}:no`} onPress={() => void act(`${r.id}:yes`, () => answerRequest(r.id, true))} />
                </View>
                <View style={styles.flex}>
                  <Button
                    label="Decline"
                    variant="secondary"
                    loading={busy === `${r.id}:no`}
                    disabled={busy === `${r.id}:yes`}
                    onPress={async () => {
                      if (await ask(`Say no to ${r.requester_name}?`, 'They will be told their request was declined.', 'Decline')) void act(`${r.id}:no`, () => answerRequest(r.id, false));
                    }}
                  />
                </View>
              </View>
            </View>
          ))
        ) : (
          <Empty text="Nobody is waiting on you." />
        )}
      </Section>
      <Section title="Requests you sent">
        {mine.length ? (
          mine.map((r) => (
            <View key={r.id} style={styles.gap}>
              <Line
                icon={r.status === 'accepted' ? 'check' : r.status === 'declined' ? 'close' : 'hourglass'}
                title={gameName(r.game_id)}
                body={`Sent ${ago(Date.parse(r.created_at), d.readAt)}`}
                tag={r.status === 'pending' ? 'Waiting' : cap(r.status)}
                tagColor={r.status === 'accepted' ? theme.link : undefined}
                href={`/game/${r.game_id}`}
              />
              {r.status === 'pending' ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.more}
                  onPress={async () => {
                    if (await ask('Take back this request?', 'The host will no longer see it.', 'Take back')) await act(r.id, () => withdrawRequest(r.id));
                  }}>
                  <ThemedText type="smallBold" style={{ color: LIVE_RED }}>
                    {busy === r.id ? 'Taking back…' : 'Take back'}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          ))
        ) : (
          <Empty text="You have not asked to join any games." />
        )}
      </Section>
    </>
  );
}

export function AlertsList({ d, reload }: { d: InboxData; reload: () => Promise<void> }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  if (d.alertsError) return <Notice title="Alerts could not be read" body={d.alertsError} />;
  return (
    <>
      {d.unread > 0 ? (
        <Button
          label="Mark all read"
          variant="secondary"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            const err = await markAllRead();
            setBusy(false);
            if (err) RNAlert.alert('That did not go through', err);
            await reload();
          }}
        />
      ) : null}
      {d.alerts.length ? (
        <View style={[styles.group, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          {d.alerts.map((a, i) => (
            <Pressable
              key={a.id}
              onPress={() => {
                if (!a.is_read) {
                  markRead(a.id);
                  a.is_read = true;
                  refreshUnread();
                }
                if (a.href) router.push(a.href as never);
              }}
              accessibilityRole={a.href ? 'link' : 'button'}
              accessibilityHint={a.is_read ? undefined : 'Marks it read'}
              style={[styles.alertRow, i < d.alerts.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
              <View style={[styles.lineIcon, { backgroundColor: a.is_read ? theme.backgroundSelected : theme.primary }]}>
                <Icon name="bell" size={18} color={a.is_read ? theme.text : Brand.onPrimary} />
              </View>
              <View style={styles.flex}>
                <View style={styles.lineRow}>
                  <ThemedText type="smallBold" style={styles.flex} numberOfLines={2}>
                    {a.title || 'TapTurf'}
                  </ThemedText>
                  <ThemedText style={[styles.when, { color: theme.textSecondary }]}>{ago(Date.parse(a.created_at), d.readAt)}</ThemedText>
                </View>
                {a.message ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {a.message}
                  </ThemedText>
                ) : null}
              </View>
              {!a.is_read ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
            </Pressable>
          ))}
        </View>
      ) : (
        <Empty icon="bell" text="No alerts yet." />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  blockLink: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  ...partStyles,
  group: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  more: { alignSelf: 'center', paddingVertical: Spacing.two, minHeight: 44, justifyContent: 'center' },
  reqCard: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  reqAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  reqInitial: { color: '#fff', fontSize: 18, lineHeight: 22, fontWeight: 800 },
  bubble: { borderRadius: 14, borderTopLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start', marginLeft: 56 },
  gap: { gap: 2 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three, padding: Spacing.three },
  when: { fontSize: 12, lineHeight: 16 },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
