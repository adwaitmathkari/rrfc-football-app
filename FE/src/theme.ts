import { alpha, createTheme } from '@mui/material';

/** Colours taken from the RRFC crest: fort navy, flame red and orange. See FE/DESIGN.md. */
export const RRFC = { navy: '#1e2a47', red: '#e2332b', orange: '#f7931e', cream: '#fdf6ee', ink: '#16161a' };

/** How solid each kind of glass is: cards, the top/bottom bars, and dialogs/menus that hold forms. */
const STRENGTH = { panel: 0.62, bar: 0.7, sheet: 0.88 } as const;

/** Frosted glass surface. Falls back to solid white where blur isn't supported or less transparency is asked for. */
export function glass(strength: keyof typeof STRENGTH = 'panel') {
  const blur = strength === 'panel' ? 20 : 28;
  return {
    backgroundColor: alpha('#fff', STRENGTH[strength]),
    backdropFilter: `blur(${blur}px) saturate(180%)`,
    WebkitBackdropFilter: `blur(${blur}px) saturate(180%)`,
    '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))': { backgroundColor: '#fff' },
    '@media (prefers-reduced-transparency: reduce)': { backgroundColor: '#fff', backdropFilter: 'none' },
  } as const;
}

const HAIRLINE = `1px solid ${alpha('#fff', 0.7)}`;
const SOFT_SHADOW = `0 1px 2px ${alpha(RRFC.navy, 0.06)}, 0 8px 24px ${alpha(RRFC.navy, 0.08)}`;
const FONT = [
  '-apple-system',
  'BlinkMacSystemFont',
  '"SF Pro Text"',
  '"Segoe UI Variable Text"',
  '"Segoe UI"',
  'Roboto',
  '"Helvetica Neue"',
  'Arial',
  'sans-serif',
].join(',');
const heading = { fontWeight: 700, letterSpacing: '-0.02em' };

export const theme = createTheme({
  palette: {
    primary: { main: RRFC.navy },
    secondary: { main: RRFC.orange, contrastText: '#fff' },
    error: { main: RRFC.red },
    background: { default: RRFC.cream, paper: '#fff' },
    text: { primary: RRFC.ink, secondary: alpha(RRFC.ink, 0.6) },
    divider: alpha(RRFC.navy, 0.1),
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: FONT,
    h4: heading,
    h5: heading,
    h6: { ...heading, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
    overline: { fontWeight: 600, letterSpacing: '0.08em' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          WebkitFontSmoothing: 'antialiased',
          // Warm floodlight glows in the crest colours, so the glass has something to frost
          backgroundImage: [
            `radial-gradient(60vmax 50vmax at 0% 0%, ${alpha(RRFC.orange, 0.45)}, transparent 70%)`,
            `radial-gradient(50vmax 45vmax at 100% 10%, ${alpha(RRFC.red, 0.32)}, transparent 70%)`,
            `radial-gradient(70vmax 50vmax at 50% 110%, ${alpha(RRFC.navy, 0.3)}, transparent 70%)`,
          ].join(','),
          backgroundAttachment: 'fixed',
          minHeight: '100vh',
        },
        // Faded crest behind the whole app; pseudo-element so only the image is transparent
        'body::before': {
          content: '""',
          position: 'fixed',
          inset: 0,
          background: 'url(/logo.jpg) center / min(70vw, 520px) no-repeat',
          opacity: 0.06,
          // The JPG has a white background; multiply makes the white invisible
          mixBlendMode: 'multiply',
          pointerEvents: 'none',
          zIndex: -1,
        },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: {
        root: { ...glass('bar'), color: RRFC.navy, borderBottom: `1px solid ${alpha(RRFC.navy, 0.08)}` },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          ...glass('panel'),
          borderRadius: 20,
          border: HAIRLINE,
          boxShadow: SOFT_SHADOW,
          transition: 'transform 180ms ease-out, box-shadow 180ms ease-out',
          '@media (hover: hover) and (prefers-reduced-motion: no-preference)': {
            '&:hover': { transform: 'translateY(-1px)', boxShadow: `${SOFT_SHADOW}, 0 12px 32px ${alpha(RRFC.navy, 0.06)}` },
          },
        },
      },
    },
    // Lists and boxes inside cards and dialogs: a light tint, not glass on glass
    MuiPaper: {
      styleOverrides: {
        outlined: { backgroundColor: alpha('#fff', 0.55), borderColor: alpha(RRFC.navy, 0.1) },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { ...glass('sheet'), borderRadius: 20, border: HAIRLINE, boxShadow: `0 24px 64px ${alpha(RRFC.navy, 0.25)}` },
        paperFullScreen: { borderRadius: 0 },
      },
    },
    MuiPopover: { styleOverrides: { paper: { ...glass('sheet'), border: HAIRLINE, boxShadow: SOFT_SHADOW } } },
    MuiMenu: { styleOverrides: { paper: { ...glass('sheet') } } },
    MuiAutocomplete: { styleOverrides: { paper: { ...glass('sheet'), border: HAIRLINE, boxShadow: SOFT_SHADOW } } },
    MuiBackdrop: {
      styleOverrides: { root: { backgroundColor: alpha(RRFC.navy, 0.25), backdropFilter: 'blur(4px)' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 999, paddingInline: 16 } },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 500 } } },
    MuiOutlinedInput: {
      styleOverrides: { root: { backgroundColor: alpha('#fff', 0.6), borderRadius: 12 } },
    },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3 } } },
    MuiBottomNavigation: { styleOverrides: { root: { backgroundColor: 'transparent' } } },
    MuiBottomNavigationAction: {
      styleOverrides: { root: { '&.Mui-selected': { color: RRFC.navy } }, label: { fontWeight: 600 } },
    },
    MuiAlert: { styleOverrides: { root: { borderRadius: 14 } } },
  },
});
