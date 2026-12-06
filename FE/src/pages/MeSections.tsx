import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EditIcon from '@mui/icons-material/Edit';
import HowToVoteIcon from '@mui/icons-material/HowToVote';
import MenuBookIcon from '@mui/icons-material/MenuBook';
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
  Typography,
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
