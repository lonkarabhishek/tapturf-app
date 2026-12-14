import { API_BASE } from '@/config';

/**
 * The tapturf.in API, called the way the website calls it: JSON, and when
 * signed in, `Authorization: Bearer <token>` (a Firebase ID token for phone
 * sign-ins or a Supabase access token for Google; see the website's
 * lib/account/identity.ts).
 *
 * Sign-in is not built yet, so getToken returns null and only public
 * routes are called.
 */

export type GetToken = () => Promise<string | null>;

let getToken: GetToken = async () => null;

/** Sign-in sets this once it exists. */
export function setTokenSource(source: GetToken) {
  getToken = source;
}

export type ApiResult<T> =
  | { ok: true; status: number; body: T }
  | {
      ok: false;
      status: number;
      error: string;
      reason?: string;
      field?: string;
      problem?: string;
      /** The refusal's own JSON, for routes that answer { r: ... } (Ready to Play, invites). */
      data?: unknown;
    };

const TIMEOUT_MS = 15_000;

export async function api<T>(path: string, init: RequestInit & { auth?: boolean; timeoutMs?: number } = {}): Promise<ApiResult<T>> {
  const { auth, headers, timeoutMs, ...rest } = init;
  const h = new Headers(headers);
  h.set('Accept', 'application/json');
  if (rest.body && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
  if (auth) {
    const token = await getToken();
    if (!token) return { ok: false, status: 401, error: 'Please sign in first.' };
    h.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs ?? TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: h,
      signal: controller.signal,
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const msg = (body as { error?: unknown } | null)?.error;
      const reason = (body as { reason?: unknown } | null)?.reason;
      const field = (body as { field?: unknown } | null)?.field;
      const problem = (body as { problem?: unknown } | null)?.problem;
      return {
        ok: false,
        status: res.status,
        error: typeof msg === 'string' ? msg : `Request failed (${res.status})`,
        ...(typeof reason === 'string' ? { reason } : {}),
        ...(typeof field === 'string' ? { field } : {}),
        ...(typeof problem === 'string' ? { problem } : {}),
        data: body,
      };
    }
    return { ok: true, status: res.status, body: body as T };
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      error: aborted ? 'TapTurf took too long to answer.' : 'No connection. Check your internet and try again.',
    };
  } finally {
    clearTimeout(timer);
  }
}
