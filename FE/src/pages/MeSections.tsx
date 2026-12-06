import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import EditIcon from '@mui/icons-material/Edit';
import HowToVoteIcon from '@mui/icons-material/HowToVote';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import LightModeIcon from '@mui/icons-material/LightMode';
import StarIcon from '@mui/icons-material/Star';
import {
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useColorScheme,
} from '@mui/material';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import type { User } from '../api/types';
import { ClubCrest } from '../components/ClubCrest';
import { ClubPickerDialog } from '../components/ClubPickerDialog';

/** The clubs the user follows, with a button to change them. */
export function MyClubsCard({ user }: { user: User }) {
  const [picking, setPicking] = useState(false);
  return (
    <Card>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
          <Typography variant="h6">My clubs</Typography>
          {user.clubs.length > 0 && (
            <IconButton size="small" aria-label="Edit my clubs" onClick={() => setPicking(true)}>
              <EditIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
        {user.clubs.length > 0 ? (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {user.clubs.map((c) => (
              <Chip key={c.id} label={c.name} avatar={<ClubCrest id={c.id} name={c.name} size={20} />} variant="outlined" />
            ))}
          </Stack>
        ) : (
          <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Typography variant="body2" color="text.secondary">
              Follow up to 5 clubs to see their fixtures and results on your home feed.
            </Typography>
            <Button variant="outlined" startIcon={<StarIcon />} onClick={() => setPicking(true)}>
              Pick clubs
            </Button>
          </Stack>
        )}
      </CardContent>
      {picking && <ClubPickerDialog onClose={() => setPicking(false)} />}
    </Card>
  );
}

const LINKS = [
  { to: '/directory', label: 'Directory', hint: 'Turfs, payments and medical contacts', icon: <MenuBookIcon /> },
  { to: '/polls', label: 'Polls', hint: 'Every poll, open and closed', icon: <HowToVoteIcon /> },
];

/** Shortcuts to the pages that live under Me. */
export function MeLinksCard() {
  return (
    <Card>
      <List disablePadding>
        {LINKS.map((l, i) => (
          <ListItemButton key={l.to} component={RouterLink} to={l.to} divider={i < LINKS.length - 1}>
            <ListItemIcon>{l.icon}</ListItemIcon>
            <ListItemText primary={l.label} secondary={l.hint} />
            <ChevronRightIcon color="action" />
          </ListItemButton>
        ))}
      </List>
    </Card>
  );
}

const MODES = [
  { value: 'light', label: 'Light', icon: <LightModeIcon fontSize="small" /> },
  { value: 'dark', label: 'Dark', icon: <DarkModeIcon fontSize="small" /> },
  { value: 'system', label: 'System', icon: <BrightnessAutoIcon fontSize="small" /> },
] as const;

/** Light, dark, or follow the phone's setting. Remembered on this device. */
export function AppearanceCard() {
  const { mode, setMode } = useColorScheme();
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Appearance
        </Typography>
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
      </CardContent>
    </Card>
  );
}
