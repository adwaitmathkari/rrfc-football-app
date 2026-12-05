import { Chip, type ChipProps } from '@mui/material';
import type { Team } from '../utils/format';

interface TeamChipProps extends Omit<ChipProps, 'color'> {
  team: Team | null;
}

/** The White team is literally white, in light and dark mode alike. */
export const WHITE_TEAM_SX = { bgcolor: '#fff', color: 'grey.900' } as const;

/** Player chip coloured by team: Blue, White, or unassigned (dashed). */
export function TeamChip({ team, sx, ...props }: TeamChipProps) {
  const teamSx =
    team === 'blue'
      ? { bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.dark' } }
      : team === 'white'
        ? { ...WHITE_TEAM_SX, border: 1, borderColor: 'grey.400', '&:hover': { bgcolor: 'grey.100' } }
        : { bgcolor: 'transparent', border: '1px dashed', borderColor: 'grey.500' };
  // maxWidth: a very long name shortens with … instead of widening its card
  return <Chip size="small" {...props} sx={[{ maxWidth: '100%' }, teamSx, ...(Array.isArray(sx) ? sx : [sx])]} />;
}
