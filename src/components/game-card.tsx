import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { gameClock } from '@/components/game-parts';
import { Icon, sportHue, sportIconName } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ownTitle, skillWords, type GameRow } from '@/lib/games';
import { km } from '@/lib/turfs';

/** An open game as the Games tab and Home list it: time, sport, venue, distance, spots left and the price. */

export const cap = (s: string | null) => (s ? s.replace(/_/g, ' ')[0].toUpperCase() + s.replace(/_/g, ' ').slice(1) : '');

/** YYYY-MM-DD plus n days (calendar arithmetic, no time zones involved). */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "Today", "Tomorrow", or "Sat 13 Dec", by India's calendar. */
export function dayTitle(day: string, today: string) {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  const d = new Date(`${day}T00:00:00Z`);
  return isNaN(d.getTime()) ? day : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "7:30 pm" from "19:30:00". */
export function clock(t: string | null) {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return null;
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

/** Time left as the Games list shows it: today only (or within 6 h), "in 2 h 15 min" or "Playing now"; nothing for later days. */
export function timeLeft(g: GameRow, now: number): { text: string; live: boolean } | null {
  const c = gameClock(g.date, g.start_time, g.end_time, now);
  if (!c || c.over) return null;
  if (c.live) return { text: 'Playing now', live: true };
  if (!c.text.startsWith('Starts in ')) return null;
  return { text: c.text.replace('Starts in ', 'in '), live: false };
}

/** day: shown over the time when the list is not already grouped by day (Home). now: pass to show the time left (Games tab). */
export function GameCard({ g, away, day, now }: { g: GameRow; away?: number; day?: string; now?: number }) {
  const theme = useTheme();
  const venue = g.turf?.name ?? g.venue_name ?? 'Venue to be confirmed';
  const area = g.turf?.area ?? g.venue_area ?? g.turf?.city ?? g.venue_city;
  const max = g.max_players ?? null;
  const have = g.current_players ?? 0;
  const left = max != null ? Math.max(0, max - have) : null;
  const time = clock(g.start_time);
  const end = clock(g.end_time);
  const title = ownTitle(g.title, g.sport);
  const sportLine = cap(g.sport) || 'Game';
  const until = now ? timeLeft(g, now) : null;
  const hue = sportHue(g.sport);
  const dark = isDarkish(theme.background);
  return (
    <Card onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })} accessibilityLabel={`${title ?? `${cap(g.sport)} game`}${time ? ` at ${time}` : ''}`}>
      <View style={styles.cardRow}>
        <View style={[styles.timeBox, { backgroundColor: `${hue}${dark ? '38' : '2E'}` }]}>
          <Icon name={sportIconName(g.sport)} size={16} color={hue} />
          {day ? (
            <ThemedText style={[styles.dayText, { color: theme.primary }]} numberOfLines={1}>
              {day.toUpperCase()}
            </ThemedText>
          ) : null}
          <ThemedText style={styles.timeText}>{time ?? 'Any'}</ThemedText>
          {end ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              to {end}
            </ThemedText>
          ) : null}
          {until ? (
            <ThemedText style={[styles.leftText, { color: theme.primary }]} numberOfLines={2} accessibilityLabel={until.live ? 'Playing now' : `Starts ${until.text}`}>
              {until.text}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.body}>
          {title ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {[sportLine, skillWords(g.skill_level)].filter(Boolean).join(' · ')}
              </ThemedText>
              <ThemedText type="smallBold" numberOfLines={2}>
                {title}
              </ThemedText>
            </>
          ) : (
            <ThemedText type="smallBold" numberOfLines={2}>
              {sportLine}
              {g.skill_level ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`  ·  ${skillWords(g.skill_level)}`}
                </ThemedText>
              ) : null}
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[venue, area].filter(Boolean).join(', ')}
          </ThemedText>
          {away != null ? (
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: 700 }}>
              {km(away)}
            </ThemedText>
          ) : null}
          {max != null ? (
            <View style={styles.spots}>
              <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.fill, { width: `${Math.min(100, (have / Math.max(1, max)) * 100)}%`, backgroundColor: left === 0 ? theme.textSecondary : theme.primary }]} />
              </View>
              <ThemedText type="small" style={{ color: left === 0 ? theme.textSecondary : left! <= 2 ? theme.danger : theme.primary, fontWeight: 700 }}>
                {left === 0 ? 'Full' : `${left} ${left === 1 ? 'spot' : 'spots'} left`}
              </ThemedText>
            </View>
          ) : null}
          {g.price_per_player ? (
            <ThemedText type="small" themeColor="textSecondary">
              ₹{g.price_per_player} each
            </ThemedText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/** True for a dark background colour (#RRGGBB). */
function isDarkish(hex: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 128;
}

const styles = StyleSheet.create({
  cardRow: { flexDirection: 'row', gap: Spacing.three },
  timeBox: { width: 76, borderRadius: Radius.card / 1.5, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 4 },
  dayText: { fontSize: 11, lineHeight: 14, fontWeight: 800, letterSpacing: 0.5, textAlign: 'center' },
  timeText: { ...Type.cardTitle, textAlign: 'center' },
  center: { textAlign: 'center' },
  leftText: { fontSize: 11, lineHeight: 14, fontWeight: 800, textAlign: 'center', marginTop: 4 },
  body: { flex: 1, gap: 2 },
  spots: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 4 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
