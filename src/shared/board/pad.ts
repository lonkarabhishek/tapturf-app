// From the website repo lonkarabhishek/turfer at 9f93c54: stamp, guardMs, padParts (components/tools/board/logic.ts lines 14-39)
// and mmss, clockLabel, timeUp (components/board/BoardClock.tsx lines 15-37). Copied unchanged but for imports. Keep in step with them.
import { clockMs } from "./index";
import type { BoardEvent, BoardView, PadAction, Side } from "./types";

export const other = (s: Side): Side => (s === "a" ? "b" : "a");

/** Every event of a tap carries the tap's wall clock: minutes and the clock come from it, never from when a sheet closed. */
export function stamp(e: BoardEvent, now: number): BoardEvent {
  return { ...e, at: now } as BoardEvent;
}

/** A second tap this soon does nothing. Rally points get longer: no rally is that short, and a laggy re-tap on a mid-range phone would add a phantom point. */
export const TAP_GUARD_MS = 250;
export const RALLY_GUARD_MS = 500;
export const guardMs = (a: Pick<PadAction, "event">) => (a.event.type === "point" && !a.event.how && !a.event.value ? RALLY_GUARD_MS : TAP_GUARD_MS);

/** The pad's actions by where they go: each side's column (or half), each side's timeout strip, and the match-wide ones by id. */
export type PadParts = { a: PadAction[]; b: PadAction[]; timeout: Record<Side, PadAction | null>; wide: Map<string, PadAction> };

export function padParts(pad: readonly PadAction[]): PadParts {
  const parts: PadParts = { a: [], b: [], timeout: { a: null, b: null }, wide: new Map() };
  for (const p of pad) {
    if (p.side === null) parts.wide.set(p.id, p);
    // Timeouts sit in a strip under each side, never inside the half a point tap lands on.
    else if (p.event.type === "timeout") parts.timeout[p.side] = p;
    else parts[p.side].push(p);
  }
  return parts;
}


/** 7:05 from ms. up: rounded down (a clock reads 0:59 until a full minute is done); down: rounded up, so 0:00 means time is up. */
function mmss(ms: number, up: boolean): string {
  const t = Math.max(0, up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** The clock as people read it: football runs on through the halves (52:10) and writes stoppage time after the half (20:00 +2:13); basketball counts down. Null with no clock. */
export function clockLabel(view: BoardView, now: number): string | null {
  const c = view.clock;
  if (!c) return null;
  const shown = clockMs(view, now) ?? c.ms;
  if (c.down) return mmss(shown, false);
  if (c.limitMs !== null && shown > c.limitMs) return `${mmss(c.baseMs + c.limitMs, true)} +${mmss(shown - c.limitMs, true)}`;
  return mmss(c.baseMs + shown, true);
}

/** The period's time is up: a down clock at 0:00, or an up clock past the period's length (stoppage time). */
export function timeUp(view: BoardView, now: number): boolean {
  const c = view.clock;
  if (!c) return false;
  const shown = clockMs(view, now) ?? c.ms;
  return c.down ? shown <= 0 : c.limitMs !== null && shown >= c.limitMs;
}
