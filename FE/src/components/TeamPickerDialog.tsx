import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ReplayIcon from '@mui/icons-material/Replay';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import TuneIcon from '@mui/icons-material/Tune';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  type Theme,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { Game, Position, PublicUser } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useLoad } from '../hooks/useLoad';
import { averageRating, DEFAULT_RATING } from '../utils/balance';
import { errorMessage, formatDate, type Outcome, type Team, teamsComplete } from '../utils/format';
import { type Half, shareOf, spotCount, spotsOf } from '../utils/half';
import { DEFAULT_CAP, findRematch, MAX_CAP, type Rematch } from '../utils/rematch';
import { can, isAdmin } from '../utils/roles';
import { FormGuide } from './FormGuide';
import { AutoTeamsInfoDialog } from './RatingInfoDialog';
import { WHITE_TEAM_SX } from './TeamChip';
import { TeamSettingsDialog } from './TeamSettingsDialog';
import { POSITION_ORDER, PositionBadges, PositionDot } from './PositionBadges';

interface Props {
  game: Game;
  userOf: (id: string) => PublicUser | undefined;
  /** Each player's last 5 results, shown next to their name */
  form: Map<string, Outcome[]>;
  /** Past games, to offer a rematch when (nearly) the same players played recently */
  past: Game[];
  /** Group setting: how many players may differ for a rematch */
  rematchCap?: number;
  onSettingsChanged: () => void;
  onClose: () => void;
  onSaved: (game: Game) => void;
}

type Choice = Team | 'none';

/** Sort key: main position (GK first), players with none last, then name. */
const rank = (u: PublicUser | undefined) => {
  const main = u?.positions[0];
  return main ? POSITION_ORDER.indexOf(main) : POSITION_ORDER.length;
};

/**
 * Per-player Blue / – / White switches, with a live count and position mix per team. Members can open it
 * to try out suggestions; only admins can set and save teams.
 */
export function TeamPickerDialog({ game, userOf, form, past, rematchCap, onSettingsChanged, onClose, onSaved }: Props) {
  const { user } = useAuth();
  const canSave = isAdmin(user);
  const seesRatings = can(user, 'othersRating');
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const [choice, setChoice] = useState<Record<string, Choice>>(() => {
    const initial: Record<string, Choice> = {};
    game.players.forEach((id) => (initial[id] = 'none'));
    game.team1.forEach((id) => (initial[id] = 'blue'));
    game.team2.forEach((id) => (initial[id] = 'white'));
    return initial;
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [info, setInfo] = useState(false);
  const [tuning, setTuning] = useState(false);
  // Base ratings from the admins; anyone not rated yet (or if they can't load) counts as 6
  const ratings = useLoad(api.ratings);
  const baseOf = (id: string) => ratings.data?.[id]?.base ?? DEFAULT_RATING;
  const [rematchUsed, setRematchUsed] = useState(false);
  // Group setting; the page loads it, and a change here saves it for everyone
  const [capChoice, setCap] = useState<number | null>(null);
  const cap = capChoice ?? rematchCap ?? DEFAULT_CAP;
  const rematch = useMemo(() => (game.score ? null : findRematch(game.players, game.id, past, cap)), [game, past, cap]);
  const changeCap = async (n: number) => {
    const before = cap;
    setCap(n);
    setRematchUsed(false);
    try {
      setCap((await api.updateSettings({ rematchCap: n })).rematchCap);
      onSettingsChanged();
    } catch (err) {
      setCap(before);
      setError(`Couldn't change the rematch setting: ${errorMessage(err)}`);
    }
  };

  const squad = useMemo(
    () =>
      [...game.players].sort(
        (a, b) => rank(userOf(a)) - rank(userOf(b)) || (userOf(a)?.name ?? '').localeCompare(userOf(b)?.name ?? ''),
      ),
    [game.players, userOf],
  );
  const team1 = squad.filter((id) => choice[id] === 'blue');
  const team2 = squad.filter((id) => choice[id] === 'white');
  const unassigned = squad.length - team1.length - team2.length;
  const complete = teamsComplete({ players: squad, team1, team2 });
  const averageOf = (ids: string[]) => averageRating(ids.map((id) => ({ rating: baseOf(id), share: shareOf(id, game.half) })));
  // One row per spot: two players who swap are picked together
  const spots = spotsOf(squad, game.half);
  const blueAvg = averageOf(team1);
  const whiteAvg = averageOf(team2);

  const setTeams = ({ blue, white }: { blue: string[]; white: string[] }) => {
    const next: Record<string, Choice> = {};
    squad.forEach((id) => (next[id] = 'none'));
    blue.forEach((id) => (next[id] = 'blue'));
    white.forEach((id) => (next[id] = 'white'));
    setChoice(next);
  };

  /** The server works the teams out, by the group's settings. True if it worked. */
  const askForTeams = async (current: { blue: string[]; white: string[] }, keep = false): Promise<boolean> => {
    setSuggesting(true);
    setError(null);
    try {
      setTeams(await api.suggestTeams(game.id, current, keep));
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setSuggesting(false);
    }
  };

  /** Fill both teams fairly; pressing again gives the next fair split. */
  const suggest = async () => {
    if (!(await askForTeams({ blue: team1, white: team2 }))) return;
    setSuggested(true);
    setRematchUsed(false);
  };

  /** Same sides as last time; anyone new goes wherever keeps it fairest. */
  const applyRematch = async (r: Rematch) => {
    if (await askForTeams({ blue: r.blue, white: r.white }, true)) setRematchUsed(true);
  };

  const problems: string[] = [];
  if (game.score && !complete) problems.push('This game has a score, so every player must be on a team.');
  if (team1.length > 20 || team2.length > 20) problems.push('A team can have at most 20 players.');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { date, timeFrom, timeTo, location, turfId, players, score } = game;
      // Tag the game as a rematch when its teams came from one; a fresh suggestion clears the tag
      const rematchOf = rematchUsed && rematch ? rematch.game.id : suggested ? null : undefined;
      onSaved(await api.updateGame(game.id, { date, timeFrom, timeTo, location, turfId, players, team1, team2, score, rematchOf, updatedAt: game.updatedAt }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle sx={{ pb: 1 }}>{canSave ? 'Pick teams' : 'Suggest teams'}</DialogTitle>
      <Box sx={{ px: 3, pb: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        {!canSave && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Try out fair teams. Nothing is saved; an admin picks the final ones.
          </Typography>
        )}
        {canSave && !game.score && squad.length >= 4 && (
          <RematchBanner
            rematch={rematch}
            squadSize={squad.length}
            used={rematchUsed}
            cap={cap}
            onCapChange={changeCap}
            nameOf={(id) => userOf(id)?.name ?? 'A new player'}
            onUse={() => rematch && void applyRematch(rematch)}
          />
        )}
        <Stack direction="row" spacing={1}>
          <TeamSummary team="blue" ids={team1} half={game.half} userOf={userOf} />
          <TeamSummary team="white" ids={team2} half={game.half} userOf={userOf} />
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
          <Box>
            <Typography variant="caption" color={unassigned > 0 ? 'warning.main' : 'success.main'} sx={{ display: 'block' }}>
              {unassigned > 0 ? `${unassigned} not on a team yet` : 'Everyone is on a team ✓'}
            </Typography>
            {seesRatings && team1.length > 0 && team2.length > 0 && (
              <Typography variant="caption" color="text.secondary" title="Average base rating">
                Avg: Blue {blueAvg.toFixed(1)} · White {whiteAvg.toFixed(1)}
              </Typography>
            )}
          </Box>
          {!game.score && squad.length >= 2 && can(user, 'suggestTeams') && (
            <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0 }}>
              <IconButton size="small" onClick={() => setInfo(true)} aria-label="How teams are suggested">
                <InfoOutlinedIcon fontSize="small" />
              </IconButton>
              {can(user, 'teamWeights') && (
                <IconButton size="small" onClick={() => setTuning(true)} aria-label="Team suggestion settings" sx={{ mr: 0.5 }}>
                  <TuneIcon fontSize="small" />
                </IconButton>
              )}
              <Button
                size="small"
                variant={suggested ? 'outlined' : 'contained'}
                color="secondary"
                startIcon={suggested ? <ShuffleIcon /> : <AutoAwesomeIcon />}
                onClick={() => void suggest()}
                disabled={suggesting}
                sx={{ flexShrink: 0 }}
              >
                {suggested ? 'Shuffle' : 'Suggest teams'}
              </Button>
            </Stack>
          )}
          {info && <AutoTeamsInfoDialog onClose={() => setInfo(false)} />}
          {tuning && <TeamSettingsDialog onClose={() => setTuning(false)} />}
        </Stack>
      </Box>
      <DialogContent sx={{ pt: 1.5 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        <Paper variant="outlined">
          {spots.map((spot, i) => {
            const names = spot.map((id) => userOf(id)?.name ?? 'Unknown player');
            return (
              <Stack
                key={spot[0]}
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', px: 1.5, py: 0.75, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}
              >
                <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
                  {spot.map((id, n) => (
                    <Box key={id}>
                      <Typography noWrap>{names[n]}</Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        {seesRatings && (
                          <Typography
                            variant="caption"
                            sx={{ fontWeight: 700, minWidth: 22 }}
                            color={ratings.data?.[id]?.base == null ? 'text.secondary' : 'text.primary'}
                            title={ratings.data?.[id]?.base == null ? 'Not rated yet, counts as 6' : 'Base rating'}
                          >
                            {+baseOf(id).toFixed(1)}
                          </Typography>
                        )}
                        <PositionBadges positions={userOf(id)?.positions ?? []} />
                        <FormGuide outcomes={form.get(id)} size={14} />
                      </Stack>
                    </Box>
                  ))}
                  {shareOf(spot[0], game.half) < 1 && (
                    <Typography variant="caption" color="text.secondary">
                      {spot.length === 2 ? 'Swapping, half the game each' : 'Half game'}
                    </Typography>
                  )}
                </Stack>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  disabled={!canSave}
                  value={choice[spot[0]]}
                  onChange={(_e, value: Choice | null) => value && setChoice((c) => ({ ...c, ...Object.fromEntries(spot.map((id) => [id, value])) }))}
                  aria-label={`Team for ${names.join(' and ')}`}
                >
                  <ToggleButton
                    value="blue"
                    sx={{ px: 1.5, '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' } }}
                  >
                    Blue
                  </ToggleButton>
                  <ToggleButton value="none" aria-label="No team" sx={{ px: 1.25 }}>
                    –
                  </ToggleButton>
                  <ToggleButton
                    value="white"
                    sx={{
                      px: 1.5,
                      '&.Mui-selected, &.Mui-selected:hover': {
                        ...WHITE_TEAM_SX,
                        fontWeight: 800,
                        boxShadow: 'inset 0 0 0 2px var(--mui-palette-grey-700)',
                      },
                    }}
                  >
                    White
                  </ToggleButton>
                </ToggleButtonGroup>
              </Stack>
            );
          })}
        </Paper>
        {problems.length > 0 && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            {problems.map((p) => (
              <div key={p}>{p}</div>
            ))}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{canSave ? 'Cancel' : 'Close'}</Button>
        {canSave && (
          <Button variant="contained" onClick={save} disabled={saving || suggesting || problems.length > 0}>
            Save teams
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

interface RematchProps {
  rematch: Rematch | null;
  squadSize: number;
  used: boolean;
  cap: number;
  onCapChange: (cap: number) => Promise<void>;
  nameOf: (id: string) => string;
  onUse: () => void;
}

/** "Rematch? 9 of these 10 played on Sat, Nov 28. White won 5–3." with a button to reuse those teams. */
function RematchBanner({ rematch, squadSize, used, cap, onCapChange, nameOf, onUse }: RematchProps) {
  const capPicker = (
    <Typography variant="caption" color="text.secondary" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
      Rematch when up to
      <Select
        size="small"
        variant="standard"
        value={cap}
        onChange={(e) => void onCapChange(Number(e.target.value))}
        inputProps={{ 'aria-label': 'Players that can change for a rematch' }}
        sx={{ fontSize: 'inherit', fontWeight: 700 }}
      >
        {Array.from({ length: MAX_CAP + 1 }, (_, n) => (
          <MenuItem key={n} value={n}>
            {n}
          </MenuItem>
        ))}
      </Select>
      {cap === 1 ? 'player is' : 'players are'} different (for everyone)
    </Typography>
  );
  if (!rematch) {
    return (
      <Box sx={{ mb: 1 }}>
        <Typography variant="caption" color="text.secondary">
          No recent game with these players for a rematch.
        </Typography>
        {capPicker}
      </Box>
    );
  }
  const { game, newcomers, series } = rematch;
  const score = game.score!;
  const same = squadSize - newcomers.length;
  const who = same === squadSize ? `All ${squadSize}` : `${same} of these ${squadSize}`;
  const result =
    score.team1 === score.team2
      ? `It finished ${score.team1}–${score.team2}. Settle it?`
      : score.team1 > score.team2
        ? `Blue won ${score.team1}–${score.team2}.`
        : `White won ${score.team2}–${score.team1}.`;
  const played = series.blue + series.white + series.draws;
  const draws = series.draws > 0 ? ` (${series.draws} drawn)` : '';
  const seriesLine =
    played < 2
      ? null
      : series.blue === series.white
        ? `These teams are level, ${series.blue}–${series.white}${draws}.`
        : `${series.blue > series.white ? 'Blue' : 'White'} leads this matchup ${Math.max(series.blue, series.white)}–${Math.min(series.blue, series.white)}${draws}.`;
  const placed = newcomers.map(nameOf);
  return (
    <Paper
      variant="outlined"
      sx={{ p: 1.25, mb: 1.5, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1, alignItems: { xs: 'stretch', sm: 'center' }, bgcolor: 'rgba(var(--mui-palette-secondary-mainChannel) / 0.1)', borderColor: 'secondary.main' }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle2">{used ? 'Rematch teams set' : 'Rematch?'}</Typography>
        <Typography variant="body2" color="text.secondary">
          {used
            ? placed.length > 0
              ? `Same sides as ${formatDate(game.date)}. ${placed.join(' and ')} placed to keep it fair.`
              : `Same sides as ${formatDate(game.date)}.`
            : `${who} played on ${formatDate(game.date)}. ${result}`}
          {seriesLine && <> {seriesLine}</>}
        </Typography>
        {capPicker}
      </Box>
      {!used && (
        <Button size="small" variant="contained" color="secondary" startIcon={<ReplayIcon />} onClick={onUse} sx={{ flexShrink: 0 }}>
          Use those teams
        </Button>
      )}
    </Paper>
  );
}

interface SummaryProps {
  team: Team;
  ids: string[];
  half?: Half;
  userOf: (id: string) => PublicUser | undefined;
}

/** "Blue 5" plus how many players' main position is GK/DEF/MID/ATT. */
function TeamSummary({ team, ids, half, userOf }: SummaryProps) {
  const mix = new Map<Position, number>();
  ids.forEach((id) => {
    const main = userOf(id)?.positions[0];
    if (main) mix.set(main, (mix.get(main) ?? 0) + 1);
  });
  const blue = team === 'blue';
  return (
    <Box
      sx={{
        flex: 1,
        p: 1,
        borderRadius: 1,
        border: 1,
        borderColor: blue ? 'primary.main' : 'grey.400',
        ...(blue ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : WHITE_TEAM_SX),
      }}
    >
      <Typography variant="subtitle2">
        {blue ? 'Blue' : 'White'} · {spotCount(ids, half)}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexWrap: 'wrap', minHeight: 22 }}>
        {POSITION_ORDER.filter((p) => mix.has(p)).map((p) => (
          <Stack key={p} direction="row" spacing={0.4} sx={{ alignItems: 'center' }}>
            <PositionDot position={p} main={false} />
            <Typography variant="caption">{mix.get(p)}</Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
