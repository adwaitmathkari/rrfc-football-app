import { Alert, Button, Card, CardContent, List, ListItem, ListItemText, MenuItem, Select, Typography } from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';
import { DEFAULT_CAP, MAX_CAP } from '../utils/rematch';
import { TeamSettingsDialog, weightsText } from './TeamSettingsDialog';

/** Settings that apply to the whole group. */
export function GroupSettingsCard() {
  const { data: settings, setData, error: loadError } = useLoad(api.settings);
  const [error, setError] = useState<string | null>(null);
  const [tuning, setTuning] = useState(false);

  const changeCap = async (rematchCap: number) => {
    const before = settings;
    setError(null);
    setData((s) => (s ? { ...s, rematchCap } : s));
    try {
      setData(await api.updateSettings({ rematchCap }));
    } catch (err) {
      setData(before);
      setError(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Group settings</Typography>
        <Typography variant="body2" color="text.secondary">
          These apply to everyone, not only you.
        </Typography>
        {(error ?? loadError) && <Alert severity="error" sx={{ mt: 1 }}>{error ?? loadError}</Alert>}
        <List disablePadding sx={{ mt: 1 }}>
          <ListItem disableGutters divider sx={{ gap: 2 }}>
            <ListItemText
              primary="Team suggestions"
              secondary={settings?.teams ? weightsText(settings.teams) : 'What fair teams are based on'}
            />
            <Button size="small" variant="outlined" onClick={() => setTuning(true)}>
              Change
            </Button>
          </ListItem>
          <ListItem disableGutters sx={{ gap: 2 }}>
            <ListItemText primary="Rematch limit" secondary="Players that can be different and still offer a rematch" />
            <Select
              size="small"
              value={settings?.rematchCap ?? DEFAULT_CAP}
              disabled={!settings}
              onChange={(e) => void changeCap(Number(e.target.value))}
              inputProps={{ 'aria-label': 'Rematch limit' }}
            >
              {Array.from({ length: MAX_CAP + 1 }, (_, n) => (
                <MenuItem key={n} value={n}>
                  {n}
                </MenuItem>
              ))}
            </Select>
          </ListItem>
        </List>
      </CardContent>
      {tuning && <TeamSettingsDialog onClose={() => setTuning(false)} onSaved={setData} />}
    </Card>
  );
}
