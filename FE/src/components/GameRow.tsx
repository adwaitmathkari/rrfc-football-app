import { Box, Chip, ListItemButton, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { Game } from '../api/types';
import { formatDate, gameStartsAt, outcomeFor, squadLine, teamOf } from '../utils/format';
import { TeamChip } from './TeamChip';

const outcomeColor = { W: 'success', L: 'error', D: 'default' } as const;

interface Props {
  game: Game;
  userId: string;
  divider: boolean;
  /** Needed to show the Man of the Match */
  nameOf?: (userId: string) => string;
  /** Router state for the link to the game */
  linkState?: unknown;
}

/** One game in a list: score, date and place, your team and result. Tapping it opens the game. */
export function GameRow({ game, userId, divider, nameOf, linkState }: Props) {
  const team = teamOf(game, userId);
  const outcome = outcomeFor(game, userId);
  const motm = nameOf && game.motm;
  return (
    <ListItemButton component={RouterLink} to={`/games/${game.id}`} state={linkState} divider={divider} sx={{ px: 1, gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {game.score
            ? `Blue ${game.score.team1} – ${game.score.team2} White`
            : gameStartsAt(game) > new Date()
              ? squadLine(game)
              : 'No score yet'}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {formatDate(game.date)} · {game.location}
        </Typography>
        {motm && (motm.open || motm.winners.length > 0) && (
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            🏅 {motm.open ? 'Man of the Match vote open' : motm.winners.map(nameOf).join(' & ')}
          </Typography>
        )}
      </Box>
      {/* Squad games can be on the list before teams are picked */}
      {game.players.includes(userId) && (
        <TeamChip team={team} label={team === 'blue' ? 'Blue' : team === 'white' ? 'White' : 'Squad'} />
      )}
      {outcome && <Chip size="small" label={outcome} color={outcomeColor[outcome]} sx={{ width: 32, fontWeight: 700 }} />}
    </ListItemButton>
  );
}
