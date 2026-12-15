import PanToolIcon from '@mui/icons-material/PanTool';
import { Box, Stack, Tooltip } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import type { Position } from '../api/types';

export const POSITION_ORDER: Position[] = ['GK', 'DEF', 'MID', 'ATT'];

/** The keeper gets a hand (glove) icon; the other positions are a bold letter (D, M, A). */
export const POSITION_META: Record<Position, { label: string; color: string; iconColor: string; Icon?: SvgIconComponent; letter?: string }> = {
  GK: { label: 'Goalkeeper', color: '#F9C80E', iconColor: '#4E3B00', Icon: PanToolIcon },
  DEF: { label: 'Defence', color: '#2E7D32', iconColor: '#fff', letter: 'D' },
  MID: { label: 'Midfield', color: '#1565C0', iconColor: '#fff', letter: 'M' },
  ATT: { label: 'Attack', color: '#D32F2F', iconColor: '#fff', letter: 'A' },
};

interface DotProps {
  position: Position;
  /** Main position is drawn full size; the rest smaller and faded */
  main?: boolean;
  /** Overrides the tooltip, e.g. "2. Midfield" */
  title?: string;
}

export function PositionDot({ position, main = true, title }: DotProps) {
  const { label, color, iconColor, Icon, letter } = POSITION_META[position];
  const size = main ? 22 : 17;
  return (
    <Tooltip title={title ?? label}>
      <Box
        component="span"
        role="img"
        aria-label={title ?? label}
        sx={{
          width: size,
          height: size,
          borderRadius: '50%',
          bgcolor: color,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          opacity: main ? 1 : 0.7,
        }}
      >
        {Icon ? (
          <Icon sx={{ fontSize: size * 0.66, color: iconColor }} />
        ) : (
          <Box component="span" aria-hidden sx={{ fontSize: size * 0.58, fontWeight: 800, lineHeight: 1, color: iconColor }}>
            {letter}
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

/** A player's ranked positions: first one full size, the rest smaller. Renders nothing if none are set. */
export function PositionBadges({ positions, max = 4 }: { positions: Position[]; max?: number }) {
  if (positions.length === 0) return null;
  return (
    <Stack direction="row" spacing={0.4} sx={{ alignItems: 'center', display: 'inline-flex' }}>
      {positions.slice(0, max).map((p, i) => (
        <PositionDot key={p} position={p} main={i === 0} title={`${i + 1}. ${POSITION_META[p].label}`} />
      ))}
    </Stack>
  );
}
