import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { COUNT_UP, TOSS_TOTAL_URL, countUpAt, parseTotal, totalLine, totalNumber, withSeen, type TossTotal } from '@/shared/tools/tossTotal';

/**
 * The quiet toss counter over the Cricket toss (the site owner, 22 Dec 2026: "In app, can we also add toss counts like
 * on the web?"): "1,570 tosses flipped on TapTurf since Oct 2026", the same number and words as tapturf.in's toss page
 * (shared/tools/tossTotal.ts, GET /api/tools/toss-total, a shared copy at most about half a minute old). Asked once
 * when the screen opens; its line's height is kept from the start, so nothing moves when the number comes, and nothing
 * is shown if it does not (or while it is under 100). It counts up on arrival unless the phone asks for less motion.
 *
 * mine: the tosses finished on this screen that TapTurf counts. The app counts a toss only while signed in
 * (lib/toolUse.ts sends nothing for a guest), so a guest's flips don't add to the line: the number would only drop again
 * on the next visit. The highest number shown is kept for this app run, so reopening the screen never shows less.
 */

/** The most this app run has shown (the website keeps it per tab). */
let seenThisRun = 0;
const noteSeen = (n: number) => {
  seenThisRun = Math.max(seenThisRun, n);
};

export function TossCount({ mine }: { mine: number }) {
  const theme = useTheme();
  const [total, setTotal] = useState<TossTotal | null>(null);
  const [rising, setRising] = useState<number | null>(null);

  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    void (async () => {
      const r = await api<unknown>(TOSS_TOTAL_URL);
      const answer = r.ok ? parseTotal(r.body) : null;
      const got = answer ? withSeen(answer, seenThisRun ? String(seenThisRun) : null) : null;
      if (gone || !got || !totalLine(got)) return;
      setTotal(got);
      const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (gone || still) return;
      const began = Date.now();
      setRising(countUpAt(got.n, 0));
      timer = setInterval(() => {
        const elapsed = Date.now() - began;
        if (elapsed >= COUNT_UP.ms) {
          if (timer) clearInterval(timer);
          setRising(null);
        } else setRising(countUpAt(got.n, elapsed));
      }, 32);
    })();
    return () => {
      gone = true;
      if (timer) clearInterval(timer);
    };
  }, []);

  const line = totalLine(total, mine);
  const shown = total && line ? total.n + mine : null;
  // What is on the screen now is the least this app run shows from here on.
  useEffect(() => {
    if (shown !== null) noteSeen(shown);
  }, [shown]);
  return (
    <View style={styles.row}>
      {line ? (
        <ThemedText type="small" style={[styles.line, { color: theme.textSecondary }]} accessibilityLabel={`${line.n}${line.words}${line.since}`}>
          <ThemedText type="smallBold" style={[styles.n, { color: theme.text }]}>
            {rising !== null && mine === 0 ? totalNumber(rising) : line.n}
          </ThemedText>
          {line.words}
          {line.since}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 20, alignItems: 'center', justifyContent: 'center' },
  line: { textAlign: 'center', fontSize: 13, lineHeight: 20 },
  n: { fontSize: 13, lineHeight: 20, fontVariant: ['tabular-nums'] },
});
