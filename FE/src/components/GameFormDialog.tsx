import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  TextField,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { Game, PublicUser } from '../api/types';
import { errorMessage, teamsComplete } from '../utils/format';
import { PositionBadges } from './PositionBadges';

const MAX_PLAYERS = 40;

interface Props {
  /** Game to edit; omit to create a new one */
  game?: Game;
  users: PublicUser[];
  onClose: () => void;
  onSaved: (game: Game) => void;
}

/**
 * Game details and squad. Teams are picked separately (TeamPickerDialog); the score can only be
 * entered once every squad player is on a team. Rendered only while open, so state starts fresh.
 */
export function GameFormDialog({ game, users, onClose, onSaved }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const [date, setDate] = useState(game?.date ?? '');
  const [timeFrom, setTimeFrom] = useState(game?.timeFrom ?? '');
  const [timeTo, setTimeTo] = useState(game?.timeTo ?? '');
  const [location, setLocation] = useState(game?.location ?? '');
  const [selected, setSelected] = useState<string[]>(game?.players ?? []);
  const [scoreBlue, setScoreBlue] = useState(game?.score ? String(game.score.team1) : '');
  const [scoreWhite, setScoreWhite] = useState(game?.score ? String(game.score.team2) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Active users, plus anyone already in this game even if they've since been deactivated
  const selectable = useMemo(
    () => users.filter((u) => u.status === 'active' || game?.players.includes(u.id)),
    [users, game],
  );

  // Removing someone from the squad also takes them off their team
  const team1 = (game?.team1 ?? []).filter((id) => selected.includes(id));
  const team2 = (game?.team2 ?? []).filter((id) => selected.includes(id));
  const canScore = teamsComplete({ players: selected, team1, team2 });
  const hasScore = scoreBlue !== '' || scoreWhite !== '';

  const problems: string[] = [];
  if (selected.length < 2) problems.push('Select at least 2 players.');
  if (timeFrom && timeTo && timeTo <= timeFrom) problems.push('End time must be after start time.');
  if (hasScore && !canScore) problems.push('Pick teams for every player before entering a score.');
  if (hasScore && (scoreBlue === '' || scoreWhite === '')) problems.push('Enter both scores or neither.');

  const togglePlayer = (id: string) => {
    if (selected.includes(id)) setSelected((s) => s.filter((x) => x !== id));
    else if (selected.length < MAX_PLAYERS) setSelected((s) => [...s, id]);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (problems.length > 0) return;
    setSaving(true);
    setError(null);
    const input = {
      date,
      timeFrom,
      timeTo,
      location: location.trim(),
      players: selected,
      team1,
      team2,
      score: hasScore ? { team1: Number(scoreBlue), team2: Number(scoreWhite) } : null,
    };
    try {
      onSaved(game ? await api.updateGame(game.id, input) : await api.createGame(input));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <form onSubmit={submit}>
        <DialogTitle>{game ? 'Edit game' : 'New game'}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}

            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ flex: 1 }}
                  required
                />
                <Stack direction="row" spacing={2} sx={{ flex: 1 }}>
                  <TextField
                    label="From"
                    type="time"
                    value={timeFrom}
                    onChange={(e) => setTimeFrom(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                    required
                  />
                  <TextField
                    label="To"
                    type="time"
                    value={timeTo}
                    onChange={(e) => setTimeTo(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                    required
                  />
                </Stack>
              </Stack>
              <TextField
                label="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                required
              />
            </Stack>

            <Box>
              <Typography variant="subtitle1">Squad ({selected.length})</Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Who's playing. Pick Blue and White teams afterwards from the game card.
              </Typography>
              <Paper variant="outlined" sx={{ maxHeight: 320, overflow: 'auto' }}>
                <List dense disablePadding>
                  {selectable.map((u) => (
                    <ListItemButton key={u.id} onClick={() => togglePlayer(u.id)}>
                      <ListItemIcon>
                        <Checkbox edge="start" checked={selected.includes(u.id)} tabIndex={-1} disableRipple />
                      </ListItemIcon>
                      <ListItemText primary={u.name} secondary={u.guest ? 'Guest' : undefined} />
                      <PositionBadges positions={u.positions} />
                    </ListItemButton>
                  ))}
                </List>
              </Paper>
            </Box>

            {game && (
              <Box>
                <Typography variant="subtitle1" gutterBottom>
                  Score (after the game)
                </Typography>
                {canScore ? (
                  <Stack direction="row" spacing={2}>
                    <TextField
                      label="Blue"
                      type="number"
                      value={scoreBlue}
                      onChange={(e) => setScoreBlue(e.target.value)}
                      slotProps={{ htmlInput: { min: 0, max: 99 } }}
                      sx={{ width: 120 }}
                    />
                    <TextField
                      label="White"
                      type="number"
                      value={scoreWhite}
                      onChange={(e) => setScoreWhite(e.target.value)}
                      slotProps={{ htmlInput: { min: 0, max: 99 } }}
                      sx={{ width: 120 }}
                    />
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Pick teams for every squad player first.
                  </Typography>
                )}
              </Box>
            )}

            {problems.length > 0 && (
              <Alert severity="warning">
                {problems.map((p) => (
                  <div key={p}>{p}</div>
                ))}
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || problems.length > 0}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
