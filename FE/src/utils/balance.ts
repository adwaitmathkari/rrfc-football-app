import type { Position, PublicUser } from '../api/types';

/** Players not rated by the admins yet count as this. */
export const DEFAULT_RATING = 6;

/** `rating` is the base rating (1–10): the admins' rating moved by results since. Form isn't used for teams yet. */
export type Player = Pick<PublicUser, 'id' | 'positions'> & { rating: number };

const rating = (p: Player): number => p.rating;

/**
 * A team's combined rating. Totals, not averages, on purpose: with an odd squad the extra player
 * is an advantage, so the bigger side should be the slightly weaker one.
 */
const strength = (team: Player[]): number => team.reduce((s, p) => s + rating(p), 0);

/** A team's average rating, e.g. 6.4 (0 for an empty team). */
export const averageRating = (team: Player[]): number => (team.length > 0 ? strength(team) / team.length : 0);

const TRIES = 3000;
const SHORTLIST = 6;
const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'ATT'];

/** One player's main position out of balance costs about as much as this many rating points. */
const POSITION_WEIGHT = 0.3;
/** Splits within this much of the fairest count as fair too, so Shuffle has options. */
const FAIR_MARGIN = 0.3;

/** Lower is fairer: rating gap, plus uneven main positions, plus a big penalty for a team with no keeper when there are two. */
function unfairness(blue: Player[], white: Player[]): number {
  let score = Math.abs(strength(blue) - strength(white));
  for (const pos of POSITIONS) {
    const b = blue.filter((p) => p.positions[0] === pos).length;
    const w = white.filter((p) => p.positions[0] === pos).length;
    score += Math.abs(b - w) * POSITION_WEIGHT;
    if (pos === 'GK' && b + w >= 2 && (b === 0 || w === 0)) score += 5;
  }
  return score;
}

/**
 * Adds a few players to teams that are already set (e.g. a rematch), trying every way to place
 * them and keeping the fairest. Meant for a handful of players (2 players = 4 options).
 */
export function placeNewcomers(blue: Player[], white: Player[], newcomers: Player[]): { blue: string[]; white: string[] } {
  let best = { score: Infinity, blue, white };
  for (let mask = 0; mask < 1 << newcomers.length; mask++) {
    const b = [...blue, ...newcomers.filter((_, i) => mask & (1 << i))];
    const w = [...white, ...newcomers.filter((_, i) => !(mask & (1 << i)))];
    // Keep team sizes within one of each other
    const score = unfairness(b, w) + (Math.abs(b.length - w.length) > 1 ? 5 : 0);
    if (score < best.score) best = { score, blue: b, white: w };
  }
  return { blue: best.blue.map((p) => p.id), white: best.white.map((p) => p.id) };
}

/** Same key for a split and its mirror image (Blue and White swapped). */
const splitKey = (blue: string[], white: string[]) => [[...blue].sort().join(','), [...white].sort().join(',')].sort().join('|');

/**
 * Suggests fair Blue/White teams. Tries many random splits, keeps the fairest few, and picks one of
 * those at random, so asking again gives a different (still fair) answer. `current` (the teams on
 * screen) is skipped when another fair option exists.
 */
export function suggestTeams(
  players: Player[],
  current: { blue: string[]; white: string[] } = { blue: [], white: [] },
  random = Math.random,
): { blue: string[]; white: string[] } {
  const currentKey = splitKey(current.blue, current.white);
  const best: { score: number; blue: Player[]; white: Player[]; key: string }[] = [];
  for (let t = 0; t < TRIES; t++) {
    const shuffled = [...players];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // With an odd squad, either team may get the extra player
    const blueSize = shuffled.length % 2 === 0 || random() < 0.5 ? Math.floor(shuffled.length / 2) : Math.ceil(shuffled.length / 2);
    const blue = shuffled.slice(0, blueSize);
    const white = shuffled.slice(blueSize);
    const score = unfairness(blue, white);
    if (best.length === SHORTLIST && score >= best[best.length - 1].score) continue;
    const key = splitKey(blue.map((p) => p.id), white.map((p) => p.id));
    if (best.some((b) => b.key === key)) continue;
    best.push({ score, blue, white, key });
    best.sort((a, b) => a.score - b.score);
    if (best.length > SHORTLIST) best.pop();
  }
  // Only options nearly as fair as the best one; skip the teams already on screen if possible
  const fair = best.filter((b) => b.score <= best[0].score + FAIR_MARGIN);
  const fresh = fair.filter((b) => b.key !== currentKey);
  const pool = fresh.length > 0 ? fresh : fair;
  const pick = pool[Math.floor(random() * pool.length)] ?? { blue: [], white: [] };
  return { blue: pick.blue.map((p) => p.id), white: pick.white.map((p) => p.id) };
}
