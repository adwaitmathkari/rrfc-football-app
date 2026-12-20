import PlaceIcon from '@mui/icons-material/Place';
import ScheduleIcon from '@mui/icons-material/Schedule';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Box, Button, Card, CardActionArea, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { type ReactNode, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import type { DirectoryEntry, Game } from '../api/types';
import { GAME_TILE } from '../theme';
import { relativeDay, squadLine, teamOf, teamsComplete } from '../utils/format';
import { RematchChip } from './RematchChip';
import { ShareDialog } from './ShareDialog';
import { TeamChip } from './TeamChip';

interface Props {
  game: Game;
  userId: string;
  nameOf: (userId: string) => string;
  turf?: DirectoryEntry;
  /** Replaces the main button, which otherwise opens the game */
  action?: ReactNode;
  /** Router state for the links to the game */
  linkState?: unknown;
}

/** The next RRFC game, big: when, where, whether you're in, and one main button. On Home and Games. */
export function NextGameCard({ game, userId, nameOf, turf, action, linkState }: Props) {
  const [sharing, setSharing] = useState(false);
  const team = teamOf(game, userId);
  const link = { component: RouterLink, to: `/games/${game.id}`, state: linkState };
  return (
    <Card variant="outlined" sx={{ ...GAME_TILE, borderColor: 'primary.main', borderWidth: 1.5 }}>
      <CardActionArea {...link} sx={{ px: 2, pt: 2, pb: 1 }}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Typography variant="h5">{relativeDay(new Date(`${game.date}T00:00:00`))}</Typography>
          {team ? (
            <TeamChip team={team} label={`You're ${team === 'blue' ? 'Blue' : 'White'}`} />
          ) : game.players.includes(userId) ? (
            <Chip size="small" color="success" label="You're in" />
          ) : (
            <Chip size="small" variant="outlined" label="You're not in" />
          )}
        </Stack>
        <Stack spacing={0.5} sx={{ mt: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <ScheduleIcon fontSize="small" color="action" />
            <Typography>
              {game.timeFrom}–{game.timeTo}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <PlaceIcon fontSize="small" color="action" />
            <Typography sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{turf?.name ?? game.location}</Typography>
          </Stack>
        </Stack>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, mt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {squadLine(game)}
          </Typography>
          {game.rematchOf && <RematchChip rematchOf={game.rematchOf} compact />}
        </Stack>
      </CardActionArea>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, pb: 2, pt: 0.5 }}>
        <Box sx={{ flex: 1, '& > *': { width: '100%' } }}>
          {action ?? (
            <Button variant="contained" {...link}>
              {teamsComplete(game) ? 'See teams' : 'See squad'}
            </Button>
          )}
        </Box>
        <Tooltip title="Share to WhatsApp">
          <IconButton color="success" aria-label="Share to WhatsApp" onClick={() => setSharing(true)}>
            <WhatsAppIcon />
          </IconButton>
        </Tooltip>
      </Stack>
      {sharing && <ShareDialog game={game} nameOf={nameOf} turf={turf} onClose={() => setSharing(false)} />}
    </Card>
  );
}
