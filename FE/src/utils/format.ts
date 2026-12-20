import type { Game } from '../api/types';
import { spotCount } from './half';

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };

/** "2026-11-08" -> "Sat, 8 Nov 2026" */
/** "6 Dec" for a YYYY-MM-DD date. */
export const shortDate = (date: string): string =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const formatDate = (date: string): string =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { ...DAY_FORMAT, year: 'numeric' });

/** "Today", "Tomorrow", "Yesterday", else "Thu, 10 Dec", in the viewer's time zone. */
export function relativeDay(d: Date): string {
  const today = new Date();
  const dayOffset = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      (24 * 60 * 60_000),
  );
  return { 0: 'Today', 1: 'Tomorrow', [-1]: 'Yesterday' }[dayOffset] ?? d.toLocaleDateString(undefined, DAY_FORMAT);
}

/** "Today, 1:30 am" */
export const kickOff = (iso: string): string => {
  const d = new Date(iso);
  return `${relativeDay(d)}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};

/** When an RRFC game starts. Games are played in India, so their times are IST (as in the backend's time.ts). */
export const gameStartsAt = (g: Pick<Game, 'date' | 'timeFrom'>): Date => new Date(`${g.date}T${g.timeFrom}:00+05:30`);

/** Played: it has a score, or its end time has passed. */
export const gameDone = (g: Game): boolean =>
  g.score !== null || gameStartsAt({ date: g.date, timeFrom: g.timeTo }) <= new Date();

export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export type Team = 'blue' | 'white';
export type Outcome = 'W' | 'L' | 'D';

/** True once every squad player is on Blue or White and both teams have someone. */
export const teamsComplete = (g: Pick<Game, 'players' | 'team1' | 'team2'>): boolean =>
  g.team1.length > 0 && g.team2.length > 0 && g.team1.length + g.team2.length === g.players.length;

/** "Blue 7 v White 7", or how many are in while teams aren't picked. */
export const squadLine = (g: Game): string =>
  teamsComplete(g)
    ? `Blue ${spotCount(g.team1, g.half)} v White ${spotCount(g.team2, g.half)}`
    : `${g.players.length} players · teams not picked`;

export const teamOf = (game: Game, userId: string): Team | null =>
  game.team1.includes(userId) ? 'blue' : game.team2.includes(userId) ? 'white' : null;

export function outcomeFor(game: Game, userId: string): Outcome | null {
  const team = teamOf(game, userId);
  if (!game.score || !team) return null;
  const diff = game.score.team1 - game.score.team2;
  if (diff === 0) return 'D';
  return (diff > 0) === (team === 'blue') ? 'W' : 'L';
}

/** Value for <input type="datetime-local">, in the browser's local time. */
export function toDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
