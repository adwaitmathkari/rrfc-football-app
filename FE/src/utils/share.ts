import type { Game } from '../api/types';
import { formatDate, teamsComplete } from './format';

/** WhatsApp-formatted game summary (*bold* is WhatsApp markup). */
export function gameShareText(game: Game, nameOf: (userId: string) => string, link: string): string {
  const team = (ids: string[]) => ids.map(nameOf).join(', ');
  const lines = ['⚽ *RRFC game*', `📅 ${formatDate(game.date)} · ${game.timeFrom}–${game.timeTo}`, `📍 ${game.location}`, ''];
  if (teamsComplete(game)) {
    lines.push(`🔵 *Blue (${game.team1.length})*: ${team(game.team1)}`, `⚪ *White (${game.team2.length})*: ${team(game.team2)}`);
  } else {
    lines.push(`👥 *Squad (${game.players.length})*: ${team(game.players)}`, '_Teams to be picked_');
  }
  if (game.score) lines.push('', `🏁 *Final*: Blue ${game.score.team1} – ${game.score.team2} White`);
  lines.push('', link);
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
