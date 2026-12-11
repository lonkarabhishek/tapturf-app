import Supercluster from 'supercluster';

import type { MapTurf } from '@/lib/mapData';
import { addBubbleSum, averagePrice, bubbleSum } from '@/shared/map/clusters';

/**
 * Turf pins grouped into count bubbles, as the website's /map does with
 * Supercluster: each bubble knows how many turfs it holds, their average
 * hourly price (only turfs that list one: lib/map/clusters.ts), how many are
 * trending, and the hottest Popular level inside it. Pure (no React Native),
 * so it can be checked on its own.
 */

export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

type Props = { i: number; ps: number; pn: number; tn: number; hl: number };
type Sum = { ps: number; pn: number; tn: number; hl: number };

export type Bubble = { kind: 'bubble'; id: number; lat: number; lng: number; count: number; avg: number | null; trending: number; heat: number };
export type Pin = { kind: 'pin'; turf: MapTurf; lat: number; lng: number; trend: number | null; heat: number };
export type Spot = Bubble | Pin;

export type Index = { sc: Supercluster<Props, Sum>; turfs: MapTurf[]; trend: Map<string, number>; heat: Map<string, number> };

export function buildIndex(turfs: MapTurf[], trend: Map<string, number>, heat: Map<string, number>): Index {
  const sc = new Supercluster<Props, Sum>({
    radius: 64,
    maxZoom: 15,
    map: (p) => ({ ps: p.ps, pn: p.pn, tn: p.tn, hl: p.hl }),
    reduce: (acc, p) => {
      addBubbleSum(acc, p);
      acc.hl = Math.max(acc.hl, p.hl);
    },
  });
  sc.load(
    turfs.map((t, i) => {
      const s = bubbleSum(t.hourly, trend.has(t.k));
      return { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [t.lng, t.lat] }, properties: { i, ...s, hl: heat.get(t.k) ?? 0 } };
    }),
  );
  return { sc, turfs, trend, heat };
}

/** The map's zoom level for a region (web map tiles: 360 degrees of longitude at zoom 0). */
export function zoomOf(r: Region): number {
  return Math.max(0, Math.min(20, Math.log2(360 / Math.max(r.longitudeDelta, 1e-6))));
}

/** A region centred on a point at a zoom. */
export function regionAt(lat: number, lng: number, zoom: number, aspect = 1.6): Region {
  const longitudeDelta = 360 / 2 ** zoom;
  return { latitude: lat, longitude: lng, longitudeDelta, latitudeDelta: longitudeDelta * aspect * Math.cos((lat * Math.PI) / 180) };
}

export function spotsIn(index: Index, r: Region): Spot[] {
  const west = r.longitude - r.longitudeDelta / 2;
  const east = r.longitude + r.longitudeDelta / 2;
  const south = Math.max(-85, r.latitude - r.latitudeDelta / 2);
  const north = Math.min(85, r.latitude + r.latitudeDelta / 2);
  const z = Math.floor(zoomOf(r));
  const raw = index.sc.getClusters([Math.max(-180, west), south, Math.min(180, east), north], z);
  return raw.map((f) => {
    const [lng, lat] = f.geometry.coordinates;
    const p = f.properties as Partial<Supercluster.ClusterProperties> & Partial<Props> & Partial<Sum>;
    if (p.cluster) {
      return { kind: 'bubble', id: p.cluster_id as number, lat, lng, count: p.point_count ?? 0, avg: averagePrice({ ps: p.ps, pn: p.pn }), trending: p.tn ?? 0, heat: p.hl ?? 0 };
    }
    const turf = index.turfs[p.i as number];
    return { kind: 'pin', turf, lat, lng, trend: index.trend.get(turf.k) ?? null, heat: index.heat.get(turf.k) ?? 0 };
  });
}

/** The zoom a bubble opens to when tapped. */
export function openZoom(index: Index, id: number): number {
  try {
    return Math.min(17, index.sc.getClusterExpansionZoom(id));
  } catch {
    return 14;
  }
}
