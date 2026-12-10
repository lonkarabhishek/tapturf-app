import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/config';

/**
 * One shared Supabase client, as the website keeps one (lib/supabase/client.ts),
 * so auth refreshes never contend for the same lock.
 *
 * Only public reads go here (games, game_requests, game_participants), as
 * lib/queries/games.ts does on the web. Every write and every private read
 * goes through the tapturf.in API (src/lib/api.ts).
 *
 * The Google sign-in (src/lib/auth.ts) keeps its session here, on the
 * phone, with the PKCE flow so the browser hop hands back a one-time code,
 * never the tokens themselves.
 */
let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        // Server rendering of the web build has no storage.
        storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    });
  }
  return client;
}
