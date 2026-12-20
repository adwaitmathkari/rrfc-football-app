import AddIcon from '@mui/icons-material/Add';
import { Alert, Box, Button, CircularProgress, Snackbar, Stack, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../api/endpoints';
import type { Game } from '../api/types';
import { GameCard } from '../components/GameCard';
import { GameFormDialog } from '../components/GameFormDialog';
import { PAGE, ShowMore } from '../components/ShowMore';
import { TeamPickerDialog } from '../components/TeamPickerDialog';
import { recentForm } from '../utils/form';
import { useAuth } from '../context/AuthContext';
import { useLoad, useUsers } from '../hooks/useLoad';
import { can, isAdmin } from '../utils/roles';

const loadUpcoming = () => api.games('upcoming');
const loadPast = () => api.games('past');
const loadSettings = () => api.settings();

export function GamesPage() {
  const { gameId } = useParams();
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
  // A link to an older game shows the list down to that game
  const pastCount = Math.max(pastShown, (past.data ?? []).findIndex((g) => g.id === gameId) + 1);

  const onSaved = (text: string) => {
    setNote({ text, open: true });
    setEditing(null);
    setPickingTeams(null);
    void upcoming.reload();
    void past.reload();
    void directory.reload(); // play counts change
  };

  const renderList = (list: ReturnType<typeof useLoad<Game[]>>, empty: string, shown = Infinity) => {
    if (list.loading) return <CircularProgress size={24} />;
    if (list.error) return <Alert severity="error">{list.error}</Alert>;
    if (!list.data || list.data.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
    return (
      <Stack spacing={2}>
        {list.data.slice(0, shown).map((game) => (
          <GameCard
            key={game.id}
            game={game}
            nameOf={nameOf}
            userOf={userOf}
            turf={turfOf(game.turfId)}
            highlighted={game.id === gameId}
            onEdit={canManage ? () => setEditing({ game }) : undefined}
            onPickTeams={canManage ? () => setPickingTeams(game) : undefined}
            onSuggestTeams={!canManage && !game.score && can(user, 'suggestTeams') ? () => setPickingTeams(game) : undefined}
            canSeeLineup={can(user, 'lineup')}
          />
        ))}
      </Stack>
    );
  };

  return (
    <Stack spacing={4}>
      <Box>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h5">Upcoming games</Typography>
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})}>
              New game
            </Button>
          )}
        </Stack>
        {renderList(upcoming, 'No upcoming games.')}
      </Box>

      <Box>
        <Typography variant="h5" sx={{ mb: 2 }}>
          Past games
        </Typography>
        <Stack spacing={2}>
          {renderList(past, 'No past games yet.', pastCount)}
          {!past.loading && <ShowMore total={past.data?.length ?? 0} shown={pastCount} onMore={() => setPastShown(pastCount + PAGE)} />}
        </Stack>
      </Box>

      {editing && (
        <GameFormDialog
          game={editing.game}
          users={users}
          turfs={turfs}
          onTurfAdded={() => void directory.reload()}
          onClose={() => setEditing(null)}
          onSaved={() => onSaved(editing.game ? 'Game saved' : 'Game added')}
          onDeleted={() => onSaved('Game deleted')}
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
