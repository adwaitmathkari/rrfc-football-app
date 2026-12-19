import AddIcon from '@mui/icons-material/Add';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  createFilterOptions,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { Game, PublicUser, Turf } from '../api/types';
import { errorMessage, gameStartsAt, teamsComplete } from '../utils/format';
import { type Half, spotCount } from '../utils/half';
import { DirectoryEntryDialog } from './DirectoryEntryDialog';
import { PositionBadges } from './PositionBadges';

const MAX_PLAYERS = 40;

interface Props {
  /** Game to edit; omit to create a new one */
  game?: Game;
  users: PublicUser[];
  /** Directory turfs, most played first */
  turfs: Turf[];
  /** Called after a turf is added from this form, so the caller can reload the list */
  onTurfAdded: () => void;
  onClose: () => void;
  onSaved: (game: Game) => void;
  /** Editing only: called after the game is deleted */
  onDeleted?: () => void;
}

type TurfOption = Turf | { create: string };
const turfFilter = createFilterOptions<TurfOption>({
  stringify: (o) => ('create' in o ? o.create : `${o.name} ${o.area ?? ''}`),
});

/**
 * Game details and squad. Teams are picked separately (TeamPickerDialog); the score can only be
 * entered once every squad player is on a team. Rendered only while open, so state starts fresh.
 */
export function GameFormDialog({ game, users, turfs, onTurfAdded, onClose, onSaved, onDeleted }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const [date, setDate] = useState(game?.date ?? '');
  const [timeFrom, setTimeFrom] = useState(game?.timeFrom ?? '');
  const [timeTo, setTimeTo] = useState(game?.timeTo ?? '');
  const [turfId, setTurfId] = useState<string | null>(game?.turfId ?? null);
  const [addingTurf, setAddingTurf] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>(game?.players ?? []);
  const [half, setHalf] = useState<Half>(game?.half ?? []);
  const [scoreBlue, setScoreBlue] = useState(game?.score ? String(game.score.team1) : '');
  const [scoreWhite, setScoreWhite] = useState(game?.score ? String(game.score.team2) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const remove = async () => {
    if (!game) return;
    setSaving(true);
    setError(null);
    try {
      await api.deleteGame(game.id);
      onDeleted?.();
    } catch (err) {
      setError(errorMessage(err));
      setConfirmingDelete(false);
    } finally {
      setSaving(false);
    }
  };

  // Active users, plus anyone already in this game even if they've since been deactivated
  const selectable = useMemo(
    () => users.filter((u) => u.status === 'active' || game?.players.includes(u.id)),
    [users, game],
  );

  // Removing someone from the squad also takes them off their team
  // So does swapping with someone on the other team: they share a spot, so they need a team together
  const apart = half
    .filter(([a, b]) => b && (game?.team1.includes(a) !== game?.team1.includes(b) || game?.team2.includes(a) !== game?.team2.includes(b)))
    .flat();
  const team1 = (game?.team1 ?? []).filter((id) => selected.includes(id) && !apart.includes(id));
  const team2 = (game?.team2 ?? []).filter((id) => selected.includes(id) && !apart.includes(id));
  const canScore = teamsComplete({ players: selected, team1, team2 });
  const hasScore = scoreBlue !== '' || scoreWhite !== '';

  const turf = turfs.find((t) => t.id === turfId);
  // Nothing picked from the list, but an existing game keeps what it had: either a location typed by hand
  // before turfs existed, or its own turf when the turf list hasn't loaded (or failed to)
  const kept = !turf && game && turfId === game.turfId ? { id: game.turfId, name: game.location } : null;
  const current = turf ?? kept;

  const problems: string[] = [];
  if (!current) problems.push('Pick a turf.');
  if (selected.length < 2) problems.push('Select at least 2 players.');
  if (timeFrom && timeTo && timeTo <= timeFrom) problems.push('End time must be after start time.');
  if (hasScore && !canScore) problems.push('Pick teams for every player before entering a score.');
  if (hasScore && (scoreBlue === '' || scoreWhite === '')) problems.push('Enter both scores or neither.');
  if (hasScore && date && timeFrom && gameStartsAt({ date, timeFrom }) > new Date()) problems.push('A score can only be entered once the game has started.');

  const togglePlayer = (id: string) => {
    if (selected.includes(id)) {
      setSelected((s) => s.filter((x) => x !== id));
      // Whoever they were swapping with still plays half
      setHalf((h) => h.map((spot) => spot.filter((x) => x !== id)).filter((spot) => spot.length > 0));
    } else if (selected.length < MAX_PLAYERS) setSelected((s) => [...s, id]);
  };

  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'Unknown player';
  const spotOf = (id: string) => half.find((spot) => spot.includes(id));
  /** Full game ↔ half game. Back to full also puts whoever they were swapping with back to full. */
  const toggleHalf = (id: string) => setHalf((h) => (spotOf(id) ? h.filter((spot) => !spot.includes(id)) : [...h, [id]]));
  const setSwap = (id: string, partner: string) =>
    setHalf((h) => [...h.filter((spot) => !spot.includes(id) && !spot.includes(partner)), partner ? [id, partner] : [id]]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (problems.length > 0) return;
    setSaving(true);
    setError(null);
    const input = {
      date,
      timeFrom,
      timeTo,
      // The server replaces this with the turf's name when turfId is set
      location: current?.name ?? '',
      turfId: current?.id ?? null,
      players: selected,
      team1,
      team2,
      half,
      score: hasScore ? { team1: Number(scoreBlue), team2: Number(scoreWhite) } : null,
      updatedAt: game?.updatedAt,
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
              <Autocomplete<TurfOption>
                options={turfs}
                value={turf ?? null}
                onChange={(_e, option) => {
                  if (option && 'create' in option) setAddingTurf(option.create);
                  else setTurfId(option?.id ?? null);
                }}
                getOptionLabel={(o) => ('create' in o ? o.create : o.name)}
                isOptionEqualToValue={(a, b) => !('create' in a) && !('create' in b) && a.id === b.id}
                filterOptions={(options, state) => {
                  const filtered = turfFilter(options, state);
                  const typed = state.inputValue.trim();
                  const exists = options.some((o) => !('create' in o) && o.name.toLowerCase() === typed.toLowerCase());
                  return typed && !exists ? [...filtered, { create: typed }] : filtered;
                }}
                renderOption={({ key, ...props }, o) => (
                  <li key={'create' in o ? '__create' : o.id} {...props}>
                    {'create' in o ? (
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'primary.main' }}>
                        <AddIcon fontSize="small" />
                        <span>Add “{o.create}” as a new turf</span>
                      </Stack>
                    ) : (
                      <Box>
                        <Typography>{o.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {[o.area, o.playCount > 0 ? `played ${o.playCount}×` : 'not played yet'].filter(Boolean).join(' · ')}
                        </Typography>
                      </Box>
                    )}
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Turf"
                    required={!kept}
                    placeholder={kept?.name ?? 'Search or add a turf'}
                    helperText={
                      kept &&
                      (kept.id
                        ? `Currently “${kept.name}”. Leave empty to keep it.`
                        : `Currently “${kept.name}” (typed by hand). Pick a turf to link it, or leave empty to keep it.`)
                    }
                  />
                )}
              />
            </Stack>

            <Box>
              <Typography variant="subtitle1">Squad ({selected.length}){half.length > 0 && ` · ${spotCount(selected, half)} spots`}</Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Who's playing. Tap “Full game” if someone plays only half. Pick Blue and White teams afterwards from the
                game card.
              </Typography>
              <Paper variant="outlined" sx={{ maxHeight: 320, overflow: 'auto' }}>
                <List dense disablePadding>
                  {selectable.map((u) => (
                    <li key={u.id}>
                      <Stack direction="row" sx={{ alignItems: 'center' }}>
                        <ListItemButton onClick={() => togglePlayer(u.id)} sx={{ minWidth: 0 }}>
                          <ListItemIcon>
                            <Checkbox edge="start" checked={selected.includes(u.id)} tabIndex={-1} disableRipple />
                          </ListItemIcon>
                          <ListItemText primary={u.name} secondary={u.guest ? 'Guest' : undefined} />
                          <PositionBadges positions={u.positions} />
                        </ListItemButton>
                        {selected.includes(u.id) && (
                          <Chip
                            size="small"
                            label={spotOf(u.id) ? 'Half game' : 'Full game'}
                            color={spotOf(u.id) ? 'secondary' : 'default'}
                            variant={spotOf(u.id) ? 'filled' : 'outlined'}
                            onClick={() => toggleHalf(u.id)}
                            aria-pressed={!!spotOf(u.id)}
                            aria-label={`${u.name}: ${spotOf(u.id) ? 'half game' : 'full game'}`}
                            sx={{ mr: 1.5, flexShrink: 0 }}
                          />
                        )}
                      </Stack>
                      {spotOf(u.id) && (
                        <Box sx={{ pl: 7, pr: 1.5, pb: 1 }}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Swaps with"
                            value={spotOf(u.id)?.find((id) => id !== u.id) ?? ''}
                            onChange={(e) => setSwap(u.id, e.target.value)}
                            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                            helperText={apart.includes(u.id) ? 'They were on different teams, so pick their team again after saving.' : undefined}
                          >
                            <MenuItem value="">Nobody</MenuItem>
                            {selected
                              .filter((id) => id !== u.id && (spotOf(id)?.length !== 2 || spotOf(id)?.includes(u.id)))
                              .map((id) => (
                                <MenuItem key={id} value={id}>
                                  {nameOf(id)}
                                </MenuItem>
                              ))}
                          </TextField>
                        </Box>
                      )}
                    </li>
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
        {confirmingDelete ? (
          <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="body2" sx={{ flex: '1 1 100%', px: 1 }}>
              Delete this game for everyone?{game?.score ? ' Its result comes off players\' stats.' : ''} This can't be undone.
            </Typography>
            <Button onClick={() => setConfirmingDelete(false)} disabled={saving}>
              Keep it
            </Button>
            <Button variant="contained" color="error" onClick={() => void remove()} disabled={saving}>
              Delete game
            </Button>
          </DialogActions>
        ) : (
          <DialogActions>
            {game && onDeleted && (
              <Button color="error" onClick={() => setConfirmingDelete(true)} disabled={saving} sx={{ mr: 'auto' }}>
                Delete
              </Button>
            )}
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || problems.length > 0}>
              Save
            </Button>
          </DialogActions>
        )}
      </form>
      {addingTurf !== null && (
        <DirectoryEntryDialog
          kind="turf"
          initialName={addingTurf}
          onClose={() => setAddingTurf(null)}
          onSaved={(entry) => {
            setAddingTurf(null);
            setTurfId(entry.id);
            onTurfAdded();
          }}
        />
      )}
    </Dialog>
  );
}
