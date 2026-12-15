import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SportsIcon from '@mui/icons-material/Sports';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import UndoIcon from '@mui/icons-material/Undo';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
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
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { api } from '../api/endpoints';
import type { Game, Goal } from '../api/types';
import { ScorersButton } from '../components/ScorersButton';
import { WHITE_TEAM_SX } from '../components/TeamChip';
import { useAuth } from '../context/AuthContext';
import { useLoad, useUsers } from '../hooks/useLoad';
import { errorMessage, formatDate, teamsComplete } from '../utils/format';
import { buzz, goalMinute, hasKickedOff } from '../utils/live';
import { isAdmin } from '../utils/roles';
import { gameShareText, shareToWhatsApp } from '../utils/share';

/** People following along get a fresh score every 10 minutes (or when they reopen the page). */
const REFRESH_MS = 10 * 60_000;
/** Latest goals shown under the buttons, for a quick undo; the full list is in Scorers. */
const RECENT_GOALS = 3;
type TeamKey = Goal['team'];
const TEAM_NAME: Record<TeamKey, string> = { team1: 'Blue', team2: 'White' };

/** Live match: big buttons to record goals and who scored, a running timeline, and Full time. */
export function LiveMatchPage() {
  const { gameId = '' } = useParams();
  const { user } = useAuth();
  const { nameOf } = useUsers();
  const load = useCallback(() => api.game(gameId), [gameId]);
  const { data: game, setData: setGame, error, loading } = useLoad(load);
  const [scoringFor, setScoringFor] = useState<TeamKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastGoal, setLastGoal] = useState<Goal | null>(null);
  const [confirmFullTime, setConfirmFullTime] = useState(false);
  const [, setTick] = useState(0);

  // Keep the score fresh for everyone watching, while the tab is visible and the game is still on
  useEffect(() => {
    if (!game || game.fullTime) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setTick((t) => t + 1);
      load().then(setGame, () => undefined);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [game, load, setGame]);

  if (loading && !game) return <CircularProgress size={24} />;
  if (error || !game) return <Alert severity="error">{error ?? 'Game not found'}</Alert>;

  const kickedOff = hasKickedOff(game);
  const teamsPicked = teamsComplete(game) && game.players.length > 0;
  const canScore = isAdmin(user) && kickedOff && teamsPicked;
  const score = game.score ?? { team1: 0, team2: 0 };

  const run = async (action: () => Promise<Game>) => {
    setBusy(true);
    setActionError(null);
    try {
      const updated = await action();
      setGame(updated);
      return updated;
    } catch (err) {
      setActionError(errorMessage(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const addGoal = async (team: TeamKey, scorerId: string | null) => {
    setScoringFor(null);
    const updated = await run(() => api.addGoal(game.id, team, scorerId));
    if (updated) {
      buzz(120);
      setLastGoal(updated.goals.at(-1) ?? null);
    }
  };
  const undoGoal = async (goalId: string) => {
    setLastGoal(null);
    if (await run(() => api.undoGoal(game.id, goalId))) buzz(40);
  };

  return (
    <Stack spacing={2}>
      <Button component={RouterLink} to={`/games/${game.id}`} startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
        Games
      </Button>

      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="h5" component="h1">
            Live match
          </Typography>
          <StatusChip game={game} kickedOff={kickedOff} />
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {formatDate(game.date)} · {game.timeFrom}–{game.timeTo} · {game.location}
        </Typography>
      </Box>

      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}

      <Card variant="outlined">
        <CardContent>
          <Stack direction="row" sx={{ alignItems: 'stretch' }}>
            <TeamScore team="team1" goals={score.team1} />
            <Typography variant="h3" sx={{ alignSelf: 'center', px: 1, color: 'text.secondary' }}>
              –
            </Typography>
            <TeamScore team="team2" goals={score.team2} />
          </Stack>
          <Box sx={{ textAlign: 'center', mt: 1 }}>
            <ScorersButton game={game} nameOf={nameOf} />
          </Box>
        </CardContent>
      </Card>

      {canScore && !game.fullTime && (
        <Stack direction="row" spacing={1.5}>
          {(['team1', 'team2'] as const).map((team) => (
            <Button
              key={team}
              variant="contained"
              disabled={busy}
              onClick={() => setScoringFor(team)}
              startIcon={<SportsSoccerIcon />}
              sx={{
                flex: 1,
                minHeight: 96,
                fontSize: '1.25rem',
                fontWeight: 700,
                ...(team === 'team2' && { ...WHITE_TEAM_SX, '&:hover': { bgcolor: 'grey.100' } }),
              }}
            >
              Goal {TEAM_NAME[team]}
            </Button>
          ))}
        </Stack>
      )}

      {isAdmin(user) && !teamsPicked && (
        <Alert severity="info">Pick the teams first (Games → Teams), then come back here to score.</Alert>
      )}
      {!kickedOff && (
        <Typography color="text.secondary">Goals can be added from kick-off at {game.timeFrom}.</Typography>
      )}
      {kickedOff && !isAdmin(user) && !game.fullTime && (
        <Typography variant="body2" color="text.secondary">
          Admins record the goals. The score here refreshes every 10 minutes, or when you reopen this page.
        </Typography>
      )}

      <Timeline game={game} nameOf={nameOf} onUndo={canScore && !game.fullTime ? undoGoal : undefined} busy={busy} />

      {canScore && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {game.fullTime ? (
            <Button variant="outlined" disabled={busy} onClick={() => run(() => api.fullTime(game.id, false))}>
              Reopen scoring
            </Button>
          ) : (
            <Button variant="outlined" color="secondary" startIcon={<SportsIcon />} disabled={busy} onClick={() => setConfirmFullTime(true)}>
              Full time
            </Button>
          )}
        </Stack>
      )}
      {game.fullTime && (
        <Button
          variant="contained"
          color="success"
          startIcon={<WhatsAppIcon />}
          onClick={() => shareToWhatsApp(gameShareText(game, nameOf))}
          sx={{ alignSelf: 'flex-start' }}
        >
          Share result
        </Button>
      )}

      <ScorerDialog
        game={game}
        team={scoringFor}
        nameOf={nameOf}
        onPick={(scorerId) => scoringFor && addGoal(scoringFor, scorerId)}
        onClose={() => setScoringFor(null)}
      />

      <Dialog open={confirmFullTime} onClose={() => setConfirmFullTime(false)}>
        <DialogTitle>Full time?</DialogTitle>
        <DialogContent>
          <Typography>
            Final score Blue {score.team1} – {score.team2} White. It goes into everyone's stats, and you can reopen it if
            needed.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmFullTime(false)}>Not yet</Button>
          <Button
            variant="contained"
            onClick={async () => {
              setConfirmFullTime(false);
              if (await run(() => api.fullTime(game.id, true))) buzz(200);
            }}
          >
            Full time
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!lastGoal}
        autoHideDuration={6000}
        onClose={(_e, reason) => reason !== 'clickaway' && setLastGoal(null)}
        message={lastGoal ? `Goal ${TEAM_NAME[lastGoal.team]}${lastGoal.scorerId ? ` · ${nameOf(lastGoal.scorerId)}` : ''}` : ''}
        action={
          lastGoal && (
            <Button color="secondary" size="small" onClick={() => undoGoal(lastGoal.id)}>
              Undo
            </Button>
          )
        }
        sx={{ bottom: { xs: 96, sm: 104 } }}
      />
    </Stack>
  );
}

function StatusChip({ game, kickedOff }: { game: Game; kickedOff: boolean }) {
  if (game.fullTime) return <Chip size="small" label="Full time" />;
  if (!kickedOff) return <Chip size="small" variant="outlined" label={`Kicks off ${game.timeFrom}`} />;
  return (
    <Chip
      size="small"
      color="error"
      label="LIVE"
      sx={{
        fontWeight: 700,
        '@keyframes rrfcPulse': { '50%': { opacity: 0.55 } },
        '@media (prefers-reduced-motion: no-preference)': { animation: 'rrfcPulse 1.6s ease-in-out infinite' },
      }}
    />
  );
}

function TeamScore({ team, goals }: { team: TeamKey; goals: number }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
      <Typography
        variant="subtitle2"
        sx={{
          display: 'inline-block',
          px: 1.5,
          borderRadius: 99,
          ...(team === 'team1' ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : WHITE_TEAM_SX),
        }}
      >
        {TEAM_NAME[team]}
      </Typography>
      <Typography sx={{ fontSize: '4rem', fontWeight: 800, lineHeight: 1.1 }} aria-label={`${TEAM_NAME[team]} ${goals}`}>
        {goals}
      </Typography>
    </Box>
  );
}

function Timeline({
  game,
  nameOf,
  onUndo,
  busy,
}: {
  game: Game;
  nameOf: (id: string) => string;
  onUndo?: (goalId: string) => void;
  busy: boolean;
}) {
  if (game.goals.length === 0) return null;
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">
        Latest goals
      </Typography>
      <Stack spacing={0.5}>
        {game.goals.slice(-RECENT_GOALS).reverse().map((goal) => (
          <Stack key={goal.id} direction="row" spacing={1} sx={{ alignItems: 'center', minHeight: 40 }}>
            <Typography variant="body2" color="text.secondary" sx={{ width: 36, flexShrink: 0 }}>
              {goalMinute(game, goal)}
            </Typography>
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                flexShrink: 0,
                ...(goal.team === 'team1' ? { bgcolor: 'primary.main' } : { bgcolor: '#fff', border: 1, borderColor: 'grey.500' }),
              }}
            />
            <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'break-word' }}>
              {goal.scorerId ? nameOf(goal.scorerId) : 'Unknown scorer'}{' '}
              <Typography component="span" variant="body2" color="text.secondary">
                ({TEAM_NAME[goal.team]})
              </Typography>
            </Typography>
            {onUndo && (
              <IconButton size="small" aria-label="Remove this goal" disabled={busy} onClick={() => onUndo(goal.id)}>
                <UndoIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

/** Big tap targets: who scored for this team, or "Not sure". */
function ScorerDialog({
  game,
  team,
  nameOf,
  onPick,
  onClose,
}: {
  game: Game;
  team: TeamKey | null;
  nameOf: (id: string) => string;
  onPick: (scorerId: string | null) => void;
  onClose: () => void;
}) {
  const ids = team ? game[team] : [];
  return (
    <Dialog open={!!team} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Who scored for {team ? TEAM_NAME[team] : ''}?</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, pt: 0.5 }}>
          {ids.map((id) => (
            <Button key={id} variant="outlined" onClick={() => onPick(id)} sx={{ minHeight: 52, overflowWrap: 'anywhere' }}>
              {nameOf(id)}
            </Button>
          ))}
          <Button variant="text" onClick={() => onPick(null)} sx={{ minHeight: 52, gridColumn: '1 / -1' }}>
            Not sure / own goal
          </Button>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}
