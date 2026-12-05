import { Box, Card, Chip, Stack, Typography } from '@mui/material';
import type { Match, MatchSide } from '../api/types';
import { kickOff } from '../utils/format';
import { ClubCrest } from './ClubCrest';

interface Props {
  match: Match;
  /** Clubs to show in bold (the ones being followed) */
  highlight: Set<string>;
  /** Who follows the clubs in this match, e.g. "Rahul, Kunal"; omit to hide */
  followedBy?: string;
}

/** One club fixture or result: competition line, both teams with crests, and the score or kick-off time. */
export function MatchRow({ match, highlight, followedBy }: Props) {
  const live = match.state === 'in';
  const played = match.state !== 'pre';
  return (
    <Card variant="outlined" sx={{ px: 1.5, py: 1, ...(live && { borderColor: 'error.main' }) }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {match.competition}
          {match.round && ` · ${match.round}`}
          {followedBy && ` · ${followedBy}`}
        </Typography>
        {live ? (
          <Chip size="small" color="error" label={`Live ${match.status}`} sx={{ height: 20, fontSize: 11 }} />
        ) : (
          <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
            {kickOff(match.date)}
            {match.status && match.status !== 'FT' && ` · ${match.status}`}
          </Typography>
        )}
      </Stack>
      <Stack spacing={0.25}>
        <TeamLine side={match.home} played={played} bold={highlight.has(match.home.id)} />
        <TeamLine side={match.away} played={played} bold={highlight.has(match.away.id)} />
      </Stack>
    </Card>
  );
}

function TeamLine({ side, played, bold }: { side: MatchSide; played: boolean; bold: boolean }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <ClubCrest id={side.id} name={side.name} size={20} />
      <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0, fontWeight: bold ? 700 : 400 }}>
        {side.name}
      </Typography>
      {played && (
        <Box
          component="span"
          sx={{ fontWeight: side.winner ? 700 : 400, minWidth: 16, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
        >
          {side.score ?? '–'}
        </Box>
      )}
    </Stack>
  );
}
