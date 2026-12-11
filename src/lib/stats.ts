import { api } from '@/lib/api';
import { careerOf, readStatRows, type Career, type StatRow } from '@/shared/stats/career';
import { readImported, type Imported } from '@/shared/stats/imported';

/**
 * The signed-in player's own cricket stats (GET /api/me/stats, the
 * website's lib/stats/routes.ts): every match scored ball by ball on the
 * TapTurf Live Cricket Scorer with the live link on where they were tagged,
 * and the numbers they brought from CricHeroes (their own word, always
 * shown apart and labelled). Taking a match out (POST) stays on the
 * website for now.
 */
export type MyStats = { rows: StatRow[]; career: Career; imported: Imported | null };

export async function fetchMyStats(): Promise<{ ok: true; data: MyStats } | { ok: false; login: boolean; error: string }> {
  const r = await api<{ rows?: unknown; imported?: unknown }>('/api/me/stats', { auth: true });
  if (!r.ok) return { ok: false, login: r.status === 401, error: r.error };
  const rows = readStatRows(r.body.rows);
  return { ok: true, data: { rows, career: careerOf(rows), imported: readImported(r.body.imported ?? null) } };
}
