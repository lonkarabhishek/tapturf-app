import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { fetchAuctionViews, fetchViews } from '@/lib/siteCounts';
import { auctionViewsLabel, viewsLabel } from '@/lib/views';

/**
 * "142 unique views" on a live score or a tournament, the website's own count of the website and the app together
 * (src/lib/views.ts); "39,476 views" on an auction, its website page's total since 5 Dec 2026 (auctionViewsOf). Read
 * when it opens and once a minute while it is open; nothing shows before the first view.
 */
/** onDark: on a dark card, as the tournament's header. */
export function ViewsLine({ kind, code, onDark }: { kind: 'live' | 'tournament' | 'auction'; code: string; onDark?: boolean }) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const read = () =>
      void (kind === 'auction' ? fetchAuctionViews(code).then((n) => (n === null ? null : (auctionViewsLabel(n) ?? ''))) : fetchViews(kind, code).then((v) => (v ? (viewsLabel(v) ?? '') : null))).then(
        (l) => live && l !== null && setLabel(l),
      );
    read();
    const t = setInterval(read, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [kind, code]);
  if (!label) return null;
  return (
    <ThemedText type="small" themeColor="textSecondary" style={[styles.line, onDark && styles.dark]} accessibilityLabel={label}>
      {label}
    </ThemedText>
  );
}

const styles = StyleSheet.create({ line: { fontVariant: ['tabular-nums'] }, dark: { color: 'rgba(255,255,255,0.78)', marginTop: 2 } });
