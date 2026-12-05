import { Box, Stack, Typography } from '@mui/material';
import type { Outcome } from '../utils/format';

const META: Record<Outcome, { label: string; color: string }> = {
  W: { label: 'Win', color: 'success.main' },
  D: { label: 'Draw', color: 'grey.600' },
  L: { label: 'Loss', color: 'error.main' },
};

/** Last few results as coloured dots with W/D/L inside (so it works without colour), newest on the right. */
export function FormGuide({ outcomes, size = 18 }: { outcomes: Outcome[] | undefined; size?: number }) {
  if (!outcomes?.length) {
    return (
      <Typography variant="caption" color="text.secondary" aria-label="No results yet">
        –
      </Typography>
    );
  }
  return (
    <Stack
      direction="row"
      spacing={0.4}
      role="img"
      aria-label={`Last ${outcomes.length}, newest last: ${outcomes.map((o) => META[o].label).join(', ')}`}
      sx={{ display: 'inline-flex', verticalAlign: 'middle' }}
    >
      {outcomes.map((o, i) => (
        <Box
          key={i}
          aria-hidden
          sx={{
            width: size,
            height: size,
            borderRadius: '50%',
            bgcolor: META[o].color,
            color: '#fff',
            fontSize: size * 0.55,
            fontWeight: 800,
            lineHeight: 1,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          {o}
        </Box>
      ))}
    </Stack>
  );
}
