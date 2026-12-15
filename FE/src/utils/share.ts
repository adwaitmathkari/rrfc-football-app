import type { DirectoryEntry, Game } from '../api/types';
import { formatDate, teamsComplete, shortDate } from './format';
import { scorersText } from './live';
import { mapsLink } from './upi';

/** WhatsApp-formatted game summary (*bold* is WhatsApp markup). With a turf, adds directions and who to pay. */
export function gameShareText(
  game: Game,
  nameOf: (userId: string) => string,
  turf?: DirectoryEntry,
): string {
  const team = (ids: string[]) => ids.map(nameOf).join(', ');
  const lines = ['⚽ *RRFC game*', `📅 ${formatDate(game.date)} · ${game.timeFrom}–${game.timeTo}`];
  if (game.rematchOf) lines.push(`🔁 Rematch of ${shortDate(game.rematchOf.date)}`);
  lines.push(`📍 ${turf?.name ?? game.location}`);
  if (turf) lines.push(`🗺️ ${mapsLink(turf)}`);
  lines.push('');
  if (teamsComplete(game)) {
    lines.push(`🔵 *Blue (${game.team1.length})*: ${team(game.team1)}`, `⚪ *White (${game.team2.length})*: ${team(game.team2)}`);
  } else {
    lines.push(`👥 *Squad (${game.players.length})*: ${team(game.players)}`, '_Teams to be picked_');
  }
  if (game.score) {
    lines.push('', `🏁 *${game.fullTime || !game.goals.length ? 'Final' : 'Live'}*: Blue ${game.score.team1} – ${game.score.team2} White`);
    const blue = scorersText(game.goals, 'team1', nameOf);
    const white = scorersText(game.goals, 'team2', nameOf);
    if (blue) lines.push(`⚽ Blue: ${blue}`);
    if (white) lines.push(`⚽ White: ${white}`);
  }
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
