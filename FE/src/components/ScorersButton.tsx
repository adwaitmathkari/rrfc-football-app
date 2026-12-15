import CloseIcon from '@mui/icons-material/Close';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import { Box, Dialog, DialogContent, DialogTitle, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useState } from 'react';
import type { Game, Goal } from '../api/types';
import { WHITE_TEAM_SX } from './TeamChip';

/** Goals per scorer for one team, most first; null = scorer not picked. */
export function scorerTally(goals: Goal[], team: Goal['team']): { scorerId: string | null; goals: number }[] {
  const counts = new Map<string | null, number>();
  for (const g of goals) if (g.team === team) counts.set(g.scorerId, (counts.get(g.scorerId) ?? 0) + 1);
  return [...counts]
    .map(([scorerId, n]) => ({ scorerId, goals: n }))
    .sort((a, b) => (a.scorerId === null ? 1 : b.scorerId === null ? -1 : b.goals - a.goals));
}

/** Small ball icon that opens who scored, per team. Shows nothing when no goals were recorded. */
export function ScorersButton({ game, nameOf }: { game: Game; nameOf: (id: string) => string }) {
  const [open, setOpen] = useState(false);
  if (game.goals.length === 0) return null;
  return (
    <>
      <Tooltip title="Scorers">
        <IconButton size="small" aria-label="Scorers" onClick={() => setOpen(true)}>
          <SportsSoccerIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ pr: 6 }}>
          Scorers
          <IconButton aria-label="Close" onClick={() => setOpen(false)} sx={{ position: 'absolute', right: 8, top: 8 }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {(['team1', 'team2'] as const).map((team) => {
              const tally = scorerTally(game.goals, team);
              const total = tally.reduce((sum, t) => sum + t.goals, 0);
              return (
                <Box key={team}>
                  <Typography
                    variant="subtitle2"
                    sx={{
                      display: 'inline-block',
                      px: 1.5,
                      mb: 1,
                      borderRadius: 99,
                      ...(team === 'team1' ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : WHITE_TEAM_SX),
                    }}
                  >
                    {team === 'team1' ? 'Blue' : 'White'} · {total}
                  </Typography>
                  {tally.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No goals
                    </Typography>
                  ) : (
                    tally.map((t) => (
                      <Stack key={t.scorerId ?? 'unknown'} direction="row" sx={{ justifyContent: 'space-between', py: 0.25 }}>
                        <Typography color={t.scorerId ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>
                          {t.scorerId ? nameOf(t.scorerId) : 'Not sure / own goal'}
                        </Typography>
                        <Typography sx={{ fontWeight: 700, pl: 2 }}>{t.goals}</Typography>
                      </Stack>
                    ))
                  )}
                </Box>
              );
            })}
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
