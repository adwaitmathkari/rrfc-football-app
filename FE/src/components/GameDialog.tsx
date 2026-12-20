import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import GroupsIcon from '@mui/icons-material/Groups';
import PlaceIcon from '@mui/icons-material/Place';
import StadiumIcon from '@mui/icons-material/Stadium';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Box, Button, Dialog, DialogContent, DialogTitle, IconButton, Link, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import type { DirectoryEntry, Game, PublicUser } from '../api/types';
import { formatDate, type Team, teamsComplete } from '../utils/format';
import { type Half, spotCount, spotName, spotsOf } from '../utils/half';
import { mapsLink } from '../utils/upi';
import { LineupDialog } from './LineupDialog';
import { MotmLine } from './MotmVoteCard';
import { PositionDot } from './PositionBadges';
import { RematchChip } from './RematchChip';
import { ShareDialog } from './ShareDialog';
import { TeamChip } from './TeamChip';

interface Props {
  game: Game;
  nameOf: (userId: string) => string;
  userOf: (userId: string) => PublicUser | undefined;
  /** Directory turf the game is linked to, for its current name and directions */
  turf?: DirectoryEntry;
  onClose: () => void;
  onEdit?: () => void;
  onPickTeams?: () => void;
  /** For members, who can try out teams but not save them */
  onSuggestTeams?: () => void;
  canSeeLineup: boolean;
}

/** Everything about one game: score, teams, and what you can do with it. Opened from the lists on Games. */
export function GameDialog({ game, nameOf, userOf, turf, onClose, onEdit, onPickTeams, onSuggestTeams, canSeeLineup }: Props) {
  const teamsPicked = teamsComplete(game);
  const unassigned = game.players.filter((id) => !game.team1.includes(id) && !game.team2.includes(id));
  const [open, setOpen] = useState<'lineup' | 'share' | null>(null);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 7, pb: 1 }}>
        {formatDate(game.date)}
        <IconButton onClick={onClose} aria-label="Close" sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Box>
            <Typography>
              {game.timeFrom}–{game.timeTo}
            </Typography>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
              <PlaceIcon fontSize="small" />
              {turf ? (
                <Link variant="body2" href={mapsLink(turf)} target="_blank" rel="noopener" color="inherit">
                  {turf.name}
                </Link>
              ) : (
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {game.location}
                </Typography>
              )}
            </Stack>
            {game.rematchOf && (
              <Box sx={{ mt: 1 }}>
                <RematchChip rematchOf={game.rematchOf} />
              </Box>
            )}
          </Box>

          {game.score && (
            <Typography variant="h5" sx={{ textAlign: 'center' }}>
              Blue <strong>{game.score.team1}</strong> – <strong>{game.score.team2}</strong> White
            </Typography>
          )}
          {game.motm && (
            <Box sx={{ textAlign: 'center' }}>
              <MotmLine game={game} nameOf={nameOf} />
            </Box>
          )}

          {(game.team1.length > 0 || game.team2.length > 0) && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TeamList title="Blue" team="blue" ids={game.team1} half={game.half} nameOf={nameOf} userOf={userOf} />
              <TeamList title="White" team="white" ids={game.team2} half={game.half} nameOf={nameOf} userOf={userOf} />
            </Stack>
          )}

          {!teamsPicked && (
            <Box>
              <TeamList
                title={game.team1.length + game.team2.length > 0 ? 'Not on a team yet' : 'Squad'}
                team={null}
                ids={unassigned}
                half={game.half}
                nameOf={nameOf}
                userOf={userOf}
              />
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  {unassigned.length < game.players.length ? 'Teams partly picked.' : 'Teams not picked yet.'}
                </Typography>
                {onPickTeams && (
                  <Button size="small" variant="contained" startIcon={<GroupsIcon />} onClick={onPickTeams}>
                    Pick teams
                  </Button>
                )}
                {onSuggestTeams && (
                  <Button size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={onSuggestTeams}>
                    Suggest teams
                  </Button>
                )}
              </Stack>
            </Box>
          )}

          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            <Button size="small" variant="outlined" color="success" startIcon={<WhatsAppIcon />} onClick={() => setOpen('share')}>
              Share
            </Button>
            {teamsPicked && canSeeLineup && (
              <Button size="small" variant="outlined" startIcon={<StadiumIcon />} onClick={() => setOpen('lineup')}>
                Lineup
              </Button>
            )}
            {teamsPicked && onPickTeams && (
              <Button size="small" variant="outlined" startIcon={<GroupsIcon />} onClick={onPickTeams}>
                Teams
              </Button>
            )}
            {onEdit && (
              <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={onEdit}>
                Edit
              </Button>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      {open === 'lineup' && (
        <LineupDialog game={game} nameOf={nameOf} userOf={userOf} turf={turf} onClose={() => setOpen(null)} />
      )}
      {open === 'share' && <ShareDialog game={game} nameOf={nameOf} turf={turf} onClose={() => setOpen(null)} />}
    </Dialog>
  );
}

interface TeamListProps {
  title: string;
  team: Team | null;
  ids: string[];
  half?: Half;
  nameOf: (userId: string) => string;
  userOf: (userId: string) => PublicUser | undefined;
}

/** Player chips with each player's main position as a small dot. Two who swap share one chip. */
function TeamList({ title, team, ids, half, nameOf, userOf }: TeamListProps) {
  return (
    <Box sx={{ flex: 1 }}>
      <Typography variant="subtitle2" gutterBottom>
        {title} ({spotCount(ids, half)})
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {spotsOf(ids, half).map((spot) => {
          const main = userOf(spot[0])?.positions[0];
          return (
            <TeamChip
              key={spot[0]}
              team={team}
              label={spotName(spot, half, nameOf)}
              icon={main ? <PositionDot position={main} main={false} /> : undefined}
              sx={{ '& .MuiChip-icon': { ml: '3px' } }}
            />
          );
        })}
      </Box>
    </Box>
  );
}
