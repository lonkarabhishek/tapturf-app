import { api } from '@/lib/api';

/**
 * Tool uses for medals (website feature 27, POST /api/tools/use): "started" and "finished" for the counted tools, so a
 * signed-in player earns the tool medals (Keeping Score, Heads or Tails, Team Sheet, Match Report, On Air, Kit Bag...)
 * from the app as on tapturf.in. Sent only while signed in (api's auth: no token, no request), so a guest sends
 * nothing and the app keeps no device tag. Never waited on; a failure changes nothing on screen.
 */
export type CountedTool = 'live_scorer' | 'live_scoreboard' | 'scorecard_maker' | 'toss' | 'nrr_calculator' | 'team_generator';

const SLUG = /^[a-z0-9-]{1,24}$/;
const sent = new Set<string>();

/** once: a key that makes the same use go once per app run (a match id, a screen visit). */
export function logToolUse(tool: CountedTool, event: 'started' | 'finished', extra: { detail?: string; code?: string | null; once?: string } = {}): void {
  if (extra.once) {
    const k = `${tool}:${event}:${extra.once}`;
    if (sent.has(k)) return;
    sent.add(k);
  }
  const body: Record<string, string> = { tool, event };
  if (extra.detail && SLUG.test(extra.detail)) body.detail = extra.detail;
  if (extra.code && (tool === 'live_scorer' || tool === 'live_scoreboard')) body.code = extra.code;
  void api('/api/tools/use', { method: 'POST', auth: true, body: JSON.stringify(body) }).catch(() => {});
}
