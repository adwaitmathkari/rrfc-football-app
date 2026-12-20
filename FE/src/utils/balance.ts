/** Players not rated by the admins yet count as this. */
export const DEFAULT_RATING = 6;

/** A team's average rating, e.g. 6.4 (0 for an empty team). `share`: 1, or 0.5 for a half game. */
export function averageRating(team: { rating: number; share: number }[]): number {
  const size = team.reduce((s, p) => s + p.share, 0);
  return size > 0 ? team.reduce((s, p) => s + p.rating * p.share, 0) / size : 0;
}
