import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { api } from '../api/endpoints';
import type { Game, PlayerRating, Position, User } from '../api/types';
import { FormGuide } from '../components/FormGuide';
import { POSITION_META, PositionBadges, PositionDot } from '../components/PositionBadges';
import { PositionsEditor } from '../components/PositionsEditor';
import { RatingInfoDialog } from '../components/RatingInfoDialog';
import { PAGE, ShowMore } from '../components/ShowMore';
import { StaminaSelect } from '../components/StaminaSelect';
import { TeamChip } from '../components/TeamChip';
import { useAuth } from '../context/AuthContext';
import { useLoad, usePastGameStats } from '../hooks/useLoad';
import { errorMessage, formatDate, gameStartsAt, type Outcome, outcomeFor, teamOf } from '../utils/format';
import { can, isAdmin, isSuperAdmin } from '../utils/roles';
import { MeLinksCard, MyClubsCard } from './MeSections';
import { MeSettingsCard } from './MeSettingsCard';

const HISTORY_SHOWN = 3;

/** Your football first, then things you change now and then; account details last. */
export function ProfilePage() {
  const { user } = useAuth();
  const { form, motm } = usePastGameStats();
  if (!user) return null;
  return (
    <Stack spacing={3}>
      <PlayerCard user={user} last5={form.get(user.id)} awards={motm.get(user.id) ?? 0} />
      <HowYouPlayCard user={user} />
      <MatchHistory userId={user.id} />
      <MyClubsCard user={user} />
      <MeLinksCard />
      <MeSettingsCard user={user} />
    </Stack>
  );
}

const signed = (n: number) => (n > 0 ? `+${n.toFixed(2)}` : n < 0 ? `−${Math.abs(n).toFixed(2)}` : '± 0');

/** Name, main position, rating, recent results and the four numbers people look for. */
function PlayerCard({ user, last5, awards }: { user: User; last5?: Outcome[]; awards: number }) {
  // Empty when the super admin has closed ratings to this user
  const ratings = useLoad(api.ratings);
  const rating = ratings.data?.[user.id];
  const main = user.positions[0];
  const played = user.wins + user.losses + user.draws;
  return (
    <Card>
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 0.5 }}>
              <Typography variant="h5" sx={{ overflowWrap: 'anywhere' }}>
                {user.name}
              </Typography>
              {isAdmin(user) && <Chip size="small" color="secondary" label={isSuperAdmin(user) ? 'Super admin' : 'Admin'} />}
            </Stack>
            {main && (
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mt: 0.75 }}>
                <PositionDot position={main} />
                <Typography color="text.secondary">{POSITION_META[main].label}</Typography>
              </Stack>
            )}
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1.5 }}>
              <Typography variant="body2" color="text.secondary">
                Last 5
              </Typography>
              <FormGuide outcomes={last5} size={20} />
            </Stack>
          </Box>
          {rating && <RatingBlock rating={rating} />}
        </Stack>

        <Box sx={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: '1fr', gap: 1, mt: 2.5 }}>
          <Tile value={String(played)} label="Played" />
          <Tile value={played > 0 ? `${Math.round((user.wins / played) * 100)}%` : '–'} label="Wins" />
          <Tile value={`${user.wins}-${user.losses}-${user.draws}`} label="W-L-D" />
          {can(user, 'motmResults') && <Tile value={String(awards)} label="MOTM" title="Man of the Match awards" />}
        </Box>
      </CardContent>
    </Card>
  );
}

/** Base (the admins' rating plus results since) plus form, with the split underneath. */
function RatingBlock({ rating: r }: { rating: PlayerRating }) {
  const [info, setInfo] = useState(false);
  return (
    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
        <IconButton size="small" onClick={() => setInfo(true)} aria-label="How ratings work">
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
        <Typography aria-label={`Your rating: ${r.rating.toFixed(1)}`} sx={{ fontSize: 48, fontWeight: 800, lineHeight: 1, color: 'primary.main' }}>
          {r.rating.toFixed(1)}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
        {r.base === null ? 'Not rated yet' : `Base ${+r.base.toFixed(2)}`}
        {r.base !== null && r.fromResults !== 0 && <Box>from results {signed(r.fromResults)}</Box>}
        <Box>
          Form{' '}
          <Box
            component="span"
            sx={{ fontWeight: 700, color: r.form > 0 ? 'success.main' : r.form < 0 ? 'error.main' : 'text.secondary' }}
          >
            {signed(r.form)}
          </Box>
        </Box>
      </Typography>
      {info && <RatingInfoDialog onClose={() => setInfo(false)} />}
    </Box>
  );
}

function Tile({ value, label, title }: { value: string; label: string; title?: string }) {
  return (
    <Box title={title} sx={{ textAlign: 'center', borderRadius: 2, px: 0.5, py: 1, bgcolor: 'action.hover', minWidth: 0 }}>
      <Typography sx={{ fontWeight: 800, fontSize: 17, whiteSpace: 'nowrap' }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
    </Box>
  );
}

/** What you tell the group about yourself; both help balance teams. */
function HowYouPlayCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const stamina = can(user, 'ownStamina');
  return (
    <Card>
      <CardContent>
        <Typography variant="h6">How you play</Typography>
        <Typography variant="body2" color="text.secondary">
          Used to balance teams.
        </Typography>
        <List disablePadding sx={{ mt: 1, mx: -1 }}>
          <ListItemButton divider={stamina} onClick={() => setEditing(true)} sx={{ px: 1, gap: 1 }}>
            <ListItemText
              primary="Positions"
              secondary={user.positions.map((p) => POSITION_META[p].label).join(', ') || 'Not set yet'}
            />
            <PositionBadges positions={user.positions} />
            <ChevronRightIcon color="action" />
          </ListItemButton>
          {stamina && (
            <ListItem sx={{ px: 1, gap: 1 }}>
              <ListItemText primary="Stamina" secondary="1 = tires quickly, 10 = runs all game" />
              {/* Saves as soon as a number is picked */}
              <StaminaSelect
                value={user.stamina}
                label="Your stamina"
                onSave={async (value) => setUser(await api.updateMe({ stamina: value }))}
              />
            </ListItem>
          )}
        </List>
      </CardContent>
      {editing && <MyPositionsDialog user={user} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function MyPositionsDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { setUser } = useAuth();
  const [draft, setDraft] = useState<Position[]>(user.positions);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ positions: draft }));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Your positions</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <PositionsEditor value={draft} onChange={setDraft} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const outcomeColor = { W: 'success', L: 'error', D: 'default' } as const;

/** Games you've played, newest first; a few at first so the rest of Me stays close. */
function MatchHistory({ userId }: { userId: string }) {
  const { data, error, loading } = useLoad(api.myGames);
  const [shown, setShown] = useState(HISTORY_SHOWN);
  const games = useMemo(() => data?.filter((g) => gameStartsAt(g) <= new Date()), [data]);

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Match history
        </Typography>
        {loading && <CircularProgress size={24} />}
        {error && <Alert severity="error">{error}</Alert>}
        {games && games.length === 0 && <Typography color="text.secondary">No matches yet.</Typography>}
        {games && games.length > 0 && (
          <>
            <List disablePadding sx={{ mx: -1 }}>
              {games.slice(0, shown).map((g, i) => (
                <HistoryRow key={g.id} game={g} userId={userId} divider={i < Math.min(shown, games.length) - 1} />
              ))}
            </List>
            <ShowMore total={games.length} shown={shown} onMore={() => setShown(shown + PAGE)} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** One game: score, date and place, your team and result. Tapping it opens the game. */
function HistoryRow({ game, userId, divider }: { game: Game; userId: string; divider: boolean }) {
  const team = teamOf(game, userId);
  const outcome = outcomeFor(game, userId);
  return (
    <ListItemButton component={RouterLink} to={`/games/${game.id}`} divider={divider} sx={{ px: 1, gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {game.score ? `Blue ${game.score.team1} – ${game.score.team2} White` : 'No score yet'}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {formatDate(game.date)} · {game.location}
        </Typography>
      </Box>
      {/* Squad games can be on the list before teams are picked */}
      <TeamChip team={team} label={team === 'blue' ? 'Blue' : team === 'white' ? 'White' : 'Squad'} />
      {outcome && <Chip size="small" label={outcome} color={outcomeColor[outcome]} sx={{ width: 32, fontWeight: 700 }} />}
    </ListItemButton>
  );
}
