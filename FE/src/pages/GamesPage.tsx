import AddIcon from '@mui/icons-material/Add';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../api/endpoints';
import type { Game } from '../api/types';
import { GameCard } from '../components/GameCard';
import { GameFormDialog } from '../components/GameFormDialog';
import { TeamPickerDialog } from '../components/TeamPickerDialog';
import { recentForm } from '../utils/form';
import { useAuth } from '../context/AuthContext';
import { useLoad, useUsers } from '../hooks/useLoad';
import { isAdmin } from '../utils/roles';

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
  const canManage = isAdmin(user);

  const onSaved = () => {
    setEditing(null);
    setPickingTeams(null);
    void upcoming.reload();
    void past.reload();
    void directory.reload(); // play counts change
  };

  const renderList = (list: ReturnType<typeof useLoad<Game[]>>, empty: string) => {
    if (list.loading) return <CircularProgress size={24} />;
    if (list.error) return <Alert severity="error">{list.error}</Alert>;
    if (!list.data || list.data.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
    return (
      <Stack spacing={2}>
        {list.data.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            nameOf={nameOf}
            userOf={userOf}
            turf={turfOf(game.turfId)}
            highlighted={game.id === gameId}
            onEdit={canManage ? () => setEditing({ game }) : undefined}
            onPickTeams={canManage ? () => setPickingTeams(game) : undefined}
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
        {renderList(past, 'No past games yet.')}
      </Box>

      {editing && (
        <GameFormDialog
          game={editing.game}
          users={users}
          turfs={turfs}
          onTurfAdded={() => void directory.reload()}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          onDeleted={onSaved}
        />
      )}
      {pickingTeams && (
        <TeamPickerDialog game={pickingTeams} userOf={userOf} form={form} past={past.data ?? []} rematchCap={settings.data?.rematchCap} onSettingsChanged={() => void settings.reload()} onClose={() => setPickingTeams(null)} onSaved={onSaved} />
      )}
    </Stack>
  );
}
