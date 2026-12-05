import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BarChartIcon from '@mui/icons-material/BarChart';
import EventIcon from '@mui/icons-material/Event';
import HomeIcon from '@mui/icons-material/Home';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Container,
  IconButton,
  Paper,
  Tab,
  Tabs,
  type Theme,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { glass } from '../theme';
import { ChangePasswordDialog } from './ChangePasswordDialog';

/** Pages without their own tab; they live under Me */
const UNDER_ME = ['/directory', '/polls'];

const TABS = [
  { label: 'Home', path: '/home', icon: <HomeIcon /> },
  { label: 'Games', path: '/games', icon: <EventIcon /> },
  { label: 'Stats', path: '/stats', icon: <BarChartIcon /> },
  { label: 'Me', path: '/me', icon: <PersonIcon />, also: UNDER_ME },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));

  const currentTab =
    TABS.find((t) => [t.path, ...(t.also ?? [])].some((p) => pathname.startsWith(p)))?.path ?? false;
  const underMe = UNDER_ME.some((p) => pathname.startsWith(p));

  return (
    <>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 2 }}>
          <Box
            component="img"
            src="/logo.jpg"
            alt=""
            sx={{ height: 40, bgcolor: '#fff', borderRadius: 2, p: 0.25, boxShadow: 1 }}
          />
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700, letterSpacing: 1 }}>
            RRFC
          </Typography>
          {user && (
            <>
              <Typography sx={{ display: { xs: 'none', md: 'block' } }}>{user.name}</Typography>
              <Tooltip title="Log out">
                <IconButton color="inherit" onClick={() => void logout()}>
                  <LogoutIcon />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Toolbar>
        {user && !phone && (
          <Tabs value={currentTab} variant="fullWidth" textColor="inherit" indicatorColor="primary">
            {TABS.map((t) => (
              <Tab
                key={t.path}
                label={t.label}
                icon={t.icon}
                iconPosition="start"
                value={t.path}
                component={RouterLink}
                to={t.path}
                sx={{ minHeight: 48 }}
              />
            ))}
          </Tabs>
        )}
      </AppBar>

      {/* Bottom padding keeps the last item clear of the phone's bottom bar */}
      <Container maxWidth="lg" sx={{ py: 3, pb: user && phone ? 11 : 3 }}>
        {user && underMe && (
          <Button component={RouterLink} to="/me" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 1, ml: -1 }}>
            Me
          </Button>
        )}
        <Outlet />
      </Container>

      {user && phone && (
        <Paper
          elevation={0}
          square
          sx={{
            ...glass('bar'),
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 'appBar',
            borderTop: 1,
            borderColor: 'divider',
            pb: 'env(safe-area-inset-bottom)',
          }}
        >
          <BottomNavigation showLabels value={currentTab}>
            {TABS.map((t) => (
              <BottomNavigationAction
                key={t.path}
                label={t.label}
                icon={t.icon}
                value={t.path}
                component={RouterLink}
                to={t.path}
              />
            ))}
          </BottomNavigation>
        </Paper>
      )}

      {/* Closes itself once the password is changed (mustChangePassword becomes false) */}
      {user?.mustChangePassword && <ChangePasswordDialog open forced onClose={() => undefined} />}
    </>
  );
}
