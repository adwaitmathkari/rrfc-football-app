import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import CloseIcon from '@mui/icons-material/Close';
import { Box, Chip, IconButton, Paper, Stack, Typography } from '@mui/material';
import type { Position } from '../api/types';
import { POSITION_META, POSITION_ORDER, PositionDot } from './PositionBadges';

interface Props {
  value: Position[];
  onChange: (positions: Position[]) => void;
}

/** Ranked list of positions the player plays (1 = preferred), plus chips to add the ones they don't. */
export function PositionsEditor({ value, onChange }: Props) {
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const available = POSITION_ORDER.filter((p) => !value.includes(p));

  return (
    <Stack spacing={1.5}>
      {value.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No positions yet. Add the ones you play, best first.
        </Typography>
      ) : (
        <Paper variant="outlined">
          {value.map((p, i) => (
            <Stack
              key={p}
              direction="row"
              spacing={1.5}
              sx={{ alignItems: 'center', px: 1.5, py: 0.5, borderTop: i > 0 ? 1 : 0, borderColor: 'divider' }}
            >
              <Typography sx={{ width: 16, fontWeight: 700, color: 'text.secondary' }}>{i + 1}</Typography>
              <PositionDot position={p} />
              <Typography sx={{ flex: 1 }}>{POSITION_META[p].label}</Typography>
              <IconButton size="small" aria-label={`Move ${POSITION_META[p].label} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUpwardIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={`Move ${POSITION_META[p].label} down`}
                disabled={i === value.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDownwardIcon fontSize="small" />
              </IconButton>
              <IconButton size="small" aria-label={`Remove ${POSITION_META[p].label}`} onClick={() => onChange(value.filter((x) => x !== p))}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </Paper>
      )}
      {available.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Add:
          </Typography>
          {available.map((p) => (
            <Chip
              key={p}
              variant="outlined"
              icon={<AddIcon />}
              label={POSITION_META[p].label}
              onClick={() => onChange([...value, p])}
            />
          ))}
        </Box>
      )}
    </Stack>
  );
}
