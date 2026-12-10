import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/config';

/**
 * One shared Supabase client, as the website keeps one (lib/supabase/client.ts),
 * so auth refreshes never contend for the same lock.
 *
 * Only public reads go here (games, game_requests, game_participants), as
 * lib/queries/games.ts does on the web. Every write and every private read
 * goes through the tapturf.in API (src/lib/api.ts).
 *
 * No session is kept yet: sign-in comes in a later phase, on a development
 * build, and will store the session in expo-secure-store.
 */
let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}
