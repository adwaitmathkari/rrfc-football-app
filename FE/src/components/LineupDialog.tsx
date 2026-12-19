import ShareIcon from '@mui/icons-material/Share';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DirectoryEntry, Game, PublicUser } from '../api/types';
import { spotsOf } from '../utils/half';
import { drawLineup, formation, lineupPlace, pickStarters, sideSize } from '../utils/lineup';

interface Props {
  game: Game;
  nameOf: (id: string) => string;
  userOf: (id: string) => PublicUser | undefined;
  turf?: DirectoryEntry;
  onClose: () => void;
}

/** Match-day lineup image: both teams on one pitch in formation, subs picked at random, ready to share. */
export function LineupDialog({ game, nameOf, userOf, turf, onClose }: Props) {
  // Off-screen: drawn here, shown as an <img>, shared as a PNG
  const canvas = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const [url, setUrl] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  // Two players who swap take one place on the pitch, under the first one's id
  const spots = useMemo(() => new Map(spotsOf([...game.team1, ...game.team2], game.half).map((s) => [s[0], s])), [game]);
  const team1 = game.team1.filter((id) => spots.has(id));
  const team2 = game.team2.filter((id) => spots.has(id));
  const biggest = Math.max(team1.length, team2.length);
  const smallest = Math.min(team1.length, team2.length);
  // The turf's format if it has one, else the smaller team (so nobody is benched unless needed)
  const [size, setSize] = useState(() => Math.min(sideSize(turf?.format) ?? smallest, biggest));
  const [seed, setSeed] = useState(0);
  const positionsOf = (id: string) => (spots.get(id) ?? [id]).flatMap((x) => userOf(x)?.positions ?? []);

  const sides = useMemo(() => {
    const side = (ids: string[]) => {
      const { starters, subs } = pickStarters(ids, size, positionsOf);
      return { placed: formation(starters, positionsOf), subs };
    };
    return { blue: side(team1), white: side(team2) };
    // seed: a new random pick of subs on Shuffle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, size, seed]);

  useEffect(() => {
    let live = true;
    void drawLineup(canvas.current, game, sides.blue, sides.white, nameOf, lineupPlace(game, turf?.name), size).then(() => {
      if (live) setUrl(canvas.current.toDataURL('image/png'));
    });
    return () => {
      live = false;
    };
  }, [sides, game, nameOf, turf, size]);

  const hasSubs = sides.blue.subs.length + sides.white.subs.length > 0;
  const sizes = Array.from({ length: Math.max(0, biggest - 4) }, (_, i) => i + 5).filter((n) => n <= biggest);

  const share = async () => {
    setSharing(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.current.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const file = new File([blob], `rrfc-lineup-${game.date}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
        }
      }
      // Desktop: download it, to attach in WhatsApp
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } finally {
      setSharing(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogContent>
        <Typography variant="h6">Lineup</Typography>
        {sizes.length > 1 && (
          <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            {sizes.map((n) => (
              <Chip
                key={n}
                label={`${n} v ${n}`}
                color={size === n ? 'primary' : 'default'}
                variant={size === n ? 'filled' : 'outlined'}
                onClick={() => setSize(n)}
              />
            ))}
          </Stack>
        )}
        <Box sx={{ mt: 2, borderRadius: 2, overflow: 'hidden', bgcolor: '#0d1b33', aspectRatio: '3 / 4' }}>
          {url && <img src={url} alt="Lineup" style={{ width: '100%', display: 'block' }} />}
        </Box>
        {hasSubs && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Subs are picked at random; a main keeper always starts.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        {hasSubs && (
          <Button startIcon={<ShuffleIcon />} onClick={() => setSeed((s) => s + 1)}>
            Shuffle subs
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" startIcon={<ShareIcon />} onClick={share} disabled={!url || sharing}>
          Share
        </Button>
      </DialogActions>
    </Dialog>
  );
}
