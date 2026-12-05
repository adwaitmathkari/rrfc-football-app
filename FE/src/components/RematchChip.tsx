import ReplayIcon from '@mui/icons-material/Replay';
import { Chip } from '@mui/material';
import type { Game } from '../api/types';
import { shortDate } from '../utils/format';

/** "Rematch of 6 Dec" (or just "Rematch" where space is tight) for games whose teams repeat an earlier game. */
export function RematchChip({ rematchOf, compact = false }: { rematchOf: NonNullable<Game['rematchOf']>; compact?: boolean }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color="secondary"
      icon={<ReplayIcon />}
      label={compact ? 'Rematch' : `Rematch of ${shortDate(rematchOf.date)}`}
      sx={compact ? { height: 20, '& .MuiChip-label': { px: 0.75 }, '& .MuiChip-icon': { fontSize: 14 } } : undefined}
    />
  );
}
