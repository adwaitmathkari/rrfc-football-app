import { type Game, hasScore } from './repositories/games.js';
import type { User } from './repositories/users.js';
import { gameStartsAt } from './time.js';

/** Every rating stays between these. (Admins give 3 to 8; results can take it further.) */
export const MIN_RATING = 1;
export const MAX_RATING = 10;
/** Players without a base rating yet count as this. */
export const DEFAULT_RATING = 6;
/**
 * How far a result moves the base. It doesn't fade and has no limit (other than 1 to 10), so a player
 * who keeps beating the odds climbs: +0.15 for a win between even teams, less as their team becomes the
 * favourite. Ten wins in a row add about 0.9 to the base (about 1.1 to the rating, with form).
 */
const BASE_STEP = 0.3;
/** How far a result moves form, how much old form fades each game, and its limit. */
const FORM_STEP = 0.15;
const FORM_FADE = 0.9;
const FORM_CAP = 0.5;

export interface PlayerRating {
  /**
   * The base: the admins' rating plus what results have added since they rated.
   * Null if not rated yet (then 6 is used, and results don't move it until the admins rate).
   */
  base: number | null;
  /** How much results have moved the base since the admins last rated (0 if not rated) */
  fromResults: number;
  form: number;
  /** base (or 6) + form, between 1 and 10 */
  rating: number;
  /** Results of their last 5 games, oldest first */
  last5: ('W' | 'D' | 'L')[];
  games: number;
  lastPlayed: string | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Replays every scored game in order. Before each game, each team's chance of winning comes from the
 * players' average ratings; afterwards each player's form moves by FORM_STEP × (result − expected),
 * after fading the old form, and the base by BASE_STEP × (result − expected) for games after the admins
 * last rated them (earlier games were already in the admins' minds). So a surprise win counts for more
 * than an expected one. A new admin rating replaces the base, and results build from there again.
 * Someone who played half a game counts half in their team's average, and moves (and fades) half as much.
 */
export function computeRatings(users: User[], games: Game[]): Map<string, PlayerRating> {
  const ratedAt = new Map(users.flatMap((u) => (u.ratedAt ? [[u.id, new Date(u.ratedAt).getTime()] as const] : [])));
  const out = new Map<string, PlayerRating>(
    users.map((u) => [
      u.id,
      { base: u.baseRating ?? null, fromResults: 0, form: 0, rating: u.baseRating ?? DEFAULT_RATING, last5: [], games: 0, lastPlayed: null },
    ]),
  );
  const get = (id: string) => {
    let r = out.get(id);
    if (!r) {
      r = { base: null, fromResults: 0, form: 0, rating: DEFAULT_RATING, last5: [], games: 0, lastPlayed: null };
      out.set(id, r);
    }
    return r;
  };
  const value = (r: PlayerRating) => clamp((r.base ?? DEFAULT_RATING) + r.form, MIN_RATING, MAX_RATING);
  /** Average weighted by time played, so two players sharing a spot count as one */
  const avg = (ids: string[], share: (id: string) => number) =>
    ids.reduce((s, id) => s + value(get(id)) * share(id), 0) / ids.reduce((s, id) => s + share(id), 0);

  const scored = games
    .filter((g) => hasScore(g) && g.team1.length > 0 && g.team2.length > 0)
    .sort((a, b) => gameStartsAt(a.date, a.timeFrom).getTime() - gameStartsAt(b.date, b.timeFrom).getTime());
  for (const g of scored) {
    const startsAt = gameStartsAt(g.date, g.timeFrom).getTime();
    const half = new Set(g.half?.flat());
    const share = (id: string) => (half.has(id) ? 0.5 : 1);
    const s1 = g.scoreTeam1 ?? 0;
    const s2 = g.scoreTeam2 ?? 0;
    const blueExpected = 1 / (1 + 10 ** ((avg(g.team2, share) - avg(g.team1, share)) / 2));
    const blueResult = s1 === s2 ? 0.5 : s1 > s2 ? 1 : 0;
    for (const [team, diff, result] of [
      [g.team1, blueResult - blueExpected, s1 > s2 ? 'W' : s1 < s2 ? 'L' : 'D'],
      [g.team2, blueExpected - blueResult, s2 > s1 ? 'W' : s2 < s1 ? 'L' : 'D'],
    ] as const) {
      for (const id of team) {
        const r = get(id);
        r.form = clamp(r.form * FORM_FADE ** share(id) + FORM_STEP * diff * share(id), -FORM_CAP, FORM_CAP);
        if (r.base !== null && startsAt >= (ratedAt.get(id) ?? Infinity)) {
          const moved = clamp(r.base + BASE_STEP * diff * share(id), MIN_RATING, MAX_RATING);
          r.fromResults += moved - r.base;
          r.base = moved;
        }
        r.last5 = [...r.last5, result].slice(-5);
        r.games++;
        r.lastPlayed = g.date;
      }
    }
  }
  for (const r of out.values()) {
    if (r.base !== null) r.base = round2(r.base);
    r.fromResults = round2(r.fromResults);
    r.form = round2(r.form);
    r.rating = round2(value(r));
  }
  return out;
}
