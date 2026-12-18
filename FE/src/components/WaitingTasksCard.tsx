import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { WaitingTask } from '../api/types';
import { errorMessage } from '../utils/format';

const SHOWN = 5;

/** Super admin only: players still collecting ratings, with a way to close them without waiting for everyone. */
export function WaitingTasksCard({ tasks, onDone }: { tasks: WaitingTask[]; onDone: () => void }) {
  const [all, setAll] = useState(false);
  const [confirming, setConfirming] = useState<WaitingTask | 'all' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ready = tasks.filter((t) => t.rated > 0);
  const shown = all ? tasks : tasks.slice(0, SHOWN);

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            Waiting on admins ({tasks.length})
          </Typography>
          <Button size="small" disabled={ready.length === 0} onClick={() => setConfirming('all')}>
            Close all
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Only you see this. A player needs at least one rating, which can be yours.
        </Typography>
        {note && (
          <Alert severity="info" sx={{ mt: 1 }} onClose={() => setNote(null)}>
            {note}
          </Alert>
        )}
        <Stack sx={{ mt: 1 }} divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
          {shown.map((t) => (
            <Stack key={t.id} direction="row" spacing={1} sx={{ py: 0.5, alignItems: 'center' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap>
                  {t.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t.rated === 0 ? 'No ratings yet' : `${t.rated} of ${t.asked} rated`}
                </Typography>
              </Box>
              <Button
                size="small"
                disabled={t.rated === 0}
                aria-label={`Close now: ${t.name}`}
                onClick={() => setConfirming(t)}
              >
                Close now
              </Button>
            </Stack>
          ))}
        </Stack>
        {tasks.length > SHOWN && (
          <Button size="small" onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `Show all ${tasks.length}`}
          </Button>
        )}
      </CardContent>
      {confirming && (
        <ConfirmClose
          target={confirming}
          ready={ready.length}
          unrated={tasks.length - ready.length}
          onCancel={() => setConfirming(null)}
          onClosed={(message) => {
            setConfirming(null);
            setNote(message);
            onDone();
          }}
        />
      )}
    </Card>
  );
}

const players = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`;

function ConfirmClose({
  target,
  ready,
  unrated,
  onCancel,
  onClosed,
}: {
  target: WaitingTask | 'all';
  ready: number;
  unrated: number;
  onCancel: () => void;
  onClosed: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      if (target === 'all') {
        const { closed, leftOpen } = await api.closeAllTasks();
        onClosed(`Closed ${players(closed)}.${leftOpen > 0 ? ` ${players(leftOpen)} with no ratings left open.` : ''}`);
      } else {
        await api.closeTask(target.id);
        onClosed(`Closed ${target.name}.`);
      }
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onCancel} fullWidth maxWidth="xs">
      <DialogTitle>{target === 'all' ? `Close ${players(ready)}?` : `Close ${target.name}?`}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {target === 'all'
            ? "Each player's base rating becomes the average of the ratings given so far."
            : target.rated === 1
              ? `Only 1 of ${target.asked} admins has rated. That one rating becomes the base rating.`
              : `${target.rated} of ${target.asked} admins have rated. The average of those becomes the base rating.`}{' '}
          Admins who haven't rated yet won't be able to. This can't be undone.
          {target === 'all' && unrated > 0 && ` ${players(unrated)} with no ratings will stay open.`}
        </DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" onClick={close} disabled={busy}>
          {target === 'all' ? 'Close all' : 'Close now'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
