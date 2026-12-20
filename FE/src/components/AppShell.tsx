import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BarChartIcon from '@mui/icons-material/BarChart';
import EventIcon from '@mui/icons-material/Event';
import HomeIcon from '@mui/icons-material/Home';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import {
  AppBar,
  Badge,
  Box,
  Button,
  ButtonBase,
  Container,
  IconButton,
  type Theme,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useLayoutEffect } from 'react';
import { Link as RouterLink, Outlet, useLocation, useNavigationType } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { AdminTasksProvider, useAdminTasks } from '../context/AdminTasksContext';
import { useScrolledDown } from '../hooks/useScrolledDown';
import { glass, HAIRLINE } from '../theme';
import { isAdmin } from '../utils/roles';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { ConfirmLogout } from './ConfirmLogout';

/** Pages without their own tab; they live under Me */
const UNDER_ME = ['/directory', '/polls'];

const TABS = [
  { label: 'Home', path: '/home', icon: <HomeIcon /> },
  { label: 'Games', path: '/games', icon: <EventIcon /> },
  { label: 'Stats', path: '/stats', icon: <BarChartIcon /> },
  { label: 'Admin', path: '/admin', icon: <AdminPanelSettingsIcon />, adminOnly: true },
  { label: 'Me', path: '/me', icon: <PersonIcon />, also: UNDER_ME },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  // A new page opens at the top; Back and Forward are left to the browser, which returns to where you were.
  // Layout effect: runs before a page's own effects, so a linked game can still scroll itself into view.
  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const currentTab =
    TABS.find((t) => [t.path, ...(t.also ?? [])].some((p) => pathname.startsWith(p)))?.path ?? false;
  const underMe = UNDER_ME.some((p) => pathname.startsWith(p));

  return (
    <AdminTasksProvider>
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
              <ConfirmLogout onConfirm={logout}>
                {(ask) => (
                  <Tooltip title="Log out">
                    <IconButton color="inherit" onClick={ask}>
                      <LogoutIcon />
                    </IconButton>
                  </Tooltip>
                )}
              </ConfirmLogout>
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

      {user && <FloatingNav current={currentTab} pathname={pathname} />}

      {/* Closes itself once the password is changed (mustChangePassword becomes false) */}
      {user?.mustChangePassword && <ChangePasswordDialog open forced onClose={() => undefined} />}
    </AdminTasksProvider>
  );
}

const NAV_MOTION = '220ms ease-out';

/**
 * iOS-style tab bar: a frosted pill floating above the bottom edge, on every screen size. On phones it
 * shrinks to icons while scrolling down, and comes back on a short scroll up or a change of page.
 */
function FloatingNav({ current, pathname }: { current: string | false; pathname: string }) {
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const compact = useScrolledDown(pathname) && phone;
  const { user } = useAuth();
  const { count } = useAdminTasks();
  const tabs = TABS.filter((t) => !t.adminOnly || isAdmin(user));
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
        // 62px a tab, or a little tighter with the Admin tab, so it still fits small phones
        width: compact ? (tabs.length > 4 ? 290 : 248) : 'min(440px, calc(100% - 24px))',
        display: 'flex',
        gap: 0.5,
        p: compact ? 0.5 : 0.75,
        transition: `width ${NAV_MOTION}, padding ${NAV_MOTION}`,
        '@media (prefers-reduced-motion: reduce)': { '&, & *': { transition: 'none !important' } },
        borderRadius: 999,
        ...glass('bar'),
        border: HAIRLINE,
        boxShadow: '0 12px 32px rgb(var(--rrfc-shade) / 0.2), 0 2px 6px rgb(var(--rrfc-shade) / 0.1)',
      }}
    >
      {tabs.map((t) => {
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
              // 44px tall when compact: still an easy tap
              py: compact ? 1.25 : 0.75,
              borderRadius: 999,
              color: selected ? 'primary.main' : 'text.secondary',
              bgcolor: selected ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.14)' : 'transparent',
              transition: `background-color 180ms ease-out, color 180ms ease-out, padding ${NAV_MOTION}`,
              '&:hover': { color: 'primary.main' },
              '&.Mui-focusVisible': { outline: '2px solid var(--mui-palette-primary-main)' },
              '& svg': { fontSize: 24 },
            }}
          >
            {t.adminOnly ? (
              <Badge badgeContent={count} color="error" aria-label={count > 0 ? `${count} to do` : undefined}>
                {t.icon}
              </Badge>
            ) : (
              t.icon
            )}
            {/* Hidden by size, not removed, so screen readers still get the name */}
            <Typography
              component="span"
              sx={{
                fontSize: 11,
                fontWeight: selected ? 700 : 600,
                lineHeight: '13px',
                height: compact ? 0 : 13,
                opacity: compact ? 0 : 1,
                overflow: 'hidden',
                transition: `height ${NAV_MOTION}, opacity 120ms ease-out`,
              }}
            >
              {t.label}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
