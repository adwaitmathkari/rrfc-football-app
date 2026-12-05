import SearchIcon from '@mui/icons-material/Search';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  TextField,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';
import { ClubCrest } from './ClubCrest';

export const MAX_CLUBS = 5;

interface Props {
  onClose: () => void;
  onSaved?: (user: User) => void;
}

/** Pick up to five clubs to follow, from the big five European leagues. */
export function ClubPickerDialog({ onClose, onSaved }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const { user, setUser } = useAuth();
  const { data: catalog, loading, error: loadError } = useLoad(api.clubCatalog);
  const [selected, setSelected] = useState<string[]>(() => user?.clubs.map((c) => c.id) ?? []);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const nameOf = (id: string) =>
    catalog?.clubs.find((c) => c.id === id)?.name ?? user?.clubs.find((c) => c.id === id)?.name ?? id;

  const byLeague = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (catalog?.clubs ?? []).filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.shortName.toLowerCase().includes(q),
    );
    return (catalog?.leagues ?? [])
      .map((league) => ({ league, clubs: matches.filter((c) => c.league === league) }))
      .filter((g) => g.clubs.length > 0);
  }, [catalog, query]);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < MAX_CLUBS ? [...s, id] : s));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await api.setMyClubs(selected);
      setUser(updated);
      onSaved?.(updated);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const full = selected.length >= MAX_CLUBS;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" fullScreen={fullScreen}>
      <DialogTitle>Your clubs</DialogTitle>
      <DialogContent dividers sx={{ p: 0, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ p: 2, pb: 1 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Pick up to {MAX_CLUBS}. Their league, cup and European games show on your home feed.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, minHeight: 32, mb: 1 }}>
            {selected.map((id) => (
              <Chip
                key={id}
                label={nameOf(id)}
                avatar={<ClubCrest id={id} name={nameOf(id)} size={20} />}
                onDelete={() => toggle(id)}
              />
            ))}
            {selected.length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'center' }}>
                None yet
              </Typography>
            )}
          </Box>
          <TextField
            fullWidth
            size="small"
            placeholder="Arsenal, Barça, Inter…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          {full && (
            <Typography variant="caption" color="text.secondary">
              That's {MAX_CLUBS}. Remove one to pick another.
            </Typography>
          )}
        </Box>
        {(error || loadError) && (
          <Alert severity="error" sx={{ mx: 2 }}>
            {error ?? loadError}
          </Alert>
        )}
        {loading && <CircularProgress size={24} sx={{ m: 2 }} />}
        <List dense sx={{ overflowY: 'auto', flex: 1, maxHeight: fullScreen ? undefined : 380 }}>
          {byLeague.map(({ league, clubs }) => (
            <li key={league}>
              <ul style={{ padding: 0 }}>
                <ListSubheader sx={{ lineHeight: '32px' }}>{league}</ListSubheader>
                {clubs.map((c) => {
                  const checked = selected.includes(c.id);
                  return (
                    <ListItemButton key={c.id} onClick={() => toggle(c.id)} disabled={!checked && full}>
                      <ListItemIcon sx={{ minWidth: 36 }}>
                        <ClubCrest id={c.id} name={c.name} size={24} />
                      </ListItemIcon>
                      <ListItemText primary={c.name} />
                      <Checkbox edge="end" checked={checked} tabIndex={-1} slotProps={{ input: { 'aria-label': c.name } }} />
                    </ListItemButton>
                  );
                })}
              </ul>
            </li>
          ))}
          {catalog && byLeague.length === 0 && (
            <Typography color="text.secondary" sx={{ px: 2, py: 1 }}>
              No club matches “{query}”.
            </Typography>
          )}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
