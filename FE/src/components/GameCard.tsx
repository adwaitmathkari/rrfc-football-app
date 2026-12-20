import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import EditIcon from '@mui/icons-material/Edit';
import GroupsIcon from '@mui/icons-material/Groups';
import PlaceIcon from '@mui/icons-material/Place';
import StadiumIcon from '@mui/icons-material/Stadium';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import {
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  Link,
  Stack,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { DirectoryEntry, Game, PublicUser } from '../api/types';
import { GAME_TILE } from '../theme';
import { formatDate, type Team, teamsComplete } from '../utils/format';
import { type Half, spotCount, spotName, spotsOf } from '../utils/half';
import { gameShareText, shareToWhatsApp } from '../utils/share';
import { mapsLink } from '../utils/upi';
import { LineupDialog } from './LineupDialog';
import { MotmLine } from './MotmVoteCard';
import { PositionDot } from './PositionBadges';
import { RematchChip } from './RematchChip';
import { TeamChip } from './TeamChip';

interface Props {
  game: Game;
  nameOf: (userId: string) => string;
  userOf: (userId: string) => PublicUser | undefined;
  /** Directory turf the game is linked to, for its current name and directions */
  turf?: DirectoryEntry;
  highlighted?: boolean;
  onEdit?: () => void;
  onPickTeams?: () => void;
  /** For members, who can try out teams but not save them */
  onSuggestTeams?: () => void;
  canSeeLineup?: boolean;
}

export function GameCard({
  game,
  nameOf,
  userOf,
  turf,
  highlighted = false,
  onEdit,
  onPickTeams,
  onSuggestTeams,
  canSeeLineup = true,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const teamsPicked = teamsComplete(game);
  const unassigned = game.players.filter((id) => !game.team1.includes(id) && !game.team2.includes(id));
  const [lineup, setLineup] = useState(false);

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlighted]);

  return (
    <Card
      ref={ref}
      variant="outlined"
      sx={highlighted ? { ...GAME_TILE, borderColor: 'secondary.main', borderWidth: 2 } : GAME_TILE}
    >
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography variant="h6">
                {formatDate(game.date)} · {game.timeFrom}–{game.timeTo}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                <PlaceIcon fontSize="small" />
                {turf ? (
                  <Link variant="body2" href={mapsLink(turf)} target="_blank" rel="noopener" color="inherit">
                    {turf.name}
                  </Link>
                ) : (
                  <Typography variant="body2">{game.location}</Typography>
                )}
              </Stack>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="caption" color="text.secondary">
                  Match #{game.id.slice(0, 8)}
                </Typography>
                {game.rematchOf && <RematchChip rematchOf={game.rematchOf} />}
              </Stack>
            </Box>
            <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
              <CardAction
                label="Share"
                icon={<WhatsAppIcon />}
                color="success"
                onClick={() =>
                  shareToWhatsApp(gameShareText(game, nameOf, turf))
                }
              />
              {teamsPicked && canSeeLineup && <CardAction label="Lineup" icon={<StadiumIcon />} onClick={() => setLineup(true)} />}
              {onPickTeams && <CardAction label="Teams" icon={<GroupsIcon />} onClick={onPickTeams} />}
              {onEdit && <CardAction label="Edit" icon={<EditIcon />} onClick={onEdit} />}
            </Stack>
          </Stack>

          <Typography variant="h5" sx={{ textAlign: 'center' }}>
            {game.score ? (
              <>
                Blue <strong>{game.score.team1}</strong> – <strong>{game.score.team2}</strong> White
              </>
            ) : (
              <Typography component="span" color="text.secondary">
                Blue vs White
              </Typography>
            )}
          </Typography>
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
        </Stack>
      </CardContent>
      {lineup && <LineupDialog game={game} nameOf={nameOf} userOf={userOf} turf={turf} onClose={() => setLineup(false)} />}
    </Card>
  );
}

interface CardActionProps {
  label: string;
  icon: ReactNode;
  color?: 'primary' | 'success';
  onClick: () => void;
}

/** Text button on wider screens, icon-only on phones so the date line isn't squeezed. */
function CardAction({ label, icon, color = 'primary', onClick }: CardActionProps) {
  const compact = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  return compact ? (
    <IconButton size="small" color={color} aria-label={label} onClick={onClick}>
      {icon}
    </IconButton>
  ) : (
    <Button size="small" color={color} startIcon={icon} onClick={onClick}>
      {label}
    </Button>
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
