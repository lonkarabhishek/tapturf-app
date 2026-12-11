import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { readAuction, settle } from '@/lib/auctionApi';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { AUCTION_EVENT, auctionTopic, type Auction } from '@/shared/auction/types';

/**
 * One auction kept current on the phone, the way the website's
 * components/auction/useAuction.ts does it: the auction's Realtime channel
 * sends "rev N" notes and each note only causes a read (nothing a stranger
 * sends can change what is shown); a poll covers missed notes, every 3 s
 * without the channel and every 12 s with it, only while the screen is open
 * and the app in front. When a running clock reaches zero the phone asks
 * the server to settle (it does it once, whoever asks). Countdowns use the
 * server's clock (the view's `now` at the time it was read).
 */

const MAX_REV = 1_000_000;
const clock = () => Date.now();

export function useAuction(code: string | null, first?: Auction | null) {
  const [view, setView] = useState<Auction | null>(first ?? null);
  const [gone, setGone] = useState(false);
  const [offline, setOffline] = useState(false);
  const [joined, setJoined] = useState(false);
  const [focused, setFocused] = useState(true);
  const [tick, setTick] = useState(0);
  // The server's time, as state: a value the screens redraw from (a call to serverNow() in render can be cached by the React Compiler and freeze the clock).
  const [now, setNow] = useState(() => clock());
  const revRef = useRef(first?.rev ?? 0);
  const offset = useRef(0);
  const busy = useRef(false);

  const take = useCallback((v: Auction | null) => {
    if (!v || v.rev < revRef.current) return;
    revRef.current = v.rev;
    offset.current = v.now - clock();
    setNow(v.now);
    setView(v);
    setOffline(false);
  }, []);

  const read = useCallback(
    async (rev?: number) => {
      if (!code || busy.current) return;
      busy.current = true;
      const r = await readAuction(code, rev);
      busy.current = false;
      if (r === 'gone') setGone(true);
      else if (r === null) setOffline(true);
      else take(r);
    },
    [code, take],
  );

  const serverNow = useCallback(() => clock() + offset.current, []);

  useEffect(() => {
    const t = setTimeout(() => void read(), 0);
    return () => clearTimeout(t);
  }, [read]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // The live channel: a note is only a nudge to read.
  useEffect(() => {
    if (!code || !focused) return;
    const client = supabase();
    const channel = client.channel(auctionTopic(code));
    channel
      .on('broadcast', { event: AUCTION_EVENT }, (msg) => {
        const rev = (msg.payload as { rev?: unknown } | undefined)?.rev;
        if (typeof rev === 'number' && Number.isSafeInteger(rev) && rev > revRef.current && rev < MAX_REV) void read(rev);
      })
      .subscribe((status) => {
        const on = status === 'SUBSCRIBED';
        setJoined(on);
        if (on) void read();
      });
    return () => {
      setJoined(false);
      void client.removeChannel(channel);
    };
  }, [code, focused, read]);

  // The poll.
  const removed = view?.status === 'removed';
  useEffect(() => {
    if (!code || !focused || removed || gone) return;
    const t = setInterval(
      () => {
        if (AppState.currentState === 'active') void read();
      },
      joined ? 12_000 : 3_000,
    );
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void read();
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [code, focused, joined, read, removed, gone]);

  // What the clock owes: ask the server a moment after zero.
  const live = view?.status === 'live' && !view.paused;
  const dueAt = live && view ? (view.lot ? (view.settings.autoSell ? view.lot.endsAt : null) : view.nextAt) : null;
  useEffect(() => {
    if (!code || dueAt === null || !focused) return;
    let off = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const startRev = revRef.current;
    const ask = async () => {
      if (off || revRef.current !== startRev) return;
      const r = await settle(code);
      if (off) return;
      if (r.rev !== null && r.rev > revRef.current) void read(r.rev);
      else if (++tries < 6 && revRef.current === startRev) timer = setTimeout(ask, 900 + Math.random() * 600);
    };
    timer = setTimeout(ask, Math.max(0, dueAt - serverNow()) + 150 + Math.random() * 500);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [code, dueAt, focused, read, serverNow]);

  // A running clock redraws a few times a second.
  const ticking = !!(live && view && (view.lot?.endsAt || view.nextAt));
  useEffect(() => {
    if (!ticking || !focused) return;
    const t = setInterval(() => {
      setTick((n) => n + 1);
      setNow(clock() + offset.current);
    }, 200);
    return () => clearInterval(t);
  }, [ticking, focused]);

  return { view, gone, offline, joined, read, take, serverNow, tick, now };
}

/**
 * The phone feels the auction while you watch: a new bid taps, a player
 * sold celebrates (to your team) or bumps (to another), unsold is a warning,
 * and being outbid on the bid screen is a warning too. Nothing is felt for
 * the first read, only for changes after it.
 */
export function useAuctionFeel(view: Auction | null, myTeam?: number | null) {
  const before = useRef<Auction | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = view;
    if (!view || !was || view.rev <= was.rev) return;
    if (view.last && view.last.id !== was.last?.id) {
      if (view.last.k === 'unsold') haptic.warning();
      else if (myTeam == null || view.last.team === myTeam) haptic.celebrate();
      else haptic.bump();
      return;
    }
    if (view.status === 'done' && was.status !== 'done') return haptic.success();
    const lot = view.lot;
    if (lot && was.lot && lot.player === was.lot.player && lot.bids > was.lot.bids) {
      if (myTeam != null && was.lot.team === myTeam && lot.team !== myTeam) haptic.warning();
      else if (myTeam == null || lot.team !== myTeam) haptic.tap();
    }
  }, [view, myTeam]);
}
