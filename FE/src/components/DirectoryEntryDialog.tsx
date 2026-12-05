import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  type Theme,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { api } from '../api/endpoints';
import { type DirectoryEntry, type DirectoryInput, type EntryKind, SPECIALTIES } from '../api/types';
import { errorMessage } from '../utils/format';

type Field = Exclude<keyof DirectoryInput, 'kind'>;

interface Props {
  kind: EntryKind;
  /** Entry to edit; omit to add a new one */
  entry?: DirectoryEntry;
  /** Prefills the name when adding (e.g. typed into the game form) */
  initialName?: string;
  onClose: () => void;
  onSaved: (entry: DirectoryEntry) => void;
}

/** Add/edit a turf or medical contact. Rendered only while open, so state starts from `entry`. */
export function DirectoryEntryDialog({ kind, entry, initialName, onClose, onSaved }: Props) {
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const [values, setValues] = useState<Record<Field, string>>({
    name: entry?.name ?? initialName ?? '',
    area: entry?.area ?? '',
    mapsUrl: entry?.mapsUrl ?? '',
    phone: entry?.phone ?? '',
    notes: entry?.notes ?? '',
    format: entry?.format ?? '',
    price: entry?.price ?? '',
    upiId: entry?.upiId ?? '',
    upiName: entry?.upiName ?? '',
    specialty: entry?.specialty ?? 'Physio',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const turf = kind === 'turf';

  const field = (name: Field, label: string, extra: Partial<Parameters<typeof TextField>[0]> = {}) => (
    <TextField
      label={label}
      value={values[name]}
      onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
      fullWidth
      {...extra}
    />
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const keep: Field[] = turf
      ? ['name', 'area', 'mapsUrl', 'phone', 'notes', 'format', 'price', 'upiId', 'upiName']
      : ['name', 'area', 'mapsUrl', 'phone', 'notes', 'specialty'];
    const input: DirectoryInput = { kind, name: values.name.trim() };
    keep.forEach((k) => (input[k] = values[k].trim()));
    try {
      onSaved(entry ? await api.updateEntry(entry.id, input) : await api.createEntry(input));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const noun = turf ? 'turf' : 'medical contact';
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <form onSubmit={submit}>
        <DialogTitle>{entry ? `Edit ${noun}` : `Add ${noun}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {field('name', 'Name', { required: true, autoFocus: !entry, slotProps: { htmlInput: { maxLength: 80 } } })}
            {!turf && (
              <TextField
                select
                label="Type"
                value={values.specialty}
                onChange={(e) => setValues((v) => ({ ...v, specialty: e.target.value }))}
              >
                {SPECIALTIES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {field('area', 'Area', { slotProps: { htmlInput: { maxLength: 80 } } })}
              {field('phone', turf ? 'Booking phone' : 'Phone', { type: 'tel', slotProps: { htmlInput: { maxLength: 20 } } })}
            </Stack>
            {field('mapsUrl', 'Google Maps link', {
              placeholder: 'https://maps.app.goo.gl/…',
              helperText: 'In Google Maps: Share → Copy link',
              slotProps: { htmlInput: { maxLength: 500 } },
            })}
            {turf && (
              <>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  {field('format', 'Format', { placeholder: '5-a-side, 7-a-side…', slotProps: { htmlInput: { maxLength: 20 } } })}
                  {field('price', 'Price', { placeholder: '₹2400 / 2 hrs', slotProps: { htmlInput: { maxLength: 40 } } })}
                </Stack>
                <Typography variant="subtitle2" sx={{ pt: 1 }}>
                  Payment
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  {field('upiId', 'UPI ID', { placeholder: 'name@okhdfcbank', slotProps: { htmlInput: { maxLength: 100 } } })}
                  {field('upiName', 'Payee name', { slotProps: { htmlInput: { maxLength: 50 } } })}
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  The app makes the payment QR code from the UPI ID. Double-check it: money goes wherever this points.
                </Typography>
              </>
            )}
            {field('notes', 'Notes', { multiline: true, minRows: 2, slotProps: { htmlInput: { maxLength: 300 } } })}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !values.name.trim()}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
