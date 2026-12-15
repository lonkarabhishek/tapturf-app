import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

import { readKey, writeKey } from '@/lib/store';
import { clockLeft } from '@/shared/auction/rules';
import type { Auction } from '@/shared/auction/types';

/**
 * The auction room's sounds, as the website plays them
 * (components/auction/sound.ts and Stage.tsx useStageSounds): the gavel
 * when sound is turned on, a bid, a player coming up, sold, unsold, and a
 * tick in each of the clock's last five seconds. The website makes them in
 * the browser; here they are the same recipes rendered to files
 * (scripts/make-auction-sounds.py). Off until turned on; the choice is kept
 * on the phone.
 */

export type SoundName = 'gavel' | 'sold' | 'unsold' | 'bid' | 'tick' | 'open';

const FILES: Record<SoundName, number> = {
  gavel: require('../../assets/sounds/gavel.wav'),
  sold: require('../../assets/sounds/sold.wav'),
  unsold: require('../../assets/sounds/unsold.wav'),
  bid: require('../../assets/sounds/bid.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  open: require('../../assets/sounds/open.wav'),
};

const SOUND_KEY = 'tapturf_auction_sound_v1';
const players: Partial<Record<SoundName, AudioPlayer>> = {};

/**
 * The phone's audio mode is one for the whole app, so each sound says which it needs: the auction's (turned on by
 * hand) plays even with the silent switch on, as a speaker in the room would; the toss's (on by default) follows it.
 */
let silentOk: boolean | null = null;
export function audioMode(playInSilent: boolean): void {
  if (silentOk === playInSilent) return;
  silentOk = playInSilent;
  setAudioModeAsync({ playsInSilentMode: playInSilent }).catch(() => {});
}

function playSound(name: SoundName) {
  try {
    audioMode(true);
    const p = (players[name] ??= createAudioPlayer(FILES[name]));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    /* no audio on this device: stay quiet */
  }
}

export function useSound(): { on: boolean; toggle: () => void; play: (name: SoundName) => void } {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    readKey(SOUND_KEY).then((v) => {
      if (live) setOn(v === '1');
    });
    return () => {
      live = false;
    };
  }, []);
  const toggle = useCallback(() => {
    setOn((was) => {
      const now = !was;
      void writeKey(SOUND_KEY, now ? '1' : '0');
      if (now) playSound('gavel');
      return now;
    });
  }, []);
  const play = useCallback(
    (name: SoundName) => {
      if (on) playSound(name);
    },
    [on],
  );
  return { on, toggle, play };
}

/** Plays the room's sounds as things happen (website useStageSounds): a hammer, a player coming up, a bid, the last five seconds. */
export function useStageSounds(a: Auction | null, now: number, play: (n: SoundName) => void) {
  const bidKey = a?.lot ? `${a.lot.no}:${a.lot.bid ?? 0}` : '';
  const lotNo = a?.lot?.no ?? 0;
  const lastId = a?.last?.id ?? 0;
  const lastKind = a?.last?.k ?? null;
  const hasBid = a?.lot?.bid != null;
  const was = useRef<{ bidKey: string; lotNo: number; last: number; sec: number } | null>(null);
  useEffect(() => {
    // The first view only sets where things stand: nothing plays for what was already there.
    if (!was.current) {
      if (a) was.current = { bidKey, lotNo, last: lastId, sec: -1 };
      return;
    }
    const w = was.current;
    if (lastId && lastId !== w.last) play(lastKind === 'sold' ? 'sold' : 'unsold');
    else if (lotNo && lotNo !== w.lotNo) play('open');
    else if (bidKey && bidKey !== w.bidKey && hasBid) play('bid');
    w.bidKey = bidKey;
    w.lotNo = lotNo;
    w.last = lastId;
  }, [a, bidKey, lotNo, lastId, lastKind, hasBid, play]);
  const left = a ? clockLeft(a.lot, a.paused, now) : null;
  const sec = left !== null && a && !a.paused && a.lot ? Math.ceil(left / 1000) : -1;
  useEffect(() => {
    const w = was.current;
    if (!w) return;
    if (sec !== w.sec && sec >= 1 && sec <= 5) play('tick');
    w.sec = sec;
  }, [sec, play]);
}
