import { Box, MenuItem, Select, Typography } from '@mui/material';
import { useState } from 'react';
import { errorMessage } from '../utils/format';

interface Props {
  value: number | null;
  /** For screen readers, e.g. "Your stamina" */
  label: string;
  onSave: (stamina: number | null) => Promise<void>;
}

/** Small 1–10 dropdown that saves on pick. */
export function StaminaSelect({ value, label, onSave }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (next: number | null) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <Select<number | ''>
        size="small"
        variant="standard"
        displayEmpty
        disabled={saving}
        value={value ?? ''}
        onChange={(e) => void pick(e.target.value === '' ? null : Number(e.target.value))}
        renderValue={(v) => (v === '' ? 'Not set' : `${v} / 10`)}
        inputProps={{ 'aria-label': label }}
        sx={{ fontSize: 'inherit', fontWeight: value === null ? 400 : 700, whiteSpace: 'nowrap' }}
      >
        <MenuItem value="">Not set</MenuItem>
        {Array.from({ length: 10 }, (_, i) => (
          <MenuItem key={i + 1} value={i + 1}>
            {i + 1}
          </MenuItem>
        ))}
      </Select>
      {error && (
        <Typography variant="caption" color="error" sx={{ display: 'block' }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}
