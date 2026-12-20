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
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useColorScheme,
} from '@mui/material';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { ChangePasswordDialog } from '../components/ChangePasswordDialog';
import { ConfirmLogout } from '../components/ConfirmLogout';
import { EDIT_NAME } from '../components/NameCheckDialog';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/format';

/** Account details and things people change once in a while; last on Me on purpose. */
export function MeSettingsCard({ user }: { user: User }) {
  const { logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const card = useRef<HTMLDivElement>(null);
  // The name pop-up (NameCheckDialog) sends people here to edit their name
  const sentToName = location.state === EDIT_NAME;
  const [dialog, setDialog] = useState<'name' | 'password' | null>(sentToName ? 'name' : null);

  useEffect(() => {
    if (!sentToName) return;
    setDialog('name');
    // Forget it, so a reload doesn't open the form again
    void navigate('.', { replace: true });
  }, [sentToName, navigate]);

  const closeName = () => {
    setDialog(null);
    card.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <Card ref={card}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Settings
        </Typography>
        <AppearanceSwitch />
        <List disablePadding sx={{ mt: 1, mx: -1 }}>
          <ListItemButton divider onClick={() => setDialog('name')} sx={{ px: 1 }}>
            <ListItemText
              primary="Name"
              secondary={user.useNickname ? `${user.realName} · shown as ${user.name}` : user.realName}
              slotProps={{ secondary: { sx: { overflowWrap: 'anywhere' } } }}
            />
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
      {dialog === 'name' && <NameDialog user={user} onClose={closeName} />}
      <ChangePasswordDialog open={dialog === 'password'} onClose={() => setDialog(null)} />
    </Card>
  );
}

function NameDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { setUser } = useAuth();
  const [name, setName] = useState(user.realName);
  const [nickname, setNickname] = useState(user.nickname ?? '');
  const [useNickname, setUseNickname] = useState(user.useNickname);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hasNickname = nickname.trim() !== '';
  const usesNickname = hasNickname && useNickname;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ name: name.trim(), nickname: nickname.trim(), useNickname: usesNickname }));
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
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 50 } }}
              required
              fullWidth
            />
            <TextField
              label="Nickname (optional)"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 30 } }}
              fullWidth
            />
            <FormControlLabel
              disabled={!hasNickname}
              control={<Checkbox checked={usesNickname} onChange={(e) => setUseNickname(e.target.checked)} />}
              label="Use my nickname in the app"
            />
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              Everyone sees you as <strong>{(usesNickname ? nickname : name).trim() || '…'}</strong>. Admins can always see
              your name.
            </Typography>
          </Stack>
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
