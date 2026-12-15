import { alpha, createTheme } from '@mui/material';

/** Colours taken from the RRFC crest: fort navy, flame red and orange. See FE/DESIGN.md. */
const RRFC = { navy: '#1e2a47', red: '#e2332b', orange: '#f7931e', cream: '#fdf6ee', ink: '#16161a', night: '#0b1020' };

/**
 * Colours that change between light and dark mode but aren't part of MUI's palette.
 * Each is an "r g b" triple so it can be used with any opacity: rgb(var(--rrfc-glass) / 0.6).
 */
const SCHEME_VARS = {
  light: {
    '--rrfc-glass': '255 255 255',
    '--rrfc-tile': '255 255 255 / 0.96',
    '--rrfc-hairline': '255 255 255 / 0.7',
    '--rrfc-shade': '30 42 71',
  },
  dark: {
    '--rrfc-glass': '24 30 50',
    '--rrfc-tile': '38 46 72 / 0.9',
    '--rrfc-hairline': '255 255 255 / 0.1',
    '--rrfc-shade': '0 0 0',
  },
};

/** How solid each kind of glass is: cards, the top/bottom bars, and dialogs/menus that hold forms. */
const STRENGTH = { panel: 0.62, bar: 0.72, sheet: 0.9 } as const;

/** Frosted glass surface, in light or dark. Solid where blur isn't supported or less transparency is asked for. */
export function glass(strength: keyof typeof STRENGTH = 'panel') {
  const blur = strength === 'panel' ? 20 : 28;
  const solid = 'rgb(var(--rrfc-glass))';
  return {
    backgroundColor: `rgb(var(--rrfc-glass) / ${STRENGTH[strength]})`,
    backdropFilter: `blur(${blur}px) saturate(180%)`,
    WebkitBackdropFilter: `blur(${blur}px) saturate(180%)`,
    '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))': { backgroundColor: solid },
    '@media (prefers-reduced-transparency: reduce)': { backgroundColor: solid, backdropFilter: 'none' },
  } as const;
}

/** Game tiles: near-solid white in light mode (a lighter panel than the glass in dark mode) so they stand out from the page. */
export const GAME_TILE = { backgroundColor: 'rgb(var(--rrfc-tile))' } as const;

/** Thin bright edge that makes glass catch the light; dimmer in dark mode. */
export const HAIRLINE = '1px solid rgb(var(--rrfc-hairline))';
const SOFT_SHADOW = '0 1px 2px rgb(var(--rrfc-shade) / 0.06), 0 8px 24px rgb(var(--rrfc-shade) / 0.1)';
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
  // Light, dark, or follow the phone; MUI remembers the choice per device (see AppearanceCard)
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: RRFC.navy },
        secondary: { main: RRFC.orange, contrastText: '#fff' },
        error: { main: RRFC.red },
        background: { default: RRFC.cream, paper: '#fff' },
        text: { primary: RRFC.ink, secondary: alpha(RRFC.ink, 0.6) },
        divider: alpha(RRFC.navy, 0.1),
      },
    },
    dark: {
      palette: {
        // Navy disappears on a night background, so "Blue" turns a lighter blue in dark mode
        primary: { main: '#9db8ff', contrastText: RRFC.night },
        secondary: { main: RRFC.orange, contrastText: RRFC.night },
        error: { main: '#ff6359' },
        background: { default: RRFC.night, paper: '#161c2e' },
        text: { primary: '#f2f3f7', secondary: alpha('#f2f3f7', 0.66) },
        divider: alpha('#fff', 0.12),
      },
    },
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
        ':root': SCHEME_VARS.light,
        ':root.dark': SCHEME_VARS.dark,
        body: {
          WebkitFontSmoothing: 'antialiased',
          // Long unbroken text (a pasted link, a 50-letter name) wraps instead of pushing the page sideways
          overflowWrap: 'break-word',
          minHeight: '100vh',
        },
        // Faded crest behind the whole app, on the plain page colour. A pseudo-element, so only the image is
        // faint and the content on top isn't. The JPG has a white background: in light mode `multiply` makes
        // the white vanish; in dark mode the crest is turned to a pale outline and added with `screen`.
        'body::before': {
          content: '""',
          position: 'fixed',
          inset: 0,
          zIndex: -1,
          pointerEvents: 'none',
          background: 'url(/logo.jpg) center / min(70vw, 520px) no-repeat',
          opacity: 0.08,
          mixBlendMode: 'multiply',
        },
        ':root.dark body::before': {
          filter: 'grayscale(1) invert(1)',
          mixBlendMode: 'screen',
          opacity: 0.07,
        },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: {
        root: ({ theme }) => ({
          ...glass('bar'),
          color: theme.vars.palette.text.primary,
          borderBottom: `1px solid ${theme.vars.palette.divider}`,
        }),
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
            '&:hover': { transform: 'translateY(-1px)', boxShadow: `${SOFT_SHADOW}, 0 12px 32px rgb(var(--rrfc-shade) / 0.08)` },
          },
        },
      },
    },
    // Lists and boxes inside cards and dialogs: a light tint, not glass on glass
    MuiPaper: {
      styleOverrides: {
        outlined: ({ theme }) => ({ backgroundColor: 'rgb(var(--rrfc-glass) / 0.5)', borderColor: theme.vars.palette.divider }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { ...glass('sheet'), borderRadius: 20, border: HAIRLINE, boxShadow: '0 24px 64px rgb(var(--rrfc-shade) / 0.3)' },
        paperFullScreen: { borderRadius: 0 },
      },
    },
    MuiPopover: { styleOverrides: { paper: { ...glass('sheet'), border: HAIRLINE, boxShadow: SOFT_SHADOW } } },
    MuiMenu: { styleOverrides: { paper: { ...glass('sheet') } } },
    MuiAutocomplete: { styleOverrides: { paper: { ...glass('sheet'), border: HAIRLINE, boxShadow: SOFT_SHADOW } } },
    MuiBackdrop: {
      styleOverrides: { root: { backgroundColor: alpha(RRFC.night, 0.3), backdropFilter: 'blur(4px)' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 999, paddingInline: 16 } },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 500 } } },
    MuiOutlinedInput: {
      styleOverrides: { root: { backgroundColor: 'rgb(var(--rrfc-glass) / 0.6)', borderRadius: 12 } },
    },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 14 } } },
  },
});
