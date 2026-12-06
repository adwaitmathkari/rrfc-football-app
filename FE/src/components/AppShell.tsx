import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BarChartIcon from '@mui/icons-material/BarChart';
import EventIcon from '@mui/icons-material/Event';
import HomeIcon from '@mui/icons-material/Home';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import {
  alpha,
  AppBar,
  Box,
  Button,
  ButtonBase,
  Container,
  IconButton,
  Toolbar,
  Tooltip,
  Typography,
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
      </AppBar>

      {/* Bottom padding keeps the last item clear of the floating nav bar */}
      <Container maxWidth="lg" sx={{ py: 3, pb: user ? 14 : 3 }}>
        {user && underMe && (
          <Button component={RouterLink} to="/me" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 1, ml: -1 }}>
            Me
          </Button>
        )}
        <Outlet />
      </Container>

      {user && <FloatingNav current={currentTab} />}

      {/* Closes itself once the password is changed (mustChangePassword becomes false) */}
      {user?.mustChangePassword && <ChangePasswordDialog open forced onClose={() => undefined} />}
    </>
  );
}

/** iOS-style tab bar: a frosted pill floating above the bottom edge, on every screen size. */
function FloatingNav({ current }: { current: string | false }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'calc(12px + env(safe-area-inset-bottom))',
        zIndex: 'appBar',
        width: 'min(440px, calc(100% - 24px))',
        display: 'flex',
        gap: 0.5,
        p: 0.75,
        borderRadius: 999,
        ...glass('bar'),
        border: `1px solid ${alpha('#fff', 0.7)}`,
        outline: (t) => `1px solid ${alpha(t.palette.primary.main, 0.06)}`,
        boxShadow: (t) => `0 12px 32px ${alpha(t.palette.primary.main, 0.18)}, 0 2px 6px ${alpha(t.palette.primary.main, 0.08)}`,
      }}
    >
      {TABS.map((t) => {
        const selected = current === t.path;
        return (
          <ButtonBase
            key={t.path}
            component={RouterLink}
            to={t.path}
            aria-current={selected ? 'page' : undefined}
            sx={{
              flex: 1,
              flexDirection: 'column',
              gap: 0.25,
              py: 0.75,
              borderRadius: 999,
              color: selected ? 'primary.main' : 'text.secondary',
              bgcolor: (th) => (selected ? alpha(th.palette.primary.main, 0.1) : 'transparent'),
              transition: 'background-color 180ms ease-out, color 180ms ease-out',
              '&:hover': { color: 'primary.main' },
              '&.Mui-focusVisible': { outline: (th) => `2px solid ${th.palette.primary.main}` },
              '& svg': { fontSize: 24 },
            }}
          >
            {t.icon}
            <Typography component="span" sx={{ fontSize: 11, fontWeight: selected ? 700 : 600, lineHeight: 1 }}>
              {t.label}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
