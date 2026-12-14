import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/config';
import { supabase } from '@/lib/supabase';

/**
 * App turf views and Call / WhatsApp taps, counted exactly as the website counts them (the site owner, 14 Dec 2026,
 * "Yes to all 3": app use counts too). The same two public database functions the website's browser calls with the
 * anon key: log_turf_view (owners' page views, the map's Popular and Trending) and log_turf_contact_click (owners'
 * Call and WhatsApp counts, "Turfs you contacted"). Fire and forget; a failure changes nothing on screen. A view is
 * counted once per turf per app run. Sources are the website's own where they mean the same place.
 */
const viewed = new Set<string>();
const UUID = /^[0-9a-f-]{36}$/i;

function rpc(name: string, body: Record<string, unknown>) {
  void fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {});
}

export function countTurfView(turfId: string | null | undefined): void {
  if (!turfId || !UUID.test(turfId) || viewed.has(turfId)) return;
  viewed.add(turfId);
  rpc('log_turf_view', { p_turf_id: turfId });
}

/** source: where the tap happened, [a-z0-9_] up to 40 characters ("turf_bar", "slot_ask", "game_turf", "request_sheet"). */
export function countContactTap(turfId: string | null | undefined, kind: 'call' | 'whatsapp', source: string): void {
  if (!turfId || !UUID.test(turfId) || !/^[a-z0-9_]{1,40}$/.test(source)) return;
  void supabase()
    .auth.getSession()
    .then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      rpc('log_turf_contact_click', { p_turf_id: turfId, p_kind: kind, p_source: source, p_signed_in: !!uid, p_user_id: uid });
    })
    .catch(() => {});
}
