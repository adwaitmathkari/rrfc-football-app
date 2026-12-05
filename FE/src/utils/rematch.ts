import type { Game } from '../api/types';
import { gameStartsAt } from './format';

/**
 * How many players may differ for a game to count as a rematch: at most this many of today's players
 * new, and at most this many from the old game missing. Admins pick 0–4 in the team picker; it's
 * remembered on their device.
 */
export const DEFAULT_CAP = 2;
export const MAX_CAP = 4;
const CAP_KEY = 'rrfc-rematch-cap';

export function loadRematchCap(): number {
  const n = Number(localStorage.getItem(CAP_KEY));
  return localStorage.getItem(CAP_KEY) !== null && Number.isInteger(n) && n >= 0 && n <= MAX_CAP ? n : DEFAULT_CAP;
}

export const saveRematchCap = (cap: number) => localStorage.setItem(CAP_KEY, String(cap));
const LOOKBACK_DAYS = 60;
const MIN_SQUAD = 4;

export interface Rematch {
  /** The latest scored game with (nearly) the same players */
  game: Game;
  /** Today's players who were on Blue / White in that game */
  blue: string[];
  white: string[];
  /** Today's players who weren't in that game; the balancer places them */
  newcomers: string[];
  /** Results of every recent game with (nearly) these same two teams, counted from these sides' point of view */
  series: { blue: number; white: number; draws: number };
}

const missingFrom = (ids: string[], from: Set<string>) => ids.filter((id) => !from.has(id)).length;

/** Same two teams give or take `cap` players a side; returns which side of `g` is our Blue, or null. */
function sameMatchup(g: Game, blue: string[], white: string[], cap: number): 'team1' | 'team2' | null {
  const close = (a: string[], b: string[]) => missingFrom(a, new Set(b)) + missingFrom(b, new Set(a)) <= cap;
  if (close(g.team1, blue) && close(g.team2, white)) return 'team1';
  if (close(g.team2, blue) && close(g.team1, white)) return 'team2';
  return null;
}

/**
 * Looks for the latest scored game in the last 2 months that today's squad could replay: at most
 * `cap` of today's players weren't in it, and at most `cap` of its players aren't here today.
 */
export function findRematch(squad: string[], gameId: string, past: Game[], cap = DEFAULT_CAP, now = new Date()): Rematch | null {
  if (squad.length < MIN_SQUAD) return null;
  const since = now.getTime() - LOOKBACK_DAYS * 864e5;
  const today = new Set(squad);
  const recent = past
    .filter((g) => g.id !== gameId && g.score && gameStartsAt(g).getTime() >= since && gameStartsAt(g) < now)
    .sort((a, b) => gameStartsAt(b).getTime() - gameStartsAt(a).getTime());
  const game = recent.find((g) => {
    const played = [...g.team1, ...g.team2];
    return missingFrom(squad, new Set(played)) <= cap && missingFrom(played, today) <= cap;
  });
  if (!game) return null;
  const blue = game.team1.filter((id) => today.has(id));
  const white = game.team2.filter((id) => today.has(id));
  const played = new Set([...game.team1, ...game.team2]);
  const series = { blue: 0, white: 0, draws: 0 };
  for (const g of recent) {
    const ours = sameMatchup(g, game.team1, game.team2, cap);
    if (!ours || !g.score) continue;
    const [b, w] = ours === 'team1' ? [g.score.team1, g.score.team2] : [g.score.team2, g.score.team1];
    if (b > w) series.blue++;
    else if (w > b) series.white++;
    else series.draws++;
  }
  return { game, blue, white, newcomers: squad.filter((id) => !played.has(id)), series };
}
