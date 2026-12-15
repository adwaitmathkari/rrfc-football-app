import type { Game } from '../api/types';
import { gameStartsAt, type Outcome, outcomeFor } from './format';

const FORM_LENGTH = 5;

/** Each player's last 5 results (W/D/L), oldest first, from games that have a score. */
export function recentForm(games: Game[]): Map<string, Outcome[]> {
  const played = games
    .filter((g) => g.score)
    .sort((a, b) => gameStartsAt(a).getTime() - gameStartsAt(b).getTime());
  const form = new Map<string, Outcome[]>();
  for (const game of played) {
    for (const id of [...game.team1, ...game.team2]) {
      const outcome = outcomeFor(game, id);
      if (!outcome) continue;
      const list = form.get(id) ?? [];
      list.push(outcome);
      if (list.length > FORM_LENGTH) list.shift();
      form.set(id, list);
    }
  }
  return form;
}

/** How many times each player has been (joint) Man of the Match. */
export function motmCounts(games: Game[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const g of games) for (const id of g.motm?.winners ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
