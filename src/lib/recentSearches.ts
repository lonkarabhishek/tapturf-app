import { useCallback, useEffect, useState } from 'react';

import { readKey, writeKey } from '@/lib/store';

/**
 * Recent searches, kept on this phone only and never sent anywhere (the site owner, 16 Dec 2026: "Show recent
 * searches, always on the phone"). One list per search box (`box`), newest first, 8 at most, each 2 to 40 characters.
 */
const MAX = 8;
const keyOf = (box: string) => `tapturf_recent_searches_v1_${box}`;

function clean(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2 && x.length <= 40).slice(0, MAX);
}

export function useRecentSearches(box: 'all' | 'live'): { recent: string[]; remember: (q: string) => void; clear: () => void } {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void readKey(keyOf(box)).then((v) => {
      try {
        if (live) setRecent(clean(JSON.parse(v || '[]')));
      } catch {
        /* a broken list is an empty one */
      }
    });
    return () => {
      live = false;
    };
  }, [box]);
  const remember = useCallback(
    (q: string) => {
      const t = q.replace(/\s+/g, ' ').trim();
      if (t.length < 2 || t.length > 40) return;
      // Merged with what is stored now, so a search made before the list was first read never wipes it.
      void readKey(keyOf(box)).then((v) => {
        let stored: string[] = [];
        try {
          stored = clean(JSON.parse(v || '[]'));
        } catch {
          /* a broken list is an empty one */
        }
        const next = [t, ...stored.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX);
        void writeKey(keyOf(box), JSON.stringify(next));
        setRecent(next);
      });
    },
    [box],
  );
  const clear = useCallback(() => {
    setRecent([]);
    void writeKey(keyOf(box), '[]');
  }, [box]);
  return { recent, remember, clear };
}
