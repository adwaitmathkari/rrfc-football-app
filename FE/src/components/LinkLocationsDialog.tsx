import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  TextField,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { DirectoryEntry, Turf } from '../api/types';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';
import { DirectoryEntryDialog } from './DirectoryEntryDialog';

const NEW_TURF = '__new__';

interface Props {
  turfs: Turf[];
  onClose: () => void;
  onLinked: () => void;
  /** A turf was added from here; the caller should reload the directory */
  onTurfAdded: () => void;
}

/** Admin tool: map old free-text game locations ("kickoff baner") to directory turfs. */
export function LinkLocationsDialog({ turfs, onClose, onLinked, onTurfAdded }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const { data: locations, loading, error: loadError } = useLoad(api.unlinkedLocations);
  // location -> turfId ('' = leave as is)
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Location being added as a new turf, and turfs added that way (the parent's list reloads separately)
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [added, setAdded] = useState<DirectoryEntry[]>([]);
  const options = [...turfs, ...added.filter((a) => !turfs.some((t) => t.id === a.id))];

  const picked = Object.entries(choice).filter(([, turfId]) => turfId);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const byTurf = new Map<string, string[]>();
      picked.forEach(([location, turfId]) => byTurf.set(turfId, [...(byTurf.get(turfId) ?? []), location]));
      for (const [turfId, locs] of byTurf) await api.linkLocations(turfId, locs);
      onLinked();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Link past games to turfs</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <DialogContentText>
            These locations were typed in by hand. Pick the turf each one means; those games then count towards it and
            show its name.
          </DialogContentText>
          {(error || loadError) && <Alert severity="error">{error ?? loadError}</Alert>}
          {loading && <CircularProgress size={24} />}
          {locations?.length === 0 && <Alert severity="success">Every game is already linked to a turf.</Alert>}
          {locations && locations.length > 0 && (
            <Paper variant="outlined">
              {locations.map((l, i) => (
                <Stack
                  key={l.location}
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  sx={{ p: 1.5, alignItems: { sm: 'center' }, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}
                >
                  <Typography sx={{ flex: 1 }}>
                    “{l.location}”{' '}
                    <Typography component="span" variant="body2" color="text.secondary">
                      · {l.count} {l.count === 1 ? 'game' : 'games'}
                    </Typography>
                  </Typography>
                  <TextField
                    select
                    size="small"
                    label="Turf"
                    value={choice[l.location] ?? ''}
                    onChange={(e) =>
                      e.target.value === NEW_TURF
                        ? setAddingFor(l.location)
                        : setChoice((c) => ({ ...c, [l.location]: e.target.value }))
                    }
                    sx={{ minWidth: 220 }}
                  >
                    <MenuItem value="">
                      <em>Leave as is</em>
                    </MenuItem>
                    {options.map((t) => (
                      <MenuItem key={t.id} value={t.id}>
                        {t.name}
                      </MenuItem>
                    ))}
                    <MenuItem value={NEW_TURF} sx={{ color: 'primary.main' }}>
                      + Add as a new turf
                    </MenuItem>
                  </TextField>
                </Stack>
              ))}
            </Paper>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || picked.length === 0}>
          Link {picked.length > 0 ? picked.length : ''}
        </Button>
      </DialogActions>
      {addingFor !== null && (
        <DirectoryEntryDialog
          kind="turf"
          initialName={addingFor}
          onClose={() => setAddingFor(null)}
          onSaved={(entry) => {
            setAdded((a) => [...a, entry]);
            setChoice((c) => ({ ...c, [addingFor]: entry.id }));
            setAddingFor(null);
            onTurfAdded();
          }}
        />
      )}
    </Dialog>
  );
}
