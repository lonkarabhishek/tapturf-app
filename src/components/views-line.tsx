import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { fetchViews } from '@/lib/siteCounts';
import { viewsLabel, type ViewCount } from '@/lib/views';

/**
 * "142 unique views" on a live score or a tournament, the website's own count of the website and the app together
 * (src/lib/views.ts). Read when it opens and once a minute while it is open; nothing shows before the first view.
 */
/** onDark: on a dark card, as the tournament's header. */
export function ViewsLine({ kind, code, onDark }: { kind: 'live' | 'tournament'; code: string; onDark?: boolean }) {
  const [c, setC] = useState<ViewCount | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void fetchViews(kind, code).then((v) => live && v && setC(v));
    read();
    const t = setInterval(read, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [kind, code]);
  const label = viewsLabel(c);
  if (!label) return null;
  return (
    <ThemedText type="small" themeColor="textSecondary" style={[styles.line, onDark && styles.dark]} accessibilityLabel={label}>
      {label}
    </ThemedText>
  );
}

const styles = StyleSheet.create({ line: { fontVariant: ['tabular-nums'] }, dark: { color: 'rgba(255,255,255,0.78)', marginTop: 2 } });
