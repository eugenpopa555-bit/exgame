export const RANK_PAGE_SIZE = 30;

export type ScoreRow = { id: string; status: string; points_status: string; points: number | null };

export function verifiedRanking<T extends ScoreRow>(rows: T[]) {
  return rows.filter((row): row is T & { points: number } => row.status === "approved" && row.points_status === "verified" && row.points !== null && Number.isFinite(row.points) && row.points >= 0)
    .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
}

export function nextPositionProgress(points: number, above: number | null) {
  if (above === null) return { percent: 100, gap: 0 };
  const gap = Math.max(0, above - points);
  return { percent: above > 0 ? Math.min(100, Math.max(0, points / above * 100)) : 100, gap };
}

export function aheadFilter(row: { id: string; points: number }) {
  return `points.gt.${row.points},and(points.eq.${row.points},id.lt.${row.id})`;
}