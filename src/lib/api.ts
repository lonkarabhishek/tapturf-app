import { currentToken } from './auth';
import { API_BASE, CLIENT_HEADER } from './config';

/**
 * Calls to the tapturf.in API routes, the way the website's browser code
 * makes them: JSON in and out, and for account routes the sign-in token in
 * `Authorization: Bearer <token>`.
 *
 * The answer keeps three cases apart, as the website's routes do:
 *   ok       the route answered 2xx
 *   status   the route answered with an error status (401 means sign in again,
 *            503 means "could not check right now", never "signed out")
 *   offline  no answer at all (no network, timeout)
 */
export type ApiResult<T> =
  | { kind: 'ok'; status: number; body: T }
  | { kind: 'status'; status: number; body: unknown }
  | { kind: 'offline'; error: string };

export type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** 'none': never send a token (public reads). 'optional': send it when signed in. 'required': fail with 401 locally when signed out. */
  auth?: 'none' | 'optional' | 'required';
  timeoutMs?: number;
  signal?: AbortSignal;
};

const DEFAULT_TIMEOUT_MS = 15_000;

export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<ApiResult<T>> {
  const { method = 'GET', body, auth = 'none', timeoutMs = DEFAULT_TIMEOUT_MS } = opts;
  const headers: Record<string, string> = { Accept: 'application/json', ...CLIENT_HEADER };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (auth !== 'none') {
    const t = await currentToken();
    if ('token' in t) headers.Authorization = `Bearer ${t.token}`;
    else if (auth === 'required') {
      return 'none' in t
        ? { kind: 'status', status: 401, body: { error: 'sign_in' } }
        : { kind: 'offline', error: 'Could not read your sign-in right now.' };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  opts.signal?.addEventListener('abort', () => controller.abort());

  try {
    const res = await fetch(apiUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    return res.ok ? { kind: 'ok', status: res.status, body: parsed as T } : { kind: 'status', status: res.status, body: parsed };
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    return { kind: 'offline', error: aborted ? 'The request timed out.' : e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
  }
}
