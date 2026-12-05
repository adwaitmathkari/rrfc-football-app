import type { Position, PublicUser } from '../api/types';

type Player = Pick<PublicUser, 'id' | 'positions' | 'wins' | 'losses' | 'draws'>;

/**
 * How strong a player looks, 0–1: their win rate (a draw counts half), pulled towards 0.5 when
 * they've played few games, so new players and guests count as average rather than as 0% or 100%.
 */
export const rating = (p: Player): number => (p.wins + 0.5 * p.draws + 1) / (p.wins + p.losses + p.draws + 2);

/** Blue's share of the two teams' combined rating, e.g. 0.52. 0.5 when either side is empty. */
export function blueShare(blue: Player[], white: Player[]): number {
  const b = blue.reduce((s, p) => s + rating(p), 0);
  const w = white.reduce((s, p) => s + rating(p), 0);
  return b > 0 && w > 0 ? b / (b + w) : 0.5;
}

const TRIES = 3000;
const SHORTLIST = 6;
const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'ATT'];

/** Lower is fairer: rating gap, plus uneven main positions, plus a big penalty for a team with no keeper when there are two. */
function unfairness(blue: Player[], white: Player[]): number {
  const gap = Math.abs(blue.reduce((s, p) => s + rating(p), 0) - white.reduce((s, p) => s + rating(p), 0));
  let positions = 0;
  for (const pos of POSITIONS) {
    const b = blue.filter((p) => p.positions[0] === pos).length;
    const w = white.filter((p) => p.positions[0] === pos).length;
    positions += Math.abs(b - w) * 0.15;
    if (pos === 'GK' && b + w >= 2 && (b === 0 || w === 0)) positions += 5;
  }
  return gap + positions;
}

const key = (ids: string[]) => [...ids].sort().join(',');

/**
 * Suggests fair Blue/White teams. Tries many random splits, keeps the fairest few, and picks one of
 * those at random, so asking again gives a different (still fair) answer. `avoid` is the current
 * Blue team, which is skipped when another fair option exists.
 */
export function suggestTeams(players: Player[], avoid: string[] = [], random = Math.random): { blue: string[]; white: string[] } {
  const avoidKeys = new Set([key(avoid), key(players.map((p) => p.id).filter((id) => !avoid.includes(id)))]);
  const best: { score: number; blue: Player[]; white: Player[]; k: string }[] = [];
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
    // A split and its mirror image are the same teams
    const k = [key(blue.map((p) => p.id)), key(white.map((p) => p.id))].sort().join('|');
    if (best.some((b) => b.k === k)) continue;
    const score = unfairness(blue, white);
    if (best.length < SHORTLIST || score < best[best.length - 1].score) {
      best.push({ score, blue, white, k });
      best.sort((a, b) => a.score - b.score);
      if (best.length > SHORTLIST) best.pop();
    }
  }
  // Only options nearly as fair as the best one; skip the current teams if possible
  const fair = best.filter((b) => b.score <= best[0].score + 0.15);
  const fresh = fair.filter((b) => !avoidKeys.has(key(b.blue.map((p) => p.id))));
  const pool = fresh.length > 0 ? fresh : fair;
  const pick = pool[Math.floor(random() * pool.length)] ?? { blue: [], white: [] };
  return { blue: pick.blue.map((p) => p.id), white: pick.white.map((p) => p.id) };
}
