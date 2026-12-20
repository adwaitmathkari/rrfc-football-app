import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { Audience, Feature, GroupSettings, Visibility } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';

const FEATURES: { key: Feature; label: string; hint?: string; adminsOnly?: boolean }[] = [
  { key: 'ownRating', label: 'Your own rating and form' },
  { key: 'othersRating', label: "Other players' rating and form" },
  { key: 'ownStamina', label: 'Your own stamina', hint: 'Seeing and setting it' },
  { key: 'othersStamina', label: "Other players' stamina" },
  { key: 'teammates', label: 'Teammates & rivals' },
  { key: 'lineup', label: 'Lineup image' },
  { key: 'motmResults', label: 'Man of the Match results', hint: 'Players can always vote' },
  { key: 'suggestTeams', label: 'Suggest teams', hint: 'Only admins can save teams' },
  { key: 'teamWeights', label: 'Team suggestion settings', adminsOnly: true },
];

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'admins', label: 'Admins' },
  { value: 'superadmin', label: 'Super admin' },
];

interface Props {
  onClose: () => void;
  onSaved: (settings: GroupSettings) => void;
}

/** Super admin only: which kind of member sees each feature. */
export function VisibilityDialog({ onClose, onSaved }: Props) {
  const { data, error, loading } = useLoad(api.settings);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ pb: 0.5 }}>Who can see what</DialogTitle>
      {data?.visibility ? (
        <VisibilityForm
          initial={data.visibility}
          defaults={data.visibilityDefaults ?? data.visibility}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : (
        <DialogContent>
          {loading && <CircularProgress size={24} />}
          {!loading && <Alert severity="error">{error ?? "You can't change this setting."}</Alert>}
        </DialogContent>
      )}
    </Dialog>
  );
}

function VisibilityForm({ initial, defaults, onClose, onSaved }: Props & { initial: Visibility; defaults: Visibility }) {
  const { setUser } = useAuth();
  const [chosen, setChosen] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.updateSettings({ visibility: chosen }));
      setUser(await api.me());
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          You always see everything. Others see a change the next time they open the app.
        </Typography>
        <List disablePadding sx={{ mt: 1 }}>
          {FEATURES.map((f, i) => (
            <ListItem key={f.key} disableGutters divider={i < FEATURES.length - 1} sx={{ gap: 1.5 }}>
              <ListItemText
                primary={f.label}
                secondary={f.hint}
                slotProps={{ primary: { variant: 'body2' }, secondary: { variant: 'caption' } }}
              />
              <Select<Audience>
                size="small"
                value={chosen[f.key]}
                onChange={(e) => setChosen({ ...chosen, [f.key]: e.target.value as Audience })}
                inputProps={{ 'aria-label': f.label }}
                sx={{ width: 132, flexShrink: 0, fontSize: 14 }}
              >
                {AUDIENCES.filter((a) => !f.adminsOnly || a.value !== 'everyone').map((a) => (
                  <MenuItem key={a.value} value={a.value}>
                    {a.label}
                  </MenuItem>
                ))}
              </Select>
            </ListItem>
          ))}
        </List>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setChosen(defaults)} disabled={saving} sx={{ mr: 'auto' }}>
          Reset
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </>
  );
}
