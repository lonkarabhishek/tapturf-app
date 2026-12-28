import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';

import { Loading } from '@/components/notice';
import { setMode, setVenue, useMode } from '@/lib/owner';

/**
 * Where the morning reminder to mark free hours opens (20270201_slot_push.sql on the website; the site owner, 28 Dec
 * 2026: "for owners, send out daily notifications through app for them to add their slots availability"): Manage
 * mode, on the turf the reminder names when it is one of theirs, then the Schedule tab, where the hours are marked.
 * Anyone who may not manage a turf lands on Home.
 */
export default function OpenSlots() {
  const { turf } = useLocalSearchParams<{ turf?: string }>();
  const { ready, owner } = useMode();
  const ids = useMemo(() => (owner?.venues ?? []).map((v) => v.id), [owner]);
  useEffect(() => {
    if (!ready) return;
    if (!ids.length) {
      router.replace('/');
      return;
    }
    if (turf && ids.includes(turf)) setVenue(turf);
    setMode('manage');
    router.replace('/schedule');
  }, [ready, ids, turf]);
  return <Loading kind="turf" />;
}
