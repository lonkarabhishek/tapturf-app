// The expiry rule, copied from the website repo lonkarabhishek/turfer, tapturf-next/lib/utils/game.ts (lines 7-51) at 9f93c54.
// Only change: the Game type import is replaced by the two fields it reads. Keep in step with it.
type Game = { date: string; start_time: string | null };

// Game dates and start times are stored as India wall-clock values
// ("2026-10-19", "19:00"). Every comparison below reads them in IST
// explicitly, so the server (UTC on Vercel) and the visitor's browser
// agree on what is today, what is expired and what "Tomorrow" means.
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" as a day count since 1970-01-01, or NaN. */
function dayOf(date: string | null | undefined): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "");
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS : NaN;
}

/** Today's date in India as a day count. */
function istDay(now: number): number {
  return Math.floor((now + IST_MS) / DAY_MS);
}

/** "HH:MM[:SS]" as minutes after midnight, or NaN. */
function minutesOf(time: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  return m ? +m[1] * 60 + +m[2] : NaN;
}

/** The instant a wall-clock IST date and time happen. */
function istInstant(day: number, minutes: number): number {
  return day * DAY_MS + minutes * 60_000 - IST_MS;
}

export function isGameExpired(game: Pick<Game, "date" | "start_time">, now: number = Date.now()): boolean {
  const day = dayOf(game.date);
  if (Number.isNaN(day)) return false;
  const today = istDay(now);
  if (day < today) return true;
  if (day === today) {
    const start = minutesOf(game.start_time);
    // 30-minute buffer after kickoff.
    if (!Number.isNaN(start)) return istInstant(day, start) < now - 30 * 60_000;
  }
  return false;
}

export function filterNonExpiredGames<T extends Pick<Game, "date" | "start_time">>(games: T[], now: number = Date.now()): T[] {
  return games.filter((g) => !isGameExpired(g, now));
}
