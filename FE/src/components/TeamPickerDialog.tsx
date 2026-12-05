import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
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
import { errorMessage, type Team, teamsComplete } from '../utils/format';
import { POSITION_ORDER, PositionBadges, PositionDot } from './PositionBadges';

interface Props {
  game: Game;
  userOf: (id: string) => PublicUser | undefined;
  onClose: () => void;
  onSaved: (game: Game) => void;
}

type Choice = Team | 'none';

/** Sort key: main position (GK first), players with none last, then name. */
const rank = (u: PublicUser | undefined) => {
  const main = u?.positions[0];
  return main ? POSITION_ORDER.indexOf(main) : POSITION_ORDER.length;
};

/** Per-player Blue / – / White switches, with a live count and position mix per team. */
export function TeamPickerDialog({ game, userOf, onClose, onSaved }: Props) {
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

  const problems: string[] = [];
  if (game.score && !complete) problems.push('This game has a score, so every player must be on a team.');
  if (team1.length > 20 || team2.length > 20) problems.push('A team can have at most 20 players.');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { date, timeFrom, timeTo, location, turfId, players, score } = game;
      onSaved(await api.updateGame(game.id, { date, timeFrom, timeTo, location, turfId, players, team1, team2, score }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle sx={{ pb: 1 }}>Pick teams</DialogTitle>
      <Box sx={{ px: 3, pb: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Stack direction="row" spacing={1}>
          <TeamSummary team="blue" ids={team1} userOf={userOf} />
          <TeamSummary team="white" ids={team2} userOf={userOf} />
        </Stack>
        <Typography variant="caption" color={unassigned > 0 ? 'warning.main' : 'success.main'} sx={{ display: 'block', mt: 0.75 }}>
          {unassigned > 0 ? `${unassigned} not on a team yet` : 'Everyone is on a team ✓'}
        </Typography>
      </Box>
      <DialogContent sx={{ pt: 1.5 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        <Paper variant="outlined">
          {squad.map((id, i) => {
            const user = userOf(id);
            return (
              <Stack
                key={id}
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', px: 1.5, py: 0.75, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap>{user?.name ?? 'Unknown player'}</Typography>
                  <PositionBadges positions={user?.positions ?? []} />
                </Box>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={choice[id]}
                  onChange={(_e, value: Choice | null) => value && setChoice((c) => ({ ...c, [id]: value }))}
                  aria-label={`Team for ${user?.name ?? 'player'}`}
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
                        bgcolor: 'background.paper',
                        color: 'text.primary',
                        fontWeight: 800,
                        boxShadow: (t) => `inset 0 0 0 2px ${t.palette.grey[700]}`,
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
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || problems.length > 0}>
          Save teams
        </Button>
      </DialogActions>
    </Dialog>
  );
}

interface SummaryProps {
  team: Team;
  ids: string[];
  userOf: (id: string) => PublicUser | undefined;
}

/** "Blue 5" plus how many players' main position is GK/DEF/MID/ATT. */
function TeamSummary({ team, ids, userOf }: SummaryProps) {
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
        bgcolor: blue ? 'primary.main' : 'background.paper',
        color: blue ? 'primary.contrastText' : 'text.primary',
      }}
    >
      <Typography variant="subtitle2">
        {blue ? 'Blue' : 'White'} · {ids.length}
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
