import { Box, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import type { Game, PublicUser } from '../api/types';
import { MIN_GAMES, type PairRecord, type Span, teammatesAndRivals } from '../utils/teammates';

const SHOWN = 5;

/** Who a player wins most with, and who they struggle against. Anyone can be looked up, like the rest of Stats. */
export function TeammatesRivals({ users, games, defaultId }: { users: PublicUser[]; games: Game[]; defaultId?: string }) {
  const players = useMemo(() => users.filter((u) => u.status === 'active').sort((a, b) => a.name.localeCompare(b.name)), [users]);
  const [playerId, setPlayerId] = useState(defaultId && players.some((p) => p.id === defaultId) ? defaultId : (players[0]?.id ?? ''));
  const [span, setSpan] = useState<Span>('last10');
  const nameOf = useMemo(() => {
    const byId = new Map(users.map((u) => [u.id, u.name]));
    return (id: string) => byId.get(id) ?? 'Former player';
  }, [users]);
  const result = useMemo(() => teammatesAndRivals(games, playerId, span), [games, playerId, span]);

  if (players.length === 0) return null;
  return (
    <Paper variant="outlined" sx={{ p: 2, mt: 3 }}>
      <Typography variant="h6">Teammates & rivals</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5, alignItems: { sm: 'center' } }}>
        <TextField select size="small" label="Player" value={playerId} onChange={(e) => setPlayerId(e.target.value)} sx={{ minWidth: 200 }}>
          {players.map((p) => (
            <MenuItem key={p.id} value={p.id}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>
        <Stack direction="row" spacing={1}>
          {(
            [
              ['last10', 'Last 10 games'],
              ['all', 'All time'],
            ] as const
          ).map(([key, label]) => (
            <Chip
              key={key}
              label={label}
              color={span === key ? 'primary' : 'default'}
              variant={span === key ? 'filled' : 'outlined'}
              onClick={() => setSpan(key)}
            />
          ))}
        </Stack>
      </Stack>

      {result.games === 0 ? (
        <Typography color="text.secondary" sx={{ mt: 2 }}>
          No games with a score yet.
        </Typography>
      ) : (
        <>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            From {result.games} {result.games === 1 ? 'game' : 'games'}. Only pairs with {MIN_GAMES[span]}+ games are
            ranked; draws count half.
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mt: 1.5 }}>
            <PairList title="Best teammates" hint="Same team: wins together" rows={result.teammates} nameOf={nameOf} together />
            <PairList title="Toughest rivals" hint="Other team: your record against them" rows={result.rivals} nameOf={nameOf} />
          </Box>
        </>
      )}
    </Paper>
  );
}

function PairList({
  title,
  hint,
  rows,
  nameOf,
  together = false,
}: {
  title: string;
  hint: string;
  rows: PairRecord[];
  nameOf: (id: string) => string;
  together?: boolean;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <Box>
      <Typography variant="subtitle2">{title}</Typography>
      <Typography variant="caption" color="text.secondary">
        {hint}
      </Typography>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Nobody yet.
        </Typography>
      ) : (
        <Stack sx={{ mt: 1 }} divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
          {shown.map((r) => {
            const pct = Math.round(r.winRate * 100);
            return (
              <Stack key={r.playerId} direction="row" spacing={1} sx={{ py: 0.75, alignItems: 'center' }}>
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
                  {nameOf(r.playerId)}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }} title="Won · drawn · lost">
                  {r.games} {together ? 'together' : 'against'} · {r.wins}-{r.draws}-{r.losses}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    fontWeight: 700,
                    minWidth: 44,
                    textAlign: 'right',
                    color: pct > 50 ? 'success.main' : pct < 50 ? 'error.main' : 'text.secondary',
                  }}
                >
                  {pct}%
                </Typography>
              </Stack>
            );
          })}
        </Stack>
      )}
      {rows.length > SHOWN && (
        <Button size="small" onClick={() => setAll((a) => !a)} sx={{ mt: 0.5 }}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </Button>
      )}
    </Box>
  );
}
