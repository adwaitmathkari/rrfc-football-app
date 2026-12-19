import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { type ReactNode, useState } from 'react';

/** Asks before logging out, since the button is one stray tap away on every screen. `children` gets a function that asks. */
export function ConfirmLogout({ onConfirm, children }: { onConfirm: () => Promise<void>; children: (ask: () => void) => ReactNode }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      {children(() => setAsking(true))}
      <Dialog open={asking} onClose={() => setAsking(false)} fullWidth maxWidth="xs">
        <DialogTitle>Log out?</DialogTitle>
        <DialogContent>
          <DialogContentText>You'll need your email and password to get back in.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsking(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void onConfirm()}>
            Log out
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
