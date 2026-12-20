import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import type { DirectoryEntry } from '../api/types';
import { DirectoryEntryDialog } from '../components/DirectoryEntryDialog';
import { GroupSettingsCard } from '../components/GroupSettingsCard';
import { ShowMore } from '../components/ShowMore';
import { PlayerTaskCard, RatingPanelIntro, TasksEmpty, TurfTaskCard } from '../components/TaskCards';
import { WaitingTasksCard } from '../components/WaitingTasksCard';
import { useAdminTasks } from '../context/AdminTasksContext';
import { useLoad } from '../hooks/useLoad';
import { AdminUsersCard } from './AdminUsersCard';

const INTRO_KEY = 'rrfc.ratingIntroSeen';
/** Task cards are tall: a few at a time keeps the settings below within reach */
const TASKS_SHOWN = 3;

/** Admins only: to-dos first, then group settings and users. */
export function AdminPage() {
  const { tasks, error, loading, count, reload } = useAdminTasks();
  const directory = useLoad(api.directory);
  const [shown, setShown] = useState(TASKS_SHOWN);
  const [introSeen, setIntroSeen] = useState(() => localStorage.getItem(INTRO_KEY) !== null);
  const [fillingTurf, setFillingTurf] = useState<DirectoryEntry | null>(null);

  // The tab bar loaded these when the app opened; other admins may have rated since
  useEffect(() => {
    void reload();
  }, [reload]);

  const toRate = tasks?.players.filter((t) => t.type === 'rate').length ?? 0;
  const reloadTasks = () => void reload();
  const cards = [
    ...(tasks?.players ?? []).map((t) => <PlayerTaskCard key={t.id} task={t} onDone={reloadTasks} />),
    ...(tasks?.turfs ?? []).map((t) => (
      <TurfTaskCard
        key={t.id}
        task={t}
        onFill={() => setFillingTurf(directory.data?.turfs.find((x) => x.id === t.turfId) ?? null)}
        onSkip={() => void api.skipTask(t.id).then(reloadTasks, reloadTasks)}
      />
    )),
  ];

  return (
    <Stack spacing={3}>
      <Box>
        {/* With nothing to do, the tile has the heading */}
        {!(tasks && count === 0) && (
          <Typography variant="h5" sx={{ mb: 2 }}>
            Tasks{count > 0 && ` (${count})`}
          </Typography>
        )}
        <Stack spacing={1}>
          {error && <Alert severity="error">{error}</Alert>}
          {loading && !tasks && <CircularProgress size={24} />}
          {tasks && count === 0 && <TasksEmpty />}
          {cards.slice(0, shown)}
          <ShowMore total={cards.length} shown={shown} onMore={() => setShown(shown + 10)} />
          {tasks && tasks.waiting.length > 0 && <WaitingTasksCard tasks={tasks.waiting} onDone={reloadTasks} />}
        </Stack>
      </Box>

      <GroupSettingsCard />
      <AdminUsersCard />

      {!introSeen && toRate > 0 && (
        <RatingPanelIntro
          count={toRate}
          onClose={() => {
            localStorage.setItem(INTRO_KEY, '1');
            setIntroSeen(true);
          }}
        />
      )}
      {fillingTurf && (
        <DirectoryEntryDialog
          kind="turf"
          entry={fillingTurf}
          onClose={() => setFillingTurf(null)}
          onSaved={() => {
            setFillingTurf(null);
            void directory.reload();
            reloadTasks();
          }}
        />
      )}
    </Stack>
  );
}
