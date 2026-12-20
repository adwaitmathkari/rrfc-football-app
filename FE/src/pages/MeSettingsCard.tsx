import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useColorScheme,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { ChangePasswordDialog } from '../components/ChangePasswordDialog';
import { ConfirmLogout } from '../components/ConfirmLogout';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/format';

/** Account details and things people change once in a while; last on Me on purpose. */
export function MeSettingsCard({ user }: { user: User }) {
  const { logout } = useAuth();
  const [dialog, setDialog] = useState<'name' | 'password' | null>(null);
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Settings
        </Typography>
        <AppearanceSwitch />
        <List disablePadding sx={{ mt: 1, mx: -1 }}>
          <ListItemButton divider onClick={() => setDialog('name')} sx={{ px: 1 }}>
            <ListItemText primary="Name" secondary={user.name} />
            <ChevronRightIcon color="action" />
          </ListItemButton>
          <ListItem divider sx={{ px: 1 }}>
            <ListItemText primary="Email" secondary={user.email} slotProps={{ secondary: { noWrap: true } }} />
          </ListItem>
          <ListItem divider sx={{ px: 1 }}>
            <ListItemText primary="Phone" secondary={user.phone} />
          </ListItem>
          <ListItemButton divider onClick={() => setDialog('password')} sx={{ px: 1 }}>
            <ListItemText primary="Change password" />
            <ChevronRightIcon color="action" />
          </ListItemButton>
          <ConfirmLogout onConfirm={logout}>
            {(ask) => (
              <ListItemButton onClick={ask} sx={{ px: 1 }}>
                <ListItemText primary="Log out" slotProps={{ primary: { color: 'error' } }} />
              </ListItemButton>
            )}
          </ConfirmLogout>
        </List>
      </CardContent>
      {dialog === 'name' && <NameDialog current={user.name} onClose={() => setDialog(null)} />}
      <ChangePasswordDialog open={dialog === 'password'} onClose={() => setDialog(null)} />
    </Card>
  );
}

function NameDialog({ current, onClose }: { current: string; onClose: () => void }) {
  const { setUser } = useAuth();
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ name: name.trim() }));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Your name</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 50 } }}
            sx={{ mt: 1 }}
            fullWidth
            autoFocus
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !name.trim()}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const MODES = [
  { value: 'light', label: 'Light', icon: <LightModeIcon fontSize="small" /> },
  { value: 'dark', label: 'Dark', icon: <DarkModeIcon fontSize="small" /> },
  { value: 'system', label: 'System', icon: <BrightnessAutoIcon fontSize="small" /> },
] as const;

/** Light, dark, or follow the phone's setting. Remembered on this device. */
function AppearanceSwitch() {
  const { mode, setMode } = useColorScheme();
  return (
    <Box>
      <Typography sx={{ mb: 1 }}>Appearance</Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={mode ?? 'system'}
        onChange={(_e, value: (typeof MODES)[number]['value'] | null) => value && setMode(value)}
        aria-label="Appearance"
      >
        {MODES.map((m) => (
          <ToggleButton key={m.value} value={m.value} sx={{ gap: 1, textTransform: 'none', fontWeight: 600 }}>
            {m.icon}
            {m.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}
