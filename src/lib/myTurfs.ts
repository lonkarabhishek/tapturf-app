import { useEffect, useState } from 'react';

import { readKey, writeKey } from '@/lib/store';

/**
 * Favourite and recently viewed turfs, as the website keeps them
 * (lib/myTurfs/store.ts): on this phone only, no account, never sent to
 * TapTurf. Each entry is a small copy of what a tile shows, so the lists
 * draw with no read; an entry is refreshed when its page is opened again.
 */

export type SavedTurf = { id: string; name: string; place: string; photo: string | null; at: number };

const FAV_KEY = 'tapturf_fav_turfs_v1';
const RECENT_KEY = 'tapturf_recent_turfs_v1';
const FAV_MAX = 50;
const RECENT_MAX = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function toSaved(v: unknown): SavedTurf | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const id = typeof o.id === 'string' && UUID.test(o.id) ? o.id : null;
  const name = line(o.name, 120);
  if (!id || !name) return null;
  const photo = typeof o.photo === 'string' && /^https:\/\/\S+$/.test(o.photo) && o.photo.length <= 700 ? o.photo : null;
  return { id, name, place: line(o.place, 120), photo, at: typeof o.at === 'number' && o.at > 0 ? o.at : 0 };
}

function parse(raw: string | null, max: number): SavedTurf[] {
  try {
    const v = JSON.parse(raw || '[]') as unknown;
    const seen = new Set<string>();
    return (Array.isArray(v) ? v : [])
      .map(toSaved)
      .filter((x): x is SavedTurf => !!x && !seen.has(x.id) && !!seen.add(x.id))
      .slice(0, max);
  } catch {
    return [];
  }
}

type Lists = { favs: SavedTurf[]; recent: SavedTurf[] };
let lists: Lists | null = null;
const listeners = new Set<(l: Lists) => void>();

async function load(): Promise<Lists> {
  if (lists) return lists;
  const [f, r] = await Promise.all([readKey(FAV_KEY), readKey(RECENT_KEY)]);
  lists = { favs: parse(f, FAV_MAX), recent: parse(r, RECENT_MAX) };
  return lists;
}

function set(next: Lists) {
  lists = next;
  void writeKey(FAV_KEY, JSON.stringify(next.favs));
  void writeKey(RECENT_KEY, JSON.stringify(next.recent));
  for (const l of listeners) l(next);
}

/** Both lists, kept up to date. Null until read. */
export function useMyTurfs(): Lists | null {
  const [l, setL] = useState<Lists | null>(lists);
  useEffect(() => {
    let live = true;
    listeners.add(setL);
    load().then((x) => live && setL(x));
    return () => {
      live = false;
      listeners.delete(setL);
    };
  }, []);
  return l;
}

/** Note a turf page was opened: to the top of Recently viewed, and its favourite's copy refreshed. */
export async function noteViewed(t: Omit<SavedTurf, 'at'>) {
  const entry = toSaved({ ...t, at: Date.now() });
  if (!entry) return;
  const cur = await load();
  set({
    favs: cur.favs.map((f) => (f.id === entry.id ? { ...entry, at: f.at } : f)),
    recent: [entry, ...cur.recent.filter((r) => r.id !== entry.id)].slice(0, RECENT_MAX),
  });
}

/** Save or unsave. True when it is now a favourite. */
export async function toggleFav(t: Omit<SavedTurf, 'at'>): Promise<boolean> {
  const cur = await load();
  if (cur.favs.some((f) => f.id === t.id)) {
    set({ ...cur, favs: cur.favs.filter((f) => f.id !== t.id) });
    return false;
  }
  const entry = toSaved({ ...t, at: Date.now() });
  if (!entry) return false;
  set({ ...cur, favs: [entry, ...cur.favs].slice(0, FAV_MAX) });
  return true;
}

export async function clearRecent() {
  const cur = await load();
  set({ ...cur, recent: [] });
}
