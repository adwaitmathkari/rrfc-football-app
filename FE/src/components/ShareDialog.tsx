import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import type { DirectoryEntry, Game } from '../api/types';
import { defaultShareParts, gameShareText, type SharePart, shareParts, shareToWhatsApp } from '../utils/share';

interface Props {
  game: Game;
  nameOf: (userId: string) => string;
  turf?: DirectoryEntry;
  onClose: () => void;
}

/** Picks what goes in the WhatsApp message. Opens with the same ticks each time, so a maps link is never left on. */
export function ShareDialog({ game, nameOf, turf, onClose }: Props) {
  const [on, setOn] = useState<Set<SharePart>>(() => defaultShareParts(game, turf));
  const text = gameShareText(game, nameOf, turf, on);

  const toggle = (part: SharePart) => {
    const next = new Set(on);
    if (!next.delete(part)) next.add(part);
    setOn(next);
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Share to WhatsApp</DialogTitle>
      <DialogContent>
        <FormGroup>
          {shareParts(game, turf).map(({ part, label }) => (
            <FormControlLabel
              key={part}
              label={label}
              control={<Checkbox size="small" checked={on.has(part)} onChange={() => toggle(part)} />}
            />
          ))}
        </FormGroup>
        <Typography variant="overline" color="text.secondary" component="div" sx={{ mt: 1 }}>
          Preview
        </Typography>
        <Box
          data-testid="share-preview"
          sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14 }}
        >
          {/* WhatsApp shows *text* in bold */}
          {text.split(/\*([^*\n]+)\*/).map((s, i) => (i % 2 ? <strong key={i}>{s}</strong> : s))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          startIcon={<WhatsAppIcon />}
          disabled={on.size === 0}
          onClick={() => {
            void shareToWhatsApp(text);
            onClose();
          }}
        >
          Share
        </Button>
      </DialogActions>
    </Dialog>
  );
}
