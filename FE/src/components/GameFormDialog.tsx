import AddIcon from '@mui/icons-material/Add';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  createFilterOptions,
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
import type { Game, PublicUser, Turf } from '../api/types';
import { errorMessage, teamsComplete } from '../utils/format';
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
}

type TurfOption = Turf | { create: string };
const turfFilter = createFilterOptions<TurfOption>({
  stringify: (o) => ('create' in o ? o.create : `${o.name} ${o.area ?? ''}`),
});

/**
 * Game details and squad. Teams are picked separately (TeamPickerDialog); the score can only be
 * entered once every squad player is on a team. Rendered only while open, so state starts fresh.
 */
export function GameFormDialog({ game, users, turfs, onTurfAdded, onClose, onSaved }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const [date, setDate] = useState(game?.date ?? '');
  const [timeFrom, setTimeFrom] = useState(game?.timeFrom ?? '');
  const [timeTo, setTimeTo] = useState(game?.timeTo ?? '');
  const [turfId, setTurfId] = useState<string | null>(game?.turfId ?? null);
  const [addingTurf, setAddingTurf] = useState<string | null>(null);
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

  const turf = turfs.find((t) => t.id === turfId);
  // An older game whose location was typed by hand and isn't linked to a turf yet
  const legacyLocation = game && !game.turfId && !turfId ? game.location : null;
  // The game's own turf when the turf list hasn't loaded (or failed): keep the link rather than drop it
  const keptTurf = !turf && game?.turfId && turfId === game.turfId ? { id: game.turfId, name: game.location } : null;

  const problems: string[] = [];
  if (!turf && !keptTurf && !legacyLocation) problems.push('Pick a turf.');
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
      // The server replaces this with the turf's name when turfId is set
      location: turf?.name ?? keptTurf?.name ?? legacyLocation ?? '',
      turfId: turf?.id ?? keptTurf?.id ?? null,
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
                    required={!legacyLocation && !keptTurf}
                    placeholder={keptTurf?.name ?? 'Search or add a turf'}
                    helperText={
                      legacyLocation
                        ? `Currently “${legacyLocation}” (typed by hand). Pick a turf to link it, or leave empty to keep it.`
                        : keptTurf
                          ? `Currently “${keptTurf.name}”. Leave empty to keep it.`
                          : undefined
                    }
                  />
                )}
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
