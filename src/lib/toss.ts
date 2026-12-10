/**
 * The cricket toss: a fair coin. The website's toss (lib/tools/tossSim.ts)
 * also simulates the coin's 3D flight for CSS keyframes; the app only needs
 * the fair result and plays its own flip animation.
 */

export type Face = 'heads' | 'tails';

export function flip(random: () => number = Math.random): Face {
  return random() < 0.5 ? 'heads' : 'tails';
}
