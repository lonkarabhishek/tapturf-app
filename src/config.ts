/**
 * Where the app talks to: the same tapturf.in API and Supabase project as
 * the website (tapturf-next). Both values are public by design: the website
 * ships the same URL and anon key to every browser (NEXT_PUBLIC_SUPABASE_*).
 * Never put the Supabase service key, or any other secret, in this app.
 *
 * EXPO_PUBLIC_* variables override them at bundle time, e.g. to point a
 * test build at a Vercel preview.
 */

/** www, not the bare domain: tapturf.in answers every path with a 307 to www, and a redirect can drop the Authorization header. */
export const API_BASE = process.env.EXPO_PUBLIC_API_BASE ?? 'https://www.tapturf.in';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://hwfsbpzercuoshodmnuf.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3ZnNicHplcmN1b3Nob2RtbnVmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNjMxODMsImV4cCI6MjA3MTYzOTE4M30.XCWCIZ2B3UxvaMbmLyCntkxTCnjfeobW7PTblpqfwbo';
