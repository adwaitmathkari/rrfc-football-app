import type { Game } from '../api/types';
import { gameStartsAt, outcomeFor } from './format';
import { spotsOf } from './half';

export type Span = 'last10' | 'all';

export interface PairRecord {
  playerId: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Draws count half; 0 to 1 */
  winRate: number;
}

/** Fewer games than this together (or against) and a pair isn't ranked: one lucky game says little. */
export const MIN_GAMES: Record<Span, number> = { last10: 2, all: 3 };

/**
 * One player's record with each teammate (same team) and against each rival (other team), from scored
 * games. "Last 10" means that player's own last 10 games. Someone they swapped with isn't a teammate for
 * that game: they were never on the pitch together.
 */
export function teammatesAndRivals(games: Game[], playerId: string, span: Span) {
  const played = games
    .filter((g) => g.score && outcomeFor(g, playerId))
    .sort((a, b) => gameStartsAt(b).getTime() - gameStartsAt(a).getTime());
  const used = span === 'last10' ? played.slice(0, 10) : played;

  const withMap = new Map<string, PairRecord>();
  const againstMap = new Map<string, PairRecord>();
  const add = (map: Map<string, PairRecord>, id: string, outcome: 'W' | 'D' | 'L') => {
    const r = map.get(id) ?? { playerId: id, games: 0, wins: 0, draws: 0, losses: 0, winRate: 0 };
    r.games++;
    if (outcome === 'W') r.wins++;
    else if (outcome === 'D') r.draws++;
    else r.losses++;
    r.winRate = (r.wins + r.draws / 2) / r.games;
    map.set(id, r);
  };
  for (const g of used) {
    const outcome = outcomeFor(g, playerId)!;
    const mine = g.team1.includes(playerId) ? g.team1 : g.team2;
    const theirs = mine === g.team1 ? g.team2 : g.team1;
    const spot = spotsOf(mine, g.half).find((s) => s.includes(playerId))!;
    for (const id of mine) if (!spot.includes(id)) add(withMap, id, outcome);
    for (const id of theirs) add(againstMap, id, outcome);
  }

  const min = MIN_GAMES[span];
  const ranked = (map: Map<string, PairRecord>, best: boolean) =>
    [...map.values()]
      .filter((r) => r.games >= min)
      .sort((a, b) => (best ? b.winRate - a.winRate : a.winRate - b.winRate) || b.games - a.games);

  return {
    games: used.length,
    /** Best win rate together first */
    teammates: ranked(withMap, true),
    /** Toughest first: your lowest win rate against them */
    rivals: ranked(againstMap, false),
  };
}
