import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import GroupsIcon from '@mui/icons-material/Groups';
import { Alert, Box, Button, Card, CircularProgress, List, Snackbar, Stack, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api/endpoints';
import type { Game } from '../api/types';
import { GameDialog } from '../components/GameDialog';
import { GameFormDialog } from '../components/GameFormDialog';
import { GameRow } from '../components/GameRow';
import { NextGameCard } from '../components/NextGameCard';
import { PAGE, ShowMore } from '../components/ShowMore';
import { TeamPickerDialog } from '../components/TeamPickerDialog';
import { recentForm } from '../utils/form';
import { useAuth } from '../context/AuthContext';
import { useLoad, useUsers } from '../hooks/useLoad';
import { teamsComplete } from '../utils/format';
import { can, isAdmin } from '../utils/roles';

/** Router state on links from these lists, so closing a game goes Back to the list */
const FROM_LIST = 'games-list';

const loadUpcoming = () => api.games('upcoming');
const loadPast = () => api.games('past');
const loadSettings = () => api.settings();

export function GamesPage() {
  const { gameId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { users, nameOf, userOf } = useUsers();
  const upcoming = useLoad(loadUpcoming);
  const past = useLoad(loadPast);
  const settings = useLoad(loadSettings);
  const directory = useLoad(api.directory);
  const form = useMemo(() => recentForm(past.data ?? []), [past.data]);
  const turfs = directory.data?.turfs ?? [];
  const turfOf = (id?: string | null) => (id ? turfs.find((t) => t.id === id) : undefined);
  // null = closed, undefined game = creating
  const [editing, setEditing] = useState<{ game?: Game } | null>(null);
  const [pickingTeams, setPickingTeams] = useState<Game | null>(null);
  const [pastShown, setPastShown] = useState(PAGE);
  const [note, setNote] = useState<{ text: string; open: boolean }>({ text: '', open: false });
  const canManage = isAdmin(user);

  const onSaved = (text: string) => {
    setNote({ text, open: true });
    setEditing(null);
    setPickingTeams(null);
    void upcoming.reload();
    void past.reload();
    void directory.reload(); // play counts change
  };

  const opened = [...(upcoming.data ?? []), ...(past.data ?? [])].find((g) => g.id === gameId);
  const missing = gameId !== undefined && upcoming.data && past.data && !opened;
  // Back to the list where it was; a game opened from elsewhere has no list to go back to
  const closeGame = () => (location.state === FROM_LIST ? void navigate(-1) : void navigate('/games', { replace: true }));

  if (!user) return null;
  const [next, ...later] = upcoming.data ?? [];
  const pastGames = past.data ?? [];
  const canSuggest = !canManage && can(user, 'suggestTeams');

  const rows = (games: Game[]) => (
    <Card>
      <List disablePadding sx={{ px: 1 }}>
        {games.map((g, i) => (
          <GameRow key={g.id} game={g} userId={user.id} nameOf={nameOf} divider={i < games.length - 1} linkState={FROM_LIST} />
        ))}
      </List>
    </Card>
  );

  // The one thing left to do for a game without teams; otherwise the card's own "See teams"
  const teamsButton = (game: Game) => {
    if (teamsComplete(game) || !(canManage || canSuggest)) return undefined;
    return (
      <Button
        variant="contained"
        startIcon={canManage ? <GroupsIcon /> : <AutoAwesomeIcon />}
        onClick={() => setPickingTeams(game)}
      >
        {canManage ? 'Pick teams' : 'Suggest teams'}
      </Button>
    );
  };

  return (
    <Stack spacing={4}>
      <Box>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h5">Next game</Typography>
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})}>
              New game
            </Button>
          )}
        </Stack>
        {missing && (
          <Alert severity="info" sx={{ mb: 2 }}>
            That game isn't here any more.
          </Alert>
        )}
        {upcoming.loading && <CircularProgress size={24} />}
        {upcoming.error && <Alert severity="error">{upcoming.error}</Alert>}
        {upcoming.data && !next && <Typography color="text.secondary">No upcoming games.</Typography>}
        {next && (
          <NextGameCard
            game={next}
            userId={user.id}
            nameOf={nameOf}
            turf={turfOf(next.turfId)}
            linkState={FROM_LIST}
            action={teamsButton(next)}
          />
        )}
      </Box>

      {later.length > 0 && (
        <Box>
          <Typography variant="h5" sx={{ mb: 2 }}>
            Also coming up
          </Typography>
          {rows(later)}
        </Box>
      )}

      <Box>
        <Typography variant="h5" sx={{ mb: 2 }}>
          Past games
        </Typography>
        {past.loading && <CircularProgress size={24} />}
        {past.error && <Alert severity="error">{past.error}</Alert>}
        {past.data && pastGames.length === 0 && <Typography color="text.secondary">No past games yet.</Typography>}
        {pastGames.length > 0 && (
          <Stack spacing={1}>
            {rows(pastGames.slice(0, pastShown))}
            <ShowMore total={pastGames.length} shown={pastShown} onMore={() => setPastShown(pastShown + PAGE)} />
          </Stack>
        )}
      </Box>

      {opened && (
        <GameDialog
          game={opened}
          nameOf={nameOf}
          userOf={userOf}
          turf={turfOf(opened.turfId)}
          onClose={closeGame}
          onEdit={canManage ? () => setEditing({ game: opened }) : undefined}
          onPickTeams={canManage ? () => setPickingTeams(opened) : undefined}
          onSuggestTeams={canSuggest && !opened.score ? () => setPickingTeams(opened) : undefined}
          canSeeLineup={can(user, 'lineup')}
        />
      )}
      {editing && (
        <GameFormDialog
          game={editing.game}
          users={users}
          turfs={turfs}
          onTurfAdded={() => void directory.reload()}
          onClose={() => setEditing(null)}
          onSaved={() => onSaved(editing.game ? 'Game saved' : 'Game added')}
          onDeleted={() => {
            closeGame();
            onSaved('Game deleted');
          }}
        />
      )}
      {pickingTeams && (
        <TeamPickerDialog game={pickingTeams} userOf={userOf} form={form} past={past.data ?? []} rematchCap={settings.data?.rematchCap} onSettingsChanged={() => void settings.reload()} onClose={() => setPickingTeams(null)} onSaved={() => onSaved('Teams saved')} />
      )}
      {/* Above the floating nav bar */}
      <Snackbar
        open={note.open}
        autoHideDuration={2500}
        onClose={() => setNote((n) => ({ ...n, open: false }))}
        message={note.text}
        sx={{ bottom: { xs: 'calc(92px + env(safe-area-inset-bottom))' } }}
      />
    </Stack>
  );
}
