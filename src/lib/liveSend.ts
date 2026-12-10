import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';

import { API_BASE } from '@/config';
import { supabase } from '@/lib/supabase';
import { readKey, writeKey } from '@/lib/store';
import { LIVE_CODE_RE, LIVE_RETRY_MS, LIVE_SEND_EVERY_MS, LIVE_SEND_TIMEOUT_MS, liveUrl } from '@/shared/live/types';

/**
 * The scorer's side of a tapturf.in live link, following the website's
 * components/tools/scorer/live.ts: ask for a code (POST /api/live/new),
 * make a secret here, then send the whole match after each change
 * (PUT /api/live/<code>), at most once per LIVE_SEND_EVERY_MS, straight
 * away when the innings or match ends. Every edit gets a new rev. The code
 * and each send carry the Google sign-in; turning the link off (DELETE)
 * needs only the secret.
 */

export type LiveLink = { matchId: string; code: string; secret: string; rev: number; sentRev: number; closed?: boolean };
export type LiveState =
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'on'; link: LiveLink; synced: boolean; problem: string | null };

const LINK_KEY = 'tapturf_app_live_link_v1';
/** One saved link per tool: cricket match ids start with m, boards with b. */
const keyFor = (matchId: string) => `${LINK_KEY}_${matchId.charAt(0)}`;

/** The rev for a local edit: its time, but always past the last one (website nextRev). */
const nextRev = (rev: number, now: number) => Math.max(now, rev + 1);
const clock = () => Date.now();

const PROBLEMS: Record<string, string> = {
  login: 'Sign in again to keep sending. Scoring carries on here.',
  gone: 'This live link has closed. Start a new one to keep sharing.',
  forbidden: 'This live link belongs to another phone.',
  limit: 'Too many live links from this network. Try again later.',
  busy: 'TapTurf is busy right now. Retrying.',
  too_big: 'This match is too big to send.',
  bad: 'TapTurf could not read this match.',
  unavailable: 'TapTurf is not answering. Retrying.',
  network: 'No connection. Retrying.',
};

async function call(method: string, path: string, body: unknown, auth: boolean): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (auth) {
    const { data } = await supabase().auth.getSession();
    const t = data.session?.access_token;
    if (!t) return { status: 401, body: { error: 'login' } };
    headers.Authorization = `Bearer ${t}`;
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LIVE_SEND_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    let parsed: unknown = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    return { status: res.status, body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {} };
  } catch {
    return { status: 0, body: { error: 'network' } };
  } finally {
    clearTimeout(timer);
  }
}

export function liveLinkUrl(code: string): string {
  return liveUrl('https://www.tapturf.in', code);
}

/**
 * Keeps a match's live link in step with it. match: the scorer's current
 * match (any JSON the website's engine made), or null when there is none.
 * urgentKey: changes when an innings or the match ends, to send at once.
 * stamp: what to send for the match, made right before each send (a board
 * gets sentAt, the phone's clock, as the website's scoreboard does).
 */
export function useLiveLink(match: { id: string } | null, urgentKey: string, stamp?: (m: { id: string }) => unknown) {
  const [link, setLink] = useState<LiveLink | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);

  const linkRef = useRef<LiveLink | null>(null);
  const matchRef = useRef(match);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const lastStart = useRef(0);
  const fails = useRef(0);
  const stampRef = useRef(stamp);
  useEffect(() => {
    stampRef.current = stamp;
  }, [stamp]);
  // The latest send, for timers set inside send itself.
  const sendRef = useRef<() => void>(() => {});

  const save = useCallback((l: LiveLink | null) => {
    const old = linkRef.current;
    linkRef.current = l;
    setLink(l);
    const id = l?.matchId ?? old?.matchId;
    if (id) writeKey(keyFor(id), l ? JSON.stringify(l) : '');
  }, []);

  // The link saved for this match, once the match is read back after the app was closed.
  const matchId = match?.id ?? null;
  useEffect(() => {
    if (!matchId || linkRef.current?.matchId === matchId) return;
    let live = true;
    readKey(keyFor(matchId)).then((raw) => {
      if (!live || !raw) return;
      try {
        const l = JSON.parse(raw) as LiveLink;
        if (l && LIVE_CODE_RE.test(l.code) && l.matchId === matchId) {
          linkRef.current = l;
          setLink(l);
          // Edits made while it was not sent: send them now.
          if (l.rev > l.sentRev && !l.closed) setTimeout(() => sendRef.current(), 0);
        }
      } catch {
        /* an old or broken record: no link */
      }
    });
    return () => {
      live = false;
    };
  }, [matchId]);

  const send = useCallback(async () => {
    timer.current = null;
    const l = linkRef.current;
    const m = matchRef.current;
    if (!l || l.closed || !m || m.id !== l.matchId || l.rev <= l.sentRev || busy.current) return;
    busy.current = true;
    setInFlight(true);
    lastStart.current = clock();
    const sent = l.rev;
    const r = await call('PUT', `/api/live/${l.code}`, { secret: l.secret, match: stampRef.current ? stampRef.current(m) : m, rev: sent }, true);
    busy.current = false;
    setInFlight(false);
    const cur = linkRef.current;
    if (!cur || cur.code !== l.code) return;
    const err = typeof r.body.error === 'string' ? r.body.error : null;
    const serverRev = typeof r.body.rev === 'number' ? r.body.rev : undefined;
    let again = 0;
    if (r.status >= 200 && r.status < 300 && r.body.ok === true) {
      fails.current = 0;
      setProblem(null);
      save({ ...cur, sentRev: Math.max(cur.sentRev, serverRev ?? sent) });
    } else if (err === 'stale') {
      // The server has a newer rev than this send: only this phone writes, so go past it.
      const server = serverRev ?? sent;
      save(server === cur.rev ? { ...cur, sentRev: server } : { ...cur, rev: Math.max(cur.rev, server + 1) });
      again = 1;
    } else if (err === 'slow') {
      again = 1_000;
    } else if (err === 'gone' || err === 'forbidden') {
      setProblem(PROBLEMS[err]);
      save({ ...cur, closed: true });
    } else if (err === 'login' || err === 'too_big' || err === 'bad' || err === 'limit') {
      setProblem(PROBLEMS[err]);
    } else {
      setProblem(PROBLEMS[err ?? 'unavailable'] ?? PROBLEMS.unavailable);
      again = LIVE_RETRY_MS[Math.min(fails.current, LIVE_RETRY_MS.length - 1)];
      fails.current += 1;
    }
    const after = linkRef.current;
    if (again && after && !after.closed) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => sendRef.current(), again);
    } else if (after && after.rev > after.sentRev && !after.closed) {
      // Edits made while this send was out: the next send when the throttle allows.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => sendRef.current(), Math.max(0, lastStart.current + LIVE_SEND_EVERY_MS - clock()));
    }
  }, [save]);

  useEffect(() => {
    sendRef.current = () => void send();
  }, [send]);

  const schedule = useCallback(
    (urgent: boolean) => {
      if (timer.current) clearTimeout(timer.current);
      const wait = urgent ? 0 : Math.max(0, lastStart.current + LIVE_SEND_EVERY_MS - clock());
      timer.current = setTimeout(send, wait);
    },
    [send],
  );

  // Each change to the match is a new rev and a send.
  const lastUrgent = useRef(urgentKey);
  useEffect(() => {
    matchRef.current = match;
    const l = linkRef.current;
    if (!l || l.closed || !match || match.id !== l.matchId) return;
    const urgent = lastUrgent.current !== urgentKey;
    lastUrgent.current = urgentKey;
    save({ ...l, rev: nextRev(l.rev, clock()) });
    schedule(urgent);
  }, [match, urgentKey, save, schedule]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  /** Ask TapTurf for a link and send the match. login: the sign-in was refused. */
  const start = useCallback(async (): Promise<'ok' | 'login' | string> => {
    const m = matchRef.current;
    if (!m) return 'No match to share.';
    setStarting(true);
    setProblem(null);
    try {
      const r = await call('POST', '/api/live/new', undefined, true);
      const code = typeof r.body.code === 'string' && LIVE_CODE_RE.test(r.body.code) ? r.body.code : null;
      if (!code) {
        if (r.body.error === 'login') return 'login';
        return PROBLEMS[String(r.body.error)] ?? PROBLEMS.unavailable;
      }
      const secret = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
      save({ matchId: m.id, code, secret, rev: nextRev(0, clock()), sentRev: 0 });
      lastStart.current = 0;
      await send();
      return 'ok';
    } finally {
      setStarting(false);
    }
  }, [save, send]);

  /** Turn the link off for followers. Needs only the secret. */
  const stop = useCallback(async (): Promise<boolean> => {
    const l = linkRef.current;
    if (!l) return true;
    if (timer.current) clearTimeout(timer.current);
    const r = await call('DELETE', `/api/live/${l.code}`, { secret: l.secret }, false);
    const err = r.body.error;
    if ((r.status >= 200 && r.status < 300) || err === 'gone') {
      save(null);
      setProblem(null);
      return true;
    }
    setProblem(PROBLEMS[String(err)] ?? PROBLEMS.unavailable);
    return false;
  }, [save]);

  /** Forget the link without telling TapTurf (a new match). */
  const forget = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    save(null);
    setProblem(null);
  }, [save]);

  /** Try the latest again, after signing in. */
  const retry = useCallback(() => schedule(true), [schedule]);

  const state: LiveState = starting
    ? { kind: 'starting' }
    : link && match && link.matchId === match.id
      ? { kind: 'on', link, synced: link.rev <= link.sentRev && !inFlight, problem }
      : { kind: 'off' };
  return { state, problem, start, stop, forget, retry };
}
