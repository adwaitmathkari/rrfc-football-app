import GroupsIcon from '@mui/icons-material/Groups';
import PlaceIcon from '@mui/icons-material/Place';
import StarIcon from '@mui/icons-material/Star';
import TimerIcon from '@mui/icons-material/Timer';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { PlayerTask, TurfTask } from '../api/types';
import { errorMessage } from '../utils/format';
import { FormGuide } from './FormGuide';
import { PositionBadges } from './PositionBadges';
import { IconTile, Point } from './RatingInfoDialog';

const RATINGS = [3, 4, 5, 6, 7, 8];

const REASON: Record<PlayerTask['reason'], string> = {
  launch: 'Rate player',
  new: 'New player',
  returning: 'Back after 6+ months',
  low: 'Rating check',
};

function daysLeft(dueAt: string): string {
  const days = Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86_400_000);
  return days <= 1 ? 'last day' : `${days} days left`;
}

const signed = (n: number) => (n > 0 ? `+${n.toFixed(2)}` : n < 0 ? `−${Math.abs(n).toFixed(2)}` : '± 0');

/** One player to rate (or a rating check), with whole-number buttons from 3 to 8. */
export function PlayerTaskCard({ task, onDone }: { task: PlayerTask; onDone: () => void }) {
  const p = task.player;
  const check = task.type === 'check';
  const [rating, setRating] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const answered = task.asked.filter((a) => a.answered).length;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1.25}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
            <Typography variant="overline" color="secondary.main" sx={{ lineHeight: 1.4, fontWeight: 700 }}>
              {REASON[task.reason]}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {daysLeft(task.dueAt)}
            </Typography>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {p.name}
            </Typography>
            {p.guest && (
              <Typography variant="caption" color="text.secondary">
                guest
              </Typography>
            )}
            <PositionBadges positions={p.positions} />
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {p.games} {p.games === 1 ? 'game' : 'games'}
            </Typography>
            {p.games > 0 && <FormGuide outcomes={p.last5} size={16} />}
          </Stack>

          {check && p.rating !== null && (
            <Typography variant="body2">
              Rating <strong>{p.rating.toFixed(1)}</strong> (base {p.base === null ? 6 : +p.base.toFixed(2)}
              {p.fromResults !== 0 && <>, of which results {signed(p.fromResults)}</>} · form {signed(p.form)}). Change the
              base, or keep it.
            </Typography>
          )}

          <ToggleButtonGroup
            exclusive
            size="small"
            value={rating}
            onChange={(_e, v: number | null) => setRating(v)}
            aria-label={`Rating for ${p.name}`}
            sx={{ display: 'grid', gridTemplateColumns: `repeat(${RATINGS.length}, 1fr)` }}
          >
            {RATINGS.map((r) => (
              <ToggleButton
                key={r}
                value={r}
                sx={{
                  fontWeight: 700,
                  // Rating check: outline today's base
                  ...(check && p.base !== null && Math.round(p.base) === r && { borderColor: 'secondary.main', borderWidth: 2 }),
                }}
              >
                {r}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          {error && <Alert severity="error">{error}</Alert>}

          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button disabled={busy} onClick={() => run(() => api.skipTask(task.id))}>
              Skip
            </Button>
            {check && (
              <Button disabled={busy} onClick={() => run(() => api.keepTask(task.id))}>
                Keep as is
              </Button>
            )}
            <Button
              variant="contained"
              disabled={busy || rating === null}
              onClick={() => rating !== null && run(() => api.rateTask(task.id, rating))}
            >
              Save
            </Button>
          </Stack>

          {!check && (
            <Typography variant="caption" color="text.secondary">
              Sent to all admins · {answered} of {task.asked.length} answered
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** A turf with missing details. Any admin can fill them in; done for everyone once they're in. */
export function TurfTaskCard({ task, onFill, onSkip }: { task: TurfTask; onFill: () => void; onSkip: () => void }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="overline" color="secondary.main" sx={{ lineHeight: 1.4, fontWeight: 700 }}>
            Turf details
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <PlaceIcon fontSize="small" color="action" />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {task.name}
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Missing: {task.missing.join(', ')}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button onClick={onSkip}>Skip</Button>
            <Button variant="contained" onClick={onFill}>
              Add details
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Shown once, the first time an admin opens Tasks. */
export function RatingPanelIntro({ count, onClose }: { count: number; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogContent>
        <IconTile>
          <StarIcon />
        </IconTile>
        <Typography variant="h6" sx={{ mt: 1.5 }}>
          You're on the rating panel
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
          {count > 0
            ? `You have ${count} ${count === 1 ? 'player' : 'players'} to rate.`
            : 'Players to rate will show up here.'}{' '}
          This sets the starting rating used to pick fair teams.
        </Typography>
        <Stack spacing={1.5}>
          <Point icon={<GroupsIcon fontSize="small" />} title="Every admin rates every player">
            The rating is the average of everyone who answers. Nobody rates themselves.
          </Point>
          <Point icon={<StarIcon fontSize="small" />} title="Whole numbers, 3 to 8">
            6 is an average player in our group. Skip anyone you don't know; the other admins decide.
          </Point>
          <Point icon={<TimerIcon fontSize="small" />} title="7 days">
            The rating is set once every admin has answered or skipped, or the super admin closes it. After 7 days,
            whoever answered decides; if nobody did, the player starts at 6.
          </Point>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" fullWidth onClick={onClose}>
          Start rating
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Same tile as Group settings and Manage users, so Admin looks alike with nothing to do. */
export function TasksEmpty() {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Tasks</Typography>
        <Typography variant="body2" color="text.secondary">
          All done. Nothing needs you right now.
        </Typography>
      </CardContent>
    </Card>
  );
}
