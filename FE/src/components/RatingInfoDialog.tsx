import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DirectionsRunIcon from '@mui/icons-material/DirectionsRun';
import GroupsIcon from '@mui/icons-material/Groups';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import SportsHandballIcon from '@mui/icons-material/SportsHandball';
import StarIcon from '@mui/icons-material/Star';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { Box, Button, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

/** How a rating is made: base (admins, then results) plus form. Explains the logic, not one player's numbers. */
export function RatingInfoDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogContent>
        <IconTile>
          <ShowChartIcon />
        </IconTile>
        <Typography variant="h6" sx={{ mt: 1.5 }}>
          Rating and form
        </Typography>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center', my: 2 }}>
          <Part value="6" label="Base" />
          <Typography color="text.secondary">+</Typography>
          <Part value="0.4" label="Form" color="success.main" />
          <Typography color="text.secondary">=</Typography>
          <Part value="6.4" label="Rating" dark />
        </Stack>

        <Stack spacing={1.5}>
          <Point icon={<StarIcon fontSize="small" />} title="Base">
            Starts as the average of the admins' ratings (whole numbers, 3 to 8). Then every result moves it: about
            +0.15 for a win between even teams, more for a surprise. It keeps what it gains.
          </Point>
          <Point icon={<ShowChartIcon fontSize="small" />} title="Form">
            Your recent streak, on top of the base. Older games fade, and it never goes past ±0.5. Half a game moves
            base and form half as much.
          </Point>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2, mb: 0.5 }}>
          One game, teams half a point apart:
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
          <Example value="+0.16" label="Win as favourites" good />
          <Example value="+0.29" label="Win as underdogs" good />
          <Example value="−0.29" label="Lose as favourites" />
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>
          Results can take a rating anywhere from 1 to 10.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" fullWidth onClick={onClose}>
          Got it
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** How "Suggest teams" works, from the ⓘ in the team picker. */
export function AutoTeamsInfoDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogContent>
        <IconTile>
          <AutoAwesomeIcon />
        </IconTile>
        <Typography variant="h6" sx={{ mt: 1.5 }}>
          How teams are suggested
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
          The app tries thousands of splits and keeps the ones that are most even on five things. Admins decide how much
          each one counts.
        </Typography>
        <Stack spacing={1.5}>
          <Point icon={<StarIcon fontSize="small" />} title="Skill">
            Base ratings add up to about the same. Not rated yet counts as 6.
          </Point>
          <Point icon={<SportsHandballIcon fontSize="small" />} title="Position">
            Main positions are spread evenly. With two keepers, each team always gets one.
          </Point>
          <Point icon={<DirectionsRunIcon fontSize="small" />} title="Stamina">
            Both teams can run about as much. Not set counts as the squad's average.
          </Point>
          <Point icon={<ShowChartIcon fontSize="small" />} title="Form">
            Players on a good run aren't all on one side.
          </Point>
          <Point icon={<GroupsIcon fontSize="small" />} title="Cohesion">
            How often pairs win when they're on the same team, once they've played enough games together.
          </Point>
          <Point icon={<ShuffleIcon fontSize="small" />} title="Shuffle">
            Gives the next split that's about as fair.
          </Point>
          <Point icon={<SwapHorizIcon fontSize="small" />} title="Half games">
            Two players who swap stay on the same team and count as one, at their average rating.
          </Point>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>
          With an odd number, the bigger team gets a lower average.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" fullWidth onClick={onClose}>
          Got it
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function IconTile({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        width: 48,
        height: 48,
        borderRadius: 3,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        background: 'linear-gradient(135deg, #ffb04a, var(--mui-palette-secondary-main))',
      }}
    >
      {children}
    </Box>
  );
}

export function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5}>
      <Box
        sx={{
          flex: 'none',
          width: 32,
          height: 32,
          borderRadius: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'secondary.main',
          bgcolor: 'rgb(247 147 30 / 0.12)',
        }}
      >
        {icon}
      </Box>
      <Box>
        <Typography variant="subtitle2">{title}</Typography>
        <Typography variant="body2" color="text.secondary">
          {children}
        </Typography>
      </Box>
    </Stack>
  );
}

function Part({ value, label, color, dark }: { value: string; label: string; color?: string; dark?: boolean }) {
  return (
    <Box
      sx={{
        minWidth: 68,
        textAlign: 'center',
        borderRadius: 2,
        px: 1.5,
        py: 0.75,
        bgcolor: dark ? 'primary.main' : 'action.hover',
        color: dark ? 'primary.contrastText' : undefined,
      }}
    >
      <Typography sx={{ fontSize: 24, fontWeight: 800, color: dark ? 'inherit' : (color ?? 'primary.main') }}>{value}</Typography>
      <Typography variant="caption" sx={{ fontWeight: 600, opacity: 0.8 }}>
        {label}
      </Typography>
    </Box>
  );
}

function Example({ value, label, good }: { value: string; label: string; good?: boolean }) {
  return (
    <Box sx={{ textAlign: 'center', borderRadius: 2, p: 1, bgcolor: 'action.hover' }}>
      <Typography sx={{ fontWeight: 800, color: good ? 'success.main' : 'error.main' }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.2, display: 'block' }}>
        {label}
      </Typography>
    </Box>
  );
}
