import type { DirectoryEntry, Game } from '../api/types';
import { formatDate, teamsComplete, shortDate } from './format';
import { spotCount, spotName, spotsOf } from './half';
import { mapsLink } from './upi';

/** WhatsApp-formatted game summary (*bold* is WhatsApp markup). With a turf, adds directions and who to pay. */
export function gameShareText(
  game: Game,
  nameOf: (userId: string) => string,
  turf?: DirectoryEntry,
): string {
  const team = (ids: string[]) => spotsOf(ids, game.half).map((s) => spotName(s, game.half, nameOf)).join(', ');
  const count = (ids: string[]) => spotCount(ids, game.half);
  const lines = ['⚽ *RRFC game*', `📅 ${formatDate(game.date)} · ${game.timeFrom}–${game.timeTo}`];
  if (game.rematchOf) lines.push(`🔁 Rematch of ${shortDate(game.rematchOf.date)}`);
  lines.push(`📍 ${turf?.name ?? game.location}`);
  if (turf) lines.push(`🗺️ ${mapsLink(turf)}`);
  lines.push('');
  if (teamsComplete(game)) {
    lines.push(`🔵 *Blue (${count(game.team1)})*: ${team(game.team1)}`, `⚪ *White (${count(game.team2)})*: ${team(game.team2)}`);
  } else {
    lines.push(`👥 *Squad (${count(game.players)})*: ${team(game.players)}`, '_Teams to be picked_');
  }
  if (game.half?.length) lines.push(`_${game.half.some((s) => s.length === 2) ? '/ = swapping, half the game each' : '½ = half the game'}_`);
  if (game.score) lines.push('', `🏁 *Final*: Blue ${game.score.team1} – ${game.score.team2} White`);
  if (turf?.upiId) lines.push('', `💸 Pay: ${turf.upiId}${turf.price ? ` (${turf.price})` : ''}`);
  return lines.join('\n');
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
