import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { GroupSettings, TeamElement, TeamSettings } from '../api/types';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';

const ELEMENTS: Record<TeamElement, { label: string; hint: string }> = {
  skill: { label: 'Skill', hint: 'Base rating' },
  position: { label: 'Position', hint: 'Main role' },
  stamina: { label: 'Stamina', hint: 'Fitness' },
  form: { label: 'Form', hint: 'Recent streak' },
  cohesion: { label: 'Cohesion', hint: 'Pairs that win' },
};
const MIN_GAMES = [3, 4, 5, 6, 7, 8, 9, 10];

/** "Skill 40 · Position 25 · …", in priority order */
export const weightsText = ({ weights, priority }: TeamSettings): string =>
  priority.map((e) => `${ELEMENTS[e].label} ${weights[e]}`).join(' · ');

interface Props {
  onClose: () => void;
  onSaved?: (settings: GroupSettings) => void;
}

/** How "Suggest teams" weighs things up. One setting for the whole group. */
export function TeamSettingsDialog({ onClose, onSaved }: Props) {
  const { data, error, loading } = useLoad(api.settings);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ pb: 0.5 }}>Team suggestions</DialogTitle>
      {data?.teams ? (
        <SettingsForm teams={data.teams} onClose={onClose} onSaved={onSaved} />
      ) : (
        <DialogContent>
          {loading && <CircularProgress size={24} />}
          {!loading && <Alert severity="error">{error ?? "You can't change this setting."}</Alert>}
        </DialogContent>
      )}
    </Dialog>
  );
}

function SettingsForm({ teams, onClose, onSaved }: Props & { teams: NonNullable<GroupSettings['teams']> }) {
  // Text while typing, so a box can be empty for a moment
  const asText = (w: TeamSettings['weights']) =>
    Object.fromEntries(Object.entries(w).map(([k, v]) => [k, String(v)])) as Record<TeamElement, string>;
  const [weights, setWeights] = useState(() => asText(teams.weights));
  const [priority, setPriority] = useState(teams.priority);
  const [cohesionMin, setCohesionMin] = useState(teams.cohesionMin);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = priority.reduce((sum, e) => sum + Number(weights[e] || 0), 0);

  const move = (index: number, by: -1 | 1) => {
    const next = [...priority];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setPriority(next);
  };

  const reset = () => {
    setWeights(asText(teams.defaults.weights));
    setPriority(teams.defaults.priority);
    setCohesionMin(teams.defaults.cohesionMin);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const numbers = Object.fromEntries(priority.map((e) => [e, Number(weights[e] || 0)])) as TeamSettings['weights'];
      onSaved?.(await api.updateSettings({ teams: { weights: numbers, priority, cohesionMin } }));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          The number is how much each one counts. The order breaks ties between equally fair teams.
        </Typography>
        <Paper variant="outlined">
          {priority.map((e, i) => {
            const { label, hint } = ELEMENTS[e];
            return (
              <Stack
                key={e}
                direction="row"
                spacing={0.5}
                sx={{ alignItems: 'center', px: 1.5, py: 0.75, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}
              >
                <Typography sx={{ width: 18, fontWeight: 700, color: 'text.secondary' }}>{i + 1}</Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">
                    {hint}
                  </Typography>
                </Box>
                <IconButton size="small" sx={{ p: 0.25 }} aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUpwardIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  sx={{ p: 0.25 }}
                  aria-label={`Move ${label} down`}
                  disabled={i === priority.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDownwardIcon fontSize="small" />
                </IconButton>
                <TextField
                  size="small"
                  value={weights[e]}
                  onChange={(ev) => {
                    const digits = ev.target.value.replace(/\D/g, '').slice(0, 3);
                    setWeights((w) => ({ ...w, [e]: digits }));
                  }}
                  onFocus={(ev) => ev.target.select()}
                  slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `${label} weight`, style: { textAlign: 'right' } } }}
                  sx={{ width: 62 }}
                />
              </Stack>
            );
          })}
        </Paper>
        <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 1, px: 1.5 }} role="status">
          <Typography variant="body2" color={total === 100 ? 'success.main' : 'error.main'} sx={{ fontWeight: 600 }}>
            {total === 100 ? 'Total ✓' : total < 100 ? `Add ${100 - total} more` : `Take off ${total - 100}`}
          </Typography>
          <Typography variant="body2" color={total === 100 ? 'success.main' : 'error.main'} sx={{ fontWeight: 700 }}>
            {total} / 100
          </Typography>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 2 }}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            Cohesion counts after this many games together
          </Typography>
          <Select
            size="small"
            value={cohesionMin}
            onChange={(ev) => setCohesionMin(Number(ev.target.value))}
            inputProps={{ 'aria-label': 'Games together before cohesion counts' }}
          >
            {MIN_GAMES.map((n) => (
              <MenuItem key={n} value={n}>
                {n}
              </MenuItem>
            ))}
          </Select>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          {teams.saved
            ? `Last saved by ${teams.saved.by}, ${new Date(teams.saved.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: `
            : 'Not changed yet. Suggested base: '}
          {weightsText(teams)} · {teams.cohesionMin}+ games together
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={reset} disabled={saving} sx={{ mr: 'auto' }}>
          Reset
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || total !== 100}>
          Save
        </Button>
      </DialogActions>
    </>
  );
}
