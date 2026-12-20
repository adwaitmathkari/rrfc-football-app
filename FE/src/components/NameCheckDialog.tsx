import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Typography } from '@mui/material';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/format';

/** Router state that opens the name form in Me → Settings */
export const EDIT_NAME = 'edit-name';

/**
 * Asks each person once (per account, not per phone) if their name shows the way they want. Someone whose
 * name is also another member's is asked again next time, until one of them changes it.
 */
export function NameCheckDialog({ user }: { user: User }) {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ nameChecked: true }));
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const edit = () => {
    setClosed(true);
    void navigate('/me', { state: EDIT_NAME });
    // Opening the form counts as checked, whether or not they change anything
    api.updateMe({ nameChecked: true }).then(setUser, () => undefined);
  };

  if (user.nameChecked || closed) return null;
  return (
    <Dialog open fullWidth maxWidth="xs">
      <DialogTitle>Is this how you want your name to appear?</DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Typography variant="h5" sx={{ my: 1, textAlign: 'center', overflowWrap: 'anywhere' }}>
          {user.name}
        </Typography>
        <DialogContentText>
          Everyone sees this in teams, stats and WhatsApp messages. You can also add a nickname and use that instead.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={edit}>Check my name</Button>
        <Button variant="contained" onClick={() => void confirm()} disabled={saving || error !== null}>
          Looks good
        </Button>
      </DialogActions>
    </Dialog>
  );
}
