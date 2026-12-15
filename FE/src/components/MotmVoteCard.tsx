import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import LockIcon from '@mui/icons-material/Lock';
import {
  Alert,
  Button,
  Card,
  CardContent,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { Game } from '../api/types';
import { errorMessage, formatDate, formatDateTime, teamOf } from '../utils/format';
import { TeamChip } from './TeamChip';

interface Props {
  game: Game;
  userId: string;
  nameOf: (userId: string) => string;
  onVoted: (game: Game) => void;
}

/** Pick the Man of the Match for a game you played in. Anonymous: nobody, admins included, can see your pick. */
export function MotmVoteCard({ game, userId, nameOf, onVoted }: Props) {
  const [selected, setSelected] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const motm = game.motm;
  if (!motm) return null;

  // Blue first, then White, by name; not yourself
  const choices = motm.candidates
    .filter((id) => id !== userId)
    .sort((a, b) => (teamOf(game, a) ?? '').localeCompare(teamOf(game, b) ?? '') || nameOf(a).localeCompare(nameOf(b)));

  const vote = async () => {
    setSubmitting(true);
    setError(null);
    try {
      onVoted(await api.voteMotm(game.id, selected));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <EmojiEventsIcon sx={{ color: 'secondary.main' }} />
            <Typography variant="h6">Man of the Match</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {formatDate(game.date)}
            {game.score && ` · Blue ${game.score.team1} – ${game.score.team2} White`} · closes{' '}
            {formatDateTime(motm.closesAt)}
          </Typography>

          {error && <Alert severity="error">{error}</Alert>}

          {motm.hasVoted ? (
            <Alert severity="success" icon={<LockIcon fontSize="inherit" />}>
              Vote in, and it stays secret. The winner is revealed when voting closes.
            </Alert>
          ) : (
            <>
              <RadioGroup value={selected} onChange={(e) => setSelected(e.target.value)}>
                {choices.map((id) => (
                  <FormControlLabel
                    key={id}
                    value={id}
                    control={<Radio size="small" />}
                    label={<TeamChip team={teamOf(game, id)} label={nameOf(id)} sx={{ cursor: 'pointer' }} />}
                    sx={{ my: 0.25, mr: 0, minWidth: 0, maxWidth: '100%', '& .MuiFormControlLabel-label': { minWidth: 0 } }}
                  />
                ))}
              </RadioGroup>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Button variant="contained" disabled={!selected || submitting} onClick={vote}>
                  Vote
                </Button>
                <Typography variant="caption" color="text.secondary">
                  <LockIcon sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
                  Anonymous · {motm.turnout.voted} of {motm.turnout.of} voted
                </Typography>
              </Stack>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** One line for game cards: vote status while open, the winner(s) once closed. */
export function MotmLine({ game, nameOf }: { game: Game; nameOf: (userId: string) => string }) {
  const motm = game.motm;
  if (!motm) return null;
  if (motm.open) {
    return (
      <Typography variant="body2" color="text.secondary">
        🏅 Man of the Match vote open · {motm.turnout.voted} of {motm.turnout.of} voted · closes{' '}
        {formatDateTime(motm.closesAt)}
      </Typography>
    );
  }
  if (motm.winners.length === 0) return null;
  const votes = motm.results?.find((r) => r.playerId === motm.winners[0])?.votes ?? 0;
  return (
    <Typography variant="body2">
      🏅 <strong>Man of the Match:</strong> {motm.winners.map(nameOf).join(' & ')}{' '}
      <Typography component="span" variant="body2" color="text.secondary">
        ({votes} vote{votes === 1 ? '' : 's'}
        {motm.winners.length > 1 ? ' each' : ''})
      </Typography>
    </Typography>
  );
}
