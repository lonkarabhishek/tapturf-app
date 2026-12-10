import { api } from './api';
import { supabase } from './supabase';

export type Check = { name: string; ok: boolean; detail: string; ms: number };

// Nashik city centre, where TapTurf started: a fixed point so the check needs no location permission.
const NASHIK = { lat: 19.9975, lng: 73.7898 };

async function timed(name: string, fn: () => Promise<{ ok: boolean; detail: string }>): Promise<Check> {
  const t0 = Date.now();
  try {
    const r = await fn();
    return { name, ...r, ms: Date.now() - t0 };
  } catch (e) {
    return { name, ok: false, detail: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 };
  }
}

type NearBody = { turfs?: { name?: string }[] };
type BrowseBody = { live?: unknown[]; results?: { title?: string | null; teamA?: string; teamB?: string }[] };

function describe(r: Awaited<ReturnType<typeof api>>): string {
  return r.kind === 'offline' ? `No answer: ${r.error}` : `HTTP ${r.status}`;
}

export function runChecks(): Promise<Check[]> {
  return Promise.all([
    timed('Turfs near Nashik (tapturf.in API)', async () => {
      const r = await api<NearBody>(`/api/turfs/near?lat=${NASHIK.lat}&lng=${NASHIK.lng}`);
      if (r.kind !== 'ok') return { ok: false, detail: describe(r) };
      const turfs = r.body.turfs ?? [];
      return { ok: turfs.length > 0, detail: `${turfs.length} turfs. Nearest: ${turfs[0]?.name ?? 'none'}` };
    }),
    timed('Live matches (tapturf.in API)', async () => {
      const r = await api<BrowseBody>('/api/live/browse');
      if (r.kind !== 'ok') return { ok: false, detail: describe(r) };
      const live = r.body.live?.length ?? 0;
      const last = r.body.results?.[0];
      const lastName = last ? last.title || `${last.teamA} v ${last.teamB}` : 'none';
      return { ok: true, detail: `${live} live now. Latest result: ${lastName}` };
    }),
    timed('Games (Supabase, public read)', async () => {
      const { count, error } = await supabase.from('games').select('id', { count: 'exact', head: true });
      if (error) return { ok: false, detail: error.message };
      return { ok: true, detail: `${count ?? 0} games readable with the public key` };
    }),
  ]);
}
