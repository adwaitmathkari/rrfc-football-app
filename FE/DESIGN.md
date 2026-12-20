# RRFC design system

The look every screen follows. The values live in `src/theme.ts`; this file says why, so new
screens stay consistent. Read it before changing any UI.

## North star: "floodlit glass"

Apple-style calm: frosted glass panels floating over a plain, warm background with the club's faded
crest. Content is the hero; chrome stays light and quiet. It should feel like a
polished phone app, not an admin console.

## Colour

| Role | Value | Use |
|---|---|---|
| Navy (primary) | `#1e2a47` | Text accents, primary buttons, selected states, Blue team |
| Flame red (error) | `#e2332b` | Live matches, destructive actions, errors |
| Orange (secondary) | `#f7931e` | Highlights |
| Cream (page) | `#fdf6ee` | Page background |
| Ink | `#16161a` / 60% | Body text / secondary text |

The page background is the plain page colour (cream in light mode, deep navy in dark) with the
faded RRFC crest centred behind everything: `logo.jpg` at 8% opacity, blended so its white backing
disappears (pale outline in dark mode). It is fixed, never animates, and stays out of the way of
content. Glass panels sit over it; keep the crest this faint so text is always easy to read.

## Light, dark and system

Users pick Light, Dark or System on the Me page (stored per device by MUI; System is the
default). Dark mode is "floodlit night": a deep navy page (`#0b1020`), smoked glass, and the crest
shown as a pale outline. In dark mode primary turns a lighter blue (`#9db8ff`) so the Blue team and buttons
stay readable.

- Use palette names (`primary.main`, `text.secondary`, `divider`) or the CSS variables, never raw
  hex, so both modes work. In `sx` callbacks use `var(--mui-palette-…)`, not `theme.palette`.
- Colours outside MUI's palette (glass, edge, shadow) are `--rrfc-*` variables set per
  mode in `theme.ts`, written as "r g b" so any opacity works: `rgb(var(--rrfc-glass) / 0.6)`.
- Things that are literally a colour stay fixed in both modes: the White team chip, the QR code
  backing, position badges.

## Glass

Three strengths, all from `glass()` in `src/theme.ts`:

- **Panel** (cards): white (light) or smoked navy (dark) at 62%, `blur(20px) saturate(180%)`, 1px white hairline at 70%, soft
  shadow. Most surfaces.
- **Bar** (top bar, floating tab bar): 72%, stronger blur. Stays readable over scrolling content.
- **Sheet** (dialogs, menus, dropdowns): 90%. Forms and lists need near-solid backing.

Rules:
- Text on glass must keep WCAG AA contrast; if in doubt, use a stronger strength.
- Inner lists and boxes inside a card are not glass again (no glass on glass); they get a light
  tint and a hairline instead.
- Users who ask the OS for less transparency, and browsers without `backdrop-filter`, get
  solid surfaces automatically.

## Type

System fonts (`-apple-system`, SF Pro, Segoe UI on Windows, Roboto on Android). Headings are
bold with slightly tight letter spacing; no ALL-CAPS buttons or tabs. Section labels are small
caps-style overlines in secondary text.

## Shape and spacing

- Cards and dialogs: 20px corners. Inputs: 12px. Buttons and chips: fully rounded pills.
- MUI's 8px spacing grid; card content 16–20px padding.
- Buttons don't cast shadows; elevation comes from the glass, not from drop shadows.

## Navigation

One floating tab bar (Home, Games, Stats, Me; admins also get Admin before Me, with a red count of
their tasks) on every screen size: a frosted pill 12px above the
bottom edge (plus the phone's safe area), max 440px wide. The current tab gets a soft navy tint.
On phones it shrinks to icons only while scrolling down, and expands after a short scroll up, near the
top, or on a new page. All icons stay visible and tappable (44px) when small.
Me is the same for everyone; anything only admins do (tasks, group settings, users) goes on Admin.
Me runs from football to admin chores: player card, how you play, match history, clubs, links, then
Settings (appearance, name, email, phone, password, log out) at the bottom.
The next RRFC game is the one big card (`NextGameCard`, on Home and Games). Other games are one-line rows
that open the details over the list at `/games/:id`, so the list keeps its place.
The API's `name` is always the one to show (nickname or own name); `realName` is only for the person and admins.
Pages under Me (Directory, Polls) keep Me highlighted and show a "← Me" link. Page content keeps
enough bottom padding to scroll clear of the bar.

## Motion

Short and soft: 150–200ms ease-out on hover and press (cards lift 1px on hover with pointer
devices only). Respect `prefers-reduced-motion`.

## Don't

- No hard-coded colours in components; use the palette (`primary.main`, `text.secondary`, …).
  Exceptions: position badge colours and the white QR backing, which must stay fixed.
- No dark heavy shadows, no gradients on cards, no glass on glass.
