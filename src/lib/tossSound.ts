import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useState } from 'react';

import { audioMode } from '@/lib/auctionSound';
import { readKey, writeKey } from '@/lib/store';

/**
 * The coin toss's sounds (the site owner, 15 Dec 2026: "toss, why doesnt it has sound"): a flick as the coin goes up
 * and a clink as it lands, made by scripts/make-toss-sounds.py. On unless turned off with the toss screen's Sound
 * button (kept on the phone). Unlike the auction's, they follow the phone's silent switch: with it on, the toss is quiet.
 */
type TossSound = 'flick' | 'land';
const FILES: Record<TossSound, number> = {
  flick: require('../../assets/sounds/toss-flick.wav'),
  land: require('../../assets/sounds/toss-land.wav'),
};
const KEY = 'tapturf_toss_sound_v1';
const players: Partial<Record<TossSound, AudioPlayer>> = {};

function play(name: TossSound) {
  try {
    audioMode(false);
    const p = (players[name] ??= createAudioPlayer(FILES[name]));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    /* no audio here: stay quiet */
  }
}

export function useTossSound(): { on: boolean; toggle: () => void; play: (name: TossSound) => void } {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let live = true;
    void readKey(KEY).then((v) => live && setOn(v !== '0'));
    return () => {
      live = false;
    };
  }, []);
  const toggle = useCallback(() => {
    setOn((was) => {
      void writeKey(KEY, was ? '0' : '1');
      return !was;
    });
  }, []);
  const playIfOn = useCallback((name: TossSound) => on && play(name), [on]);
  return { on, toggle, play: playIfOn };
}
