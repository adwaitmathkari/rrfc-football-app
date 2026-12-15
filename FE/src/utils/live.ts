import type { Game, Goal } from '../api/types';
import { gameStartsAt, teamsComplete } from './format';

/** The live screen is offered from 30 minutes before kick-off until 3 hours after the game ends. */
const OPEN_BEFORE_MS = 30 * 60 * 1000;
const OPEN_AFTER_MS = 3 * 60 * 60 * 1000;

const endsAt = (g: Game) => new Date(`${g.date}T${g.timeTo}:00+05:30`);

/** True while a game with picked teams is about to start, on, or just finished and not yet at full time. */
export function isLiveNow(game: Game, now = new Date()): boolean {
  if (game.fullTime || !teamsComplete(game) || game.players.length === 0) return false;
  const t = now.getTime();
  return t >= gameStartsAt(game).getTime() - OPEN_BEFORE_MS && t <= endsAt(game).getTime() + OPEN_AFTER_MS;
}

/** True once the game has kicked off (goals can be recorded). */
export const hasKickedOff = (game: Game, now = new Date()) => now >= gameStartsAt(game);

/** Minute of the game a goal came in, counted from kick-off ("12'"); empty if before kick-off. */
export function goalMinute(game: Game, goal: Goal): string {
  const mins = Math.floor((new Date(goal.at).getTime() - gameStartsAt(game).getTime()) / 60000) + 1;
  return mins > 0 ? `${mins}'` : '';
}

/** A short buzz on phones and watches that support it. */
export const buzz = (ms = 60) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // not supported
  }
};
