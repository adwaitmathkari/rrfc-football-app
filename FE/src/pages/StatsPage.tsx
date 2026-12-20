import TuneIcon from '@mui/icons-material/Tune';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Drawer,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { api } from '../api/endpoints';
import type { Feature, PublicUser, StatsColumn } from '../api/types';
import { FormGuide } from '../components/FormGuide';
import { PositionBadges } from '../components/PositionBadges';
import { TeammatesRivals } from '../components/TeammatesRivals';
import { useAuth } from '../context/AuthContext';
import { useLoad, usePastGameStats, useUsers } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';
import { can, isAdmin } from '../utils/roles';

/** In the order they appear in the table. */
const OPTIONS: { key: StatsColumn; label: string; hint: string; needs?: Feature }[] = [
  { key: 'positions', label: 'Positions', hint: 'Preferred positions' },
  { key: 'rating', label: 'Rating', hint: 'Base from the admins plus form', needs: 'othersRating' },
  { key: 'form', label: 'Form', hint: 'How results moved the rating lately', needs: 'othersRating' },
  { key: 'stamina', label: 'Stamina', hint: '1 to 10', needs: 'othersStamina' },
  { key: 'last5', label: 'Last 5 games', hint: 'Wins, draws and losses, newest on the right' },
  { key: 'record', label: 'Wins, losses, draws', hint: 'With games played' },
  { key: 'motm', label: 'Man of the Match', hint: 'Awards won', needs: 'motmResults' },
];

const DEFAULTS: Record<'player' | 'admin', StatsColumn[]> = {
  player: ['form', 'last5', 'record'],
  admin: ['rating', 'form', 'last5', 'record', 'motm'],
};

type SortKey = 'rating' | 'form' | 'stamina' | 'played' | 'wins' | 'losses' | 'draws' | 'motm';
/** The column that has to be on for each sort */
const SORT_COLUMN: Record<SortKey, StatsColumn> = {
  rating: 'rating',
  form: 'form',
  stamina: 'stamina',
  played: 'record',
  wins: 'record',
  losses: 'record',
  draws: 'record',
  motm: 'motm',
};

/** Keeps names in view while the table scrolls sideways. Solid, so the numbers don't show through. */
const PINNED = { position: 'sticky', left: 0, zIndex: 1, bgcolor: 'rgb(var(--rrfc-glass))' } as const;

const signed = (n: number) => (n > 0 ? `+${n.toFixed(2)}` : n < 0 ? `−${Math.abs(n).toFixed(2)}` : '± 0');

export function StatsPage() {
  const { user, setUser } = useAuth();
  const { users, error, loading } = useUsers();
  const { games, form, motm } = usePastGameStats();
  const ratings = useLoad(api.ratings);
  const [sortKey, setSortKey] = useState<SortKey>('wins');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [picking, setPicking] = useState(false);

  // Only columns this user may see
  const options = OPTIONS.filter((o) => !o.needs || can(user, o.needs));
  const allowed = (columns: StatsColumn[]) => columns.filter((c) => options.some((o) => o.key === c));
  const defaults = allowed(DEFAULTS[isAdmin(user) ? 'admin' : 'player']);
  const shown = new Set(allowed(user?.statsColumns ?? defaults));
  const on = (c: StatsColumn) => shown.has(c);
  // If the sorted column was switched off, sort by the first one that's left
  const firstSort = (['wins', 'rating', 'form', 'stamina', 'motm'] as SortKey[]).find((k) => on(SORT_COLUMN[k]));
  const activeSort: SortKey | undefined = on(SORT_COLUMN[sortKey]) ? sortKey : firstSort;

  const value = (u: PublicUser, key: SortKey): number => {
    const r = ratings.data?.[u.id];
    switch (key) {
      case 'rating':
        return r?.rating ?? 0;
      case 'form':
        return r?.form ?? 0;
      case 'stamina':
        return u.stamina ?? 0;
      case 'played':
        return u.wins + u.losses + u.draws;
      case 'motm':
        return motm.get(u.id) ?? 0;
      default:
        return u[key];
    }
  };

  const sign = direction === 'asc' ? 1 : -1;
  const rows = users
    .filter((u) => u.status === 'active')
    .sort((a, b) => (activeSort ? sign * (value(a, activeSort) - value(b, activeSort)) : 0) || a.name.localeCompare(b.name));

  const sortBy = (key: SortKey) => {
    if (key === activeSort) {
      setDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setDirection('desc');
    }
  };

  const head = (key: SortKey, label: string, title?: string) => (
    <TableCell align="right" title={title} sortDirection={activeSort === key ? direction : false}>
      <TableSortLabel active={activeSort === key} direction={activeSort === key ? direction : 'desc'} onClick={() => sortBy(key)}>
        {label}
      </TableSortLabel>
    </TableCell>
  );

  if (loading) return <CircularProgress size={24} />;
  if (error) return <Alert severity="error">{error}</Alert>;

  return (
    <>
      <Stack direction="row" sx={{ mb: 2, alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h5">Player stats</Typography>
        <Button size="small" variant="outlined" startIcon={<TuneIcon />} onClick={() => setPicking(true)}>
          Columns
        </Button>
      </Stack>
      {ratings.error && (on('rating') || on('form')) && <Alert severity="warning" sx={{ mb: 2 }}>{ratings.error}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>#</TableCell>
              <TableCell sx={PINNED}>Player</TableCell>
              {on('positions') && <TableCell>Pos</TableCell>}
              {on('rating') && head('rating', 'Rating', 'Base from the admins plus form')}
              {on('form') && head('form', 'Form', 'How results moved the rating lately')}
              {on('stamina') && head('stamina', 'Stamina', '1 to 10')}
              {on('last5') && (
                <TableCell align="center" title="Last 5 games, newest on the right">
                  Last 5
                </TableCell>
              )}
              {on('record') && (
                <>
                  {head('played', 'Played')}
                  {head('wins', 'W', 'Wins')}
                  {head('losses', 'L', 'Losses')}
                  {head('draws', 'D', 'Draws')}
                </>
              )}
              {on('motm') && head('motm', 'MOTM', 'Man of the Match awards')}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((u, i) => {
              const r = ratings.data?.[u.id];
              return (
                <TableRow key={u.id} selected={u.id === user?.id}>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell
                    sx={{
                      ...PINNED,
                      whiteSpace: 'nowrap',
                      maxWidth: { xs: '45vw', sm: 'none' },
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      // Your own row: the same tint as the rest of it, over the solid backing
                      ...(u.id === user?.id && {
                        backgroundImage: 'linear-gradient(rgba(var(--mui-palette-primary-mainChannel) / var(--mui-palette-action-selectedOpacity)) 0 0)',
                      }),
                    }}
                  >
                    {u.name}
                    {u.guest && <Chip size="small" variant="outlined" label="Guest" sx={{ ml: 1 }} />}
                  </TableCell>
                  {on('positions') && (
                    <TableCell>
                      <PositionBadges positions={u.positions} />
                    </TableCell>
                  )}
                  {on('rating') && (
                    <TableCell align="right" sx={{ fontWeight: 700 }} title={r?.base === null ? 'Not rated yet (counts as 6)' : undefined}>
                      {r ? r.rating.toFixed(1) : '–'}
                      {r?.base === null && (
                        <Typography component="span" variant="caption" color="text.secondary">
                          *
                        </Typography>
                      )}
                    </TableCell>
                  )}
                  {on('form') && (
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        color: !r || r.form === 0 ? 'text.secondary' : r.form > 0 ? 'success.main' : 'error.main',
                      }}
                    >
                      {r ? signed(r.form) : '–'}
                    </TableCell>
                  )}
                  {on('stamina') && <TableCell align="right">{u.stamina ?? '–'}</TableCell>}
                  {on('last5') && (
                    <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                      <FormGuide outcomes={form.get(u.id)} />
                    </TableCell>
                  )}
                  {on('record') && (
                    <>
                      <TableCell align="right">{u.wins + u.losses + u.draws}</TableCell>
                      <TableCell align="right">{u.wins}</TableCell>
                      <TableCell align="right">{u.losses}</TableCell>
                      <TableCell align="right">{u.draws}</TableCell>
                    </>
                  )}
                  {on('motm') && <TableCell align="right">{motm.get(u.id) ?? 0}</TableCell>}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {on('rating') && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          * Not rated yet, counts as 6.
        </Typography>
      )}

      {can(user, 'teammates') && <TeammatesRivals users={users} games={games} defaultId={user?.id} />}

      {picking && user && (
        <ColumnsSheet
          options={options}
          initial={[...shown]}
          defaults={defaults}
          onClose={() => setPicking(false)}
          onSave={async (columns) => setUser(await api.updateMe({ statsColumns: columns }))}
        />
      )}
    </>
  );
}

/** Bottom sheet with a switch per column. Saved to the account, so it's the same on every device. */
function ColumnsSheet({
  options,
  initial,
  defaults,
  onClose,
  onSave,
}: {
  options: typeof OPTIONS;
  initial: StatsColumn[];
  defaults: StatsColumn[];
  onClose: () => void;
  onSave: (columns: StatsColumn[]) => Promise<void>;
}) {
  const [picked, setPicked] = useState(new Set(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (c: StatsColumn) => {
    const next = new Set(picked);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    setPicked(next);
  };

  const done = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(options.map((o) => o.key).filter((k) => picked.has(k)));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Drawer
      anchor="bottom"
      open
      onClose={onClose}
      slotProps={{ paper: { sx: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxWidth: 560, mx: 'auto' } } }}
    >
      <Box sx={{ p: 2, pb: 3 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: 'divider', mx: 'auto', mb: 1.5 }} />
        <Typography variant="h6">Columns</Typography>
        <Typography variant="body2" color="text.secondary">
          Pick what the table shows. Saved to your account.
        </Typography>
        <List dense>
          <ListItem disableGutters>
            <ListItemText primary="Name" secondary="Always shown" />
            <Switch checked disabled />
          </ListItem>
          {options.map((o) => (
            <ListItem key={o.key} disableGutters>
              <ListItemText primary={o.label} secondary={o.hint} />
              <Switch checked={picked.has(o.key)} onChange={() => toggle(o.key)} slotProps={{ input: { 'aria-label': o.label } }} />
            </ListItem>
          ))}
        </List>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
          <Button fullWidth onClick={() => setPicked(new Set(defaults))} disabled={saving}>
            Reset
          </Button>
          <Button fullWidth variant="contained" onClick={done} disabled={saving}>
            Done
          </Button>
        </Stack>
      </Box>
    </Drawer>
  );
}

