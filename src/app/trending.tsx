import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/button';
import { HotList } from '@/components/hot-list';
import { Segmented } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/lib/haptics';
import { whereAmI } from '@/lib/location';
import { loadMapTurfs, type MapTurf } from '@/lib/map';
import { readKey } from '@/lib/store';
import { CITY_KEY, hotIndia, hotNear, placeAll, type Hot } from '@/lib/turfList';
import { CITIES } from '@/shared/cities';

type Where = { lat: number; lng: number; label: string };

/**
 * Trending: Near you (up to 20: India's top 10 of the week within 60 km, then the most viewed nearby over 30 days,
 * lib/turfList.ts hotNear) or India (the top 10 most viewed of the last 7 days, /api/map/trending). Opened from a turf
 * page's Trending badge and from See all on the Turfs tab. Where "near" is: the city passed in, else the phone's
 * location if already allowed (no prompt), else the city last picked on Turfs.
 */
export default function TrendingScreen() {
  const params = useLocalSearchParams<{ view?: string; city?: string }>();
  const [view, setView] = useState<'near' | 'india'>(params.view === 'india' ? 'india' : 'near');
  const [where, setWhere] = useState<Where | null>(null);
  const [finding, setFinding] = useState(true);
  const [asking, setAsking] = useState(false);
  const [denied, setDenied] = useState(false);
  const [all, setAll] = useState<MapTurf[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState<Hot[] | null>(null);
  const [india, setIndia] = useState<Hot[] | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const t = await loadMapTurfs();
      if (!live) return;
      if (t) setAll(t);
      else setFailed(true);
    })();
    void (async () => {
      const passed = CITIES.find((c) => c.id === params.city);
      let w: Where | null = passed ? { lat: passed.lat, lng: passed.lng, label: passed.label } : null;
      if (!w) {
        const here = await whereAmI(false);
        if (here && here !== 'denied') w = { ...here, label: 'you' };
      }
      if (!w) {
        const id = await readKey(CITY_KEY);
        const c = CITIES.find((x) => x.id === id);
        if (c) w = { lat: c.lat, lng: c.lng, label: c.label };
      }
      if (!live) return;
      setWhere(w);
      setFinding(false);
      if (!w && params.view !== 'near') setView('india');
    })();
    return () => {
      live = false;
    };
  }, [params.city, params.view]);

  const placed = useMemo(() => (all && where ? placeAll(all, where) : null), [all, where]);
  useEffect(() => {
    let live = true;
    if (placed) void hotNear(placed, 20).then((h) => live && setNear(h));
    if (all) void hotIndia(all, where).then((h) => live && setIndia(h));
    return () => {
      live = false;
    };
  }, [placed, all, where]);

  const locate = async () => {
    setAsking(true);
    const here = await whereAmI(true);
    setAsking(false);
    if (here === 'denied') setDenied(true);
    else if (here) setWhere({ ...here, label: 'you' });
  };

  const nearTitle = where ? (where.label === 'you' ? 'Near you' : `Near ${where.label}`) : 'Near you';
  return (
    <Screen title="Trending" subtitle="The turfs players are looking at most on TapTurf.">
      <Segmented
        options={[
          { value: 'near', label: nearTitle },
          { value: 'india', label: 'India' },
        ]}
        value={view}
        onChange={(v) => {
          haptic.select();
          setView(v);
        }}
      />
      {failed && !all ? <Notice title="Could not load trending turfs" body="Check your connection and open this page again." /> : null}
      {view === 'near' ? (
        finding || (where && !near && !failed) ? (
          <Loading kind="turfs" />
        ) : !where ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Share your location once to see what is trending around you. It is not stored. Or pick your city on the Turfs tab.
            </ThemedText>
            <Button label="Use my location" onPress={locate} loading={asking} />
            {denied ? (
              <ThemedText type="small" themeColor="textSecondary">
                Location is off for TapTurf. Turn it on in Settings, or see India.
              </ThemedText>
            ) : null}
          </>
        ) : near && near.length ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              India&apos;s top 10 of this week within 60 km come first, then the most viewed turfs within 25 km over the last 30 days.
            </ThemedText>
            <HotList hot={near} />
          </>
        ) : near ? (
          <Notice title="Nothing trending close by yet" body="No turf within 25 km is among the most viewed on TapTurf." actionLabel="See trending in India" onRetry={() => setView('india')} />
        ) : null
      ) : india ? (
        india.length ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              The 10 most viewed turf pages on TapTurf in the last 7 days.
            </ThemedText>
            <HotList hot={india} />
          </>
        ) : (
          <Notice title="Not enough views yet" body="TapTurf shows India's trending turfs once enough players have looked this week." />
        )
      ) : !failed ? (
        <Loading kind="turfs" />
      ) : null}
    </Screen>
  );
}
