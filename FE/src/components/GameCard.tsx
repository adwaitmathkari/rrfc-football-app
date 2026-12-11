import EditIcon from '@mui/icons-material/Edit';
import PlaceIcon from '@mui/icons-material/Place';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import {
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  Stack,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { type ReactNode, useEffect, useRef } from 'react';
import type { Game } from '../api/types';
import { formatDate } from '../utils/format';
import { gameShareText, shareToWhatsApp } from '../utils/share';
import { TeamChip } from './TeamChip';

interface Props {
  game: Game;
  nameOf: (userId: string) => string;
  highlighted?: boolean;
  onEdit?: () => void;
}

export function GameCard({ game, nameOf, highlighted = false, onEdit }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlighted]);

  return (
    <Card
      ref={ref}
      variant="outlined"
      sx={highlighted ? { borderColor: 'secondary.main', borderWidth: 2 } : undefined}
    >
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
            <Box>
              <Typography variant="h6">
                {formatDate(game.date)} · {game.timeFrom}–{game.timeTo}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                <PlaceIcon fontSize="small" />
                <Typography variant="body2">{game.location}</Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Match #{game.id.slice(0, 8)}
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
              <CardAction
                label="Share"
                icon={<WhatsAppIcon />}
                color="success"
                onClick={() => shareToWhatsApp(gameShareText(game, nameOf, `${window.location.origin}/games/${game.id}`))}
              />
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

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TeamList title="Blue" team="blue" ids={game.team1} nameOf={nameOf} />
            <TeamList title="White" team="white" ids={game.team2} nameOf={nameOf} />
          </Stack>
        </Stack>
      </CardContent>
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
  team: 'blue' | 'white';
  ids: string[];
  nameOf: (userId: string) => string;
}

function TeamList({ title, team, ids, nameOf }: TeamListProps) {
  return (
    <Box sx={{ flex: 1 }}>
      <Typography variant="subtitle2" gutterBottom>
        {title} ({ids.length})
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {ids.map((id) => (
          <TeamChip key={id} team={team} label={nameOf(id)} />
        ))}
      </Box>
    </Box>
  );
}
