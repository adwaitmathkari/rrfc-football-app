import type { DirectoryEntry, Game } from '../api/types';
import { formatDate, gameDone, shortDate, teamsComplete } from './format';
import { spotCount, spotName, spotsOf } from './half';
import { mapsLink } from './upi';

export type SharePart = 'when' | 'where' | 'maps' | 'teams' | 'score' | 'pay';

/** What this game's message can include, in message order. */
export function shareParts(game: Game, turf?: DirectoryEntry): { part: SharePart; label: string }[] {
  return [
    { part: 'when', label: 'Date and time' },
    { part: 'where', label: 'Turf name' },
    ...(turf ? [{ part: 'maps' as const, label: 'Maps link' }] : []),
    { part: 'teams', label: teamsComplete(game) ? 'Teams' : 'Squad' },
    ...(game.score ? [{ part: 'score' as const, label: 'Final score' }] : []),
    ...(turf?.upiId ? [{ part: 'pay' as const, label: 'Payment details' }] : []),
  ];
}

/**
 * Ticked to start with: everything but the maps link, whose big preview buries the teams in WhatsApp.
 * Payment only once the game is done, since turfs are paid after playing.
 */
export const defaultShareParts = (game: Game, turf?: DirectoryEntry): Set<SharePart> =>
  new Set(
    shareParts(game, turf)
      .map((p) => p.part)
      .filter((p) => p !== 'maps' && (p !== 'pay' || gameDone(game))),
  );

/** WhatsApp-formatted game summary (*bold* is WhatsApp markup) with the chosen parts. */
export function gameShareText(
  game: Game,
  nameOf: (userId: string) => string,
  turf: DirectoryEntry | undefined,
  on: Set<SharePart>,
): string {
  const team = (ids: string[]) => spotsOf(ids, game.half).map((s) => spotName(s, game.half, nameOf)).join(', ');
  const count = (ids: string[]) => spotCount(ids, game.half);

  const top = ['⚽ *RRFC game*'];
  if (on.has('when')) top.push(`📅 ${formatDate(game.date)} · ${game.timeFrom}–${game.timeTo}`);
  if (on.has('where')) top.push(`📍 ${turf?.name ?? game.location}`);
  if (on.has('maps') && turf) top.push(`🗺️ ${mapsLink(turf)}`);

  const teams: string[] = [];
  if (on.has('teams')) {
    if (game.rematchOf) teams.push(`🔁 Rematch of ${shortDate(game.rematchOf.date)}`);
    if (teamsComplete(game)) {
      teams.push(`🔵 *Blue (${count(game.team1)})*: ${team(game.team1)}`, `⚪ *White (${count(game.team2)})*: ${team(game.team2)}`);
    } else {
      teams.push(`👥 *Squad (${count(game.players)})*: ${team(game.players)}`, '_Teams to be picked_');
    }
    if (game.half?.length) teams.push(`_${game.half.some((s) => s.length === 2) ? '/ = swapping, half the game each' : '½ = half the game'}_`);
  }

  const score = on.has('score') && game.score ? [`🏁 *Final*: Blue ${game.score.team1} – ${game.score.team2} White`] : [];
  const pay = on.has('pay') && turf?.upiId ? [`💸 Pay: ${turf.upiId}${turf.price ? ` (${turf.price})` : ''}`] : [];
  return [top, teams, score, pay]
    .filter((block) => block.length > 0)
    .map((block) => block.join('\n'))
    .join('\n\n');
}

/**
 * Phones get the native share sheet (WhatsApp is in it); desktops open WhatsApp Web.
 * Falls back to WhatsApp Web if the share sheet fails for a reason other than the user cancelling.
 */
export async function shareToWhatsApp(text: string): Promise<void> {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  // Not wa.me: its redirect turns every emoji into "�"
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
