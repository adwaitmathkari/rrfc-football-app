import GroupsIcon from '@mui/icons-material/Groups';
import PlaceIcon from '@mui/icons-material/Place';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Box, Card, CardActionArea, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { DirectoryEntry, Game } from '../api/types';
import { GAME_TILE } from '../theme';
import { outcomeFor, relativeDay, teamOf, teamsComplete } from '../utils/format';
import { spotCount } from '../utils/half';
import { gameShareText, shareToWhatsApp } from '../utils/share';
import { MotmLine } from './MotmVoteCard';
import { RematchChip } from './RematchChip';

interface Props {
  game: Game;
  userId: string;
  nameOf: (userId: string) => string;
  turf?: DirectoryEntry;
}

const outcomeLabel = { W: 'You won', L: 'You lost', D: 'Draw' } as const;
const outcomeColor = { W: 'success', L: 'error', D: 'default' } as const;

/** Compact RRFC game for the home feed; tapping it opens the full card on the Games page. */
export function FeedGameCard({ game, userId, nameOf, turf }: Props) {
  const team = teamOf(game, userId);
  const outcome = outcomeFor(game, userId);
  const inSquad = game.players.includes(userId);
  const squadLine = game.score
    ? null
    : teamsComplete(game)
      ? `Blue ${spotCount(game.team1, game.half)} v White ${spotCount(game.team2, game.half)}${team ? ` · you're ${team === 'blue' ? 'Blue' : 'White'}` : ''}`
      : `Squad of ${game.players.length} · teams not picked${inSquad ? " · you're in" : ''}`;

  return (
    <Card variant="outlined" sx={{ ...GAME_TILE, borderColor: 'primary.main', borderWidth: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'stretch' }}>
        <CardActionArea component={RouterLink} to={`/games/${game.id}`} sx={{ px: 1.5, py: 1, flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'primary.main' }}>
              RRFC
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {relativeDay(new Date(`${game.date}T00:00:00`))} · {game.timeFrom}–{game.timeTo}
            </Typography>
            {game.rematchOf && <RematchChip rematchOf={game.rematchOf} compact />}
          </Stack>
          {game.score ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', my: 0.25 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Blue {game.score.team1} – {game.score.team2} White
              </Typography>
              {outcome && <Chip size="small" label={outcomeLabel[outcome]} color={outcomeColor[outcome]} />}
            </Stack>
          ) : (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', my: 0.25, color: 'text.secondary' }}>
              <GroupsIcon fontSize="small" />
              <Typography variant="body2">{squadLine}</Typography>
            </Stack>
          )}
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
            <PlaceIcon sx={{ fontSize: 16 }} />
            <Typography variant="body2" noWrap>
              {turf?.name ?? game.location}
            </Typography>
          </Stack>
          <MotmLine game={game} nameOf={nameOf} />
        </CardActionArea>
        <Box sx={{ display: 'flex', alignItems: 'center', pr: 0.5 }}>
          <Tooltip title="Share to WhatsApp">
            <IconButton
              color="success"
              aria-label="Share to WhatsApp"
              onClick={() =>
                shareToWhatsApp(gameShareText(game, nameOf, turf))
              }
            >
              <WhatsAppIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Stack>
    </Card>
  );
}
