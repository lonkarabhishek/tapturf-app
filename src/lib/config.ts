/**
 * Where the app talks to: the same places the website (lonkarabhishek/turfer,
 * tapturf-next) talks to from the browser.
 *
 * - API_BASE: the website's API routes. tapturf.in answers 307 to www, so the
 *   app calls www directly and skips the redirect on every request.
 * - SUPABASE_URL / SUPABASE_ANON_KEY: the website's NEXT_PUBLIC_SUPABASE_URL and
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY. The anon key is public by design (the website
 *   ships it in its browser code); row level security decides what it can read.
 *   Never put the service key in the app.
 *
 * EXPO_PUBLIC_* variables, when set at bundle time, override these, so a
 * local or staging API can be tried without a code change.
 */
export const API_BASE = (process.env.EXPO_PUBLIC_API_BASE ?? 'https://www.tapturf.in').replace(/\/+$/, '');

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://hwfsbpzercuoshodmnuf.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3ZnNicHplcmN1b3Nob2RtbnVmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNjMxODMsImV4cCI6MjA3MTYzOTE4M30.XCWCIZ2B3UxvaMbmLyCntkxTCnjfeobW7PTblpqfwbo';

/** Sent on every API call so the website can tell app traffic from web traffic later (plan, backend item 9). */
export const CLIENT_HEADER = { 'X-Client': 'tapturf-app' } as const;
