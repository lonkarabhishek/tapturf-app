import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BallDot } from '@/components/live-board';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import type { CommentaryLine, InningsView, OverView } from '@/shared/cricket/scoring';

/**
 * Ball by ball, over by over (the site owner, 22 Dec 2026: "add tabs like ball by ball okay and in that show it over
 * wise"): one card per over, the newest first. On the left the over and the score after it; then who bowled to whom; a
 * chip for every ball (a dot ball as a dot, fours and sixes picked out, a wicket in red, extras outlined); on the right
 * the runs it cost. Worked out from the scorecard's own over list and its commentary, nothing else.
 */

/** Who faced in this over, in the order they faced, from the commentary's "Bowler to Batter, ..." and "OUT! Batter ..." lines. */
export function battersOf(over: OverView, lines: CommentaryLine[], batters: InningsView['batters']): string[] {
  const events = new Set(over.balls.map((b) => b.event));
  // A run out or obstructing can put out the batter at the other end, who did not face that ball: their OUT line names nobody who faced.
  const known = batters
    .filter((b) => !b.dismissal || (b.dismissal.kind !== 'runOut' && b.dismissal.kind !== 'obstructing'))
    .map((b) => b.name)
    .sort((a, b) => b.length - a.length);
  const out: string[] = [];
  for (const l of lines) {
    if (l.kind !== 'ball' || !events.has(l.event)) continue;
    let who: string | null = null;
    if (l.text.startsWith('OUT! ')) who = known.find((n) => l.text.startsWith(`OUT! ${n} `)) ?? null;
    else {
      const m = /^.+? to (.+?), /.exec(l.text);
      who = m ? m[1] : null;
    }
    if (who && !out.includes(who)) out.push(who);
  }
  return out;
}

/** One over: its line, its chips, and on a tap every ball in words (how each wicket fell, milestones, free hits). */
function OverCard({ o, inn }: { o: OverView; inn: InningsView }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const batters = battersOf(o, inn.commentary, inn.batters);
  const who = [o.bowlerName, batters.length ? batters.join(' & ') : null].filter(Boolean).join(' to ');
  const runs = `${o.runs} ${o.runs === 1 ? 'run' : 'runs'}`;
  const label = `Over ${o.number}${o.complete ? '' : ', in progress'}. ${who}. ${runs}${o.wickets ? `, ${o.wickets} ${o.wickets === 1 ? 'wicket' : 'wickets'}` : ''}. Score ${o.totalRuns}/${o.totalWickets}.`;
  const events = new Set(o.balls.map((b) => b.event));
  const words = inn.commentary.filter((l) => l.kind === 'ball' && events.has(l.event));
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        setOpen((x) => !x);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={open ? 'Hides the balls in words' : 'Shows every ball in words'}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={styles.top}>
        <ThemedText style={styles.overNo}>
          {`Over ${o.number}`}
          <ThemedText type="small" themeColor="textSecondary" style={styles.tabular}>{`  ${o.totalRuns}/${o.totalWickets}`}</ThemedText>
        </ThemedText>
        <ThemedText type="smallBold" style={styles.tabular}>
          {runs}
          {o.wickets ? <ThemedText type="smallBold" style={{ color: theme.danger }}>{` · ${o.wickets} wkt`}</ThemedText> : null}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        <ThemedText type="smallBold">{o.bowlerName || 'Bowler not picked'}</ThemedText>
        {batters.length ? ` to ${batters.join(' & ')}` : ''}
        {o.complete ? '' : ' · in progress'}
        {o.maiden ? ' · maiden' : ''}
      </ThemedText>
      <View style={styles.chips}>
        {o.balls.map((b) => (
          <BallDot key={b.event} chip={b.chip} tone={b.tone} size={28} onStage={false} />
        ))}
      </View>
      {open ? (
        <View style={[styles.words, { borderTopColor: theme.border }]}>
          {words.map((l) => (
            <View key={l.key} style={styles.word}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.ballNo}>
                {l.label}
              </ThemedText>
              <ThemedText type="small" style={[styles.flex, l.wicket ? { color: theme.danger, fontWeight: '700' } : null]}>
                {l.text}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : (
        <ThemedText type="small" style={{ color: theme.link }}>
          Every ball in words ›
        </ThemedText>
      )}
    </Pressable>
  );
}

export function OverCards({ inn }: { inn: InningsView }) {
  if (!inn.byOver.length) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        No balls bowled in this innings yet.
      </ThemedText>
    );
  }
  return (
    <View style={styles.list}>
      {[...inn.byOver].reverse().map((o) => (
        <OverCard key={`${inn.index}-${o.number}`} o={o} inn={inn} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  card: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.card, borderWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  overNo: { fontSize: 16, lineHeight: 21, fontWeight: '800' },
  tabular: { fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pressed: { opacity: 0.8 },
  words: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, gap: 6 },
  word: { flexDirection: 'row', gap: Spacing.two },
  ballNo: { width: 34, fontVariant: ['tabular-nums'] },
  flex: { flex: 1 },
});
