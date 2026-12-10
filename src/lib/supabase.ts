import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { secureStorage } from './secureStorage';

/**
 * One Supabase client for the whole app, as the website keeps one browser
 * client (lib/supabase/client.ts there). It is used for:
 *  - public reads the website also does with the anon key (games, lineups);
 *  - the Google sign-in session (Phase 2), whose access token is the Bearer
 *    token the tapturf.in API accepts.
 *
 * detectSessionInUrl is off, as on the website: a native app has no page URL.
 */
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Supabase's own advice for React Native: refresh tokens only while the app
// is in the foreground, so a backgrounded phone does not keep waking up.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
