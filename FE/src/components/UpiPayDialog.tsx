import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { DirectoryEntry } from '../api/types';
import { upiLink } from '../utils/upi';

interface Props {
  entry: DirectoryEntry;
  onClose: () => void;
}

/** QR generated on the device from the UPI ID, plus a button that opens the phone's UPI app. */
export function UpiPayDialog({ entry, onClose }: Props) {
  const link = upiLink(entry);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (link) void QRCode.toDataURL(link, { width: 240, margin: 1 }).then(setQr);
  }, [link]);

  if (!link || !entry.upiId) return null;
  const upiId = entry.upiId;

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Pay {entry.upiName ?? entry.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ alignItems: 'center' }}>
          <Box sx={{ width: 240, height: 240, bgcolor: '#fff', p: 1, borderRadius: 1, border: 1, borderColor: 'divider' }}>
            {qr && <Box component="img" src={qr} alt={`UPI QR code for ${upiId}`} sx={{ width: '100%' }} />}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            Scan with any UPI app, or open one on this phone.
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Typography sx={{ fontFamily: 'monospace', fontSize: 16 }}>{upiId}</Typography>
            <Tooltip title={copied ? 'Copied' : 'Copy UPI ID'}>
              <IconButton
                size="small"
                aria-label="Copy UPI ID"
                onClick={() => void navigator.clipboard.writeText(upiId).then(() => setCopied(true))}
              >
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
          {entry.price && (
            <Typography variant="body2">
              Usual price: <strong>{entry.price}</strong>
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" href={link}>
          Open UPI app
        </Button>
      </DialogActions>
    </Dialog>
  );
}
