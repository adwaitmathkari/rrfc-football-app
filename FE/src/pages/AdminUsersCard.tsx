import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { api } from '../api/endpoints';
import type { Position, User } from '../api/types';
import { POSITION_META, PositionBadges } from '../components/PositionBadges';
import { PositionsEditor } from '../components/PositionsEditor';
import { PAGE, ShowMore } from '../components/ShowMore';
import { StaminaSelect } from '../components/StaminaSelect';
import { useAuth } from '../context/AuthContext';
import { useLoad } from '../hooks/useLoad';
import { errorMessage } from '../utils/format';
import { can, isSuperAdmin } from '../utils/roles';

const roleLabel = (u: User) =>
  u.guest ? 'Guest' : { user: 'Player', admin: 'Admin', superadmin: 'Super admin' }[u.role];

/** User list for admins: tap someone for their details and actions. Only a super admin can reset passwords and grant/revoke admin. */
export function AdminUsersCard() {
  const { user: me, setUser } = useAuth();
  const superAdmin = isSuperAdmin(me);
  const seesStamina = can(me, 'othersStamina');
  const { data: users, setData: setUsers, error, loading, reload } = useLoad(api.adminUsers);
  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [result, setResult] = useState<{ user: User; password: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [addingGuest, setAddingGuest] = useState(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [positionsUser, setPositionsUser] = useState<User | null>(null);

  const [openedId, setOpenedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

  // Looked up by id, so the open user follows every save
  const opened = users?.find((u) => u.id === openedId);
  const found = (users ?? []).filter((u) =>
    [u.name, u.realName, u.nickname].some((n) => n?.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const canChange = (u: User) => superAdmin && u.role !== 'superadmin' && u.id !== me?.id;
  const open = (id: string) => {
    setActionError(null);
    setOpenedId(id);
  };

  const remove = async (user: User) => {
    setDeletingUser(null);
    setActionError(null);
    try {
      await api.deleteUser(user.id);
      setOpenedId(null);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const reset = async (user: User) => {
    setConfirmUser(null);
    setActionError(null);
    try {
      const { temporaryPassword } = await api.resetPassword(user.id);
      setResult({ user, password: temporaryPassword });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const toggleAdmin = async (user: User) => {
    setActionError(null);
    try {
      await api.updateRole(user.id, user.role === 'admin' ? 'user' : 'admin');
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="h6">Manage users</Typography>
          <Button variant="outlined" startIcon={<PersonAddIcon />} onClick={() => setAddingGuest(true)}>
            Add guest player
          </Button>
        </Stack>
        {loading && !users && <CircularProgress size={24} />}
        {error && <Alert severity="error">{error}</Alert>}
        {users && (
          <>
            <TextField
              size="small"
              fullWidth
              type="search"
              placeholder="Search by name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              slotProps={{ htmlInput: { 'aria-label': 'Search users by name' } }}
            />
            <List disablePadding sx={{ mt: 1, mx: -1 }}>
              {found.slice(0, shown).map((u, i) => (
                <ListItemButton
                  key={u.id}
                  divider={i < Math.min(shown, found.length) - 1}
                  onClick={() => open(u.id)}
                  sx={{ px: 1, gap: 1 }}
                >
                  <ListItemText
                    primary={u.name}
                    secondary={`${roleLabel(u)}${seesStamina ? ` · Stamina ${u.stamina ?? 'not set'}` : ''}`}
                    slotProps={{ primary: { sx: { overflowWrap: 'anywhere' } } }}
                  />
                  <PositionBadges positions={u.positions} />
                  <ChevronRightIcon color="action" />
                </ListItemButton>
              ))}
            </List>
            {found.length === 0 && <Typography color="text.secondary">No one by that name.</Typography>}
            <ShowMore total={found.length} shown={shown} onMore={() => setShown(shown + PAGE)} />
          </>
        )}
      </CardContent>

      {opened && (
        <Dialog open onClose={() => setOpenedId(null)} fullWidth maxWidth="xs">
          <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{opened.name}</DialogTitle>
          <DialogContent>
            {actionError && <Alert severity="error">{actionError}</Alert>}
            <List disablePadding>
              {!opened.guest && (
                <>
                  <ListItem disableGutters divider>
                    <ListItemText
                      primary="Name"
                      secondary={
                        opened.nickname
                          ? `${opened.realName} · nickname ${opened.nickname}${opened.useNickname ? '' : ' (not used)'}`
                          : opened.realName
                      }
                      slotProps={{ secondary: { sx: { overflowWrap: 'anywhere' } } }}
                    />
                  </ListItem>
                  <ListItem disableGutters divider>
                    <ListItemText primary="Email" secondary={opened.email ?? '—'} slotProps={{ secondary: { sx: { overflowWrap: 'anywhere' } } }} />
                  </ListItem>
                  <ListItem disableGutters divider>
                    <ListItemText primary="Phone" secondary={opened.phone ?? '—'} />
                  </ListItem>
                </>
              )}
              <ListItem disableGutters divider>
                <ListItemText primary="Status" />
                <Chip size="small" label={opened.status} color={opened.status === 'active' ? 'success' : 'default'} />
              </ListItem>
              <ListItem disableGutters divider sx={{ gap: 1 }}>
                <ListItemText
                  primary="Positions"
                  secondary={opened.positions.map((p) => POSITION_META[p].label).join(', ') || 'Not set'}
                />
                <Button size="small" variant="outlined" onClick={() => setPositionsUser(opened)} aria-label="Change positions">
                  Change
                </Button>
              </ListItem>
              {seesStamina && (
                <ListItem disableGutters divider sx={{ gap: 1 }}>
                  <ListItemText primary="Stamina" />
                  <StaminaSelect
                    value={opened.stamina}
                    label={`Stamina for ${opened.name}`}
                    onSave={async (stamina) => {
                      const saved = await api.setStamina(opened.id, stamina);
                      setUsers((list) => list?.map((x) => (x.id === saved.id ? saved : x)));
                      // Your own row: keep Me in step
                      if (me && saved.id === me.id) setUser({ ...me, stamina: saved.stamina });
                    }}
                  />
                </ListItem>
              )}
              <ListItem disableGutters sx={{ gap: 1 }}>
                <ListItemText primary="Role" secondary={roleLabel(opened)} />
                {canChange(opened) && !opened.guest && (
                  <Button size="small" variant="outlined" onClick={() => void toggleAdmin(opened)}>
                    {opened.role === 'admin' ? 'Remove admin' : 'Make admin'}
                  </Button>
                )}
              </ListItem>
            </List>
            {superAdmin && (
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                {!opened.guest && (
                  <Button size="small" variant="outlined" onClick={() => setConfirmUser(opened)}>
                    Reset password
                  </Button>
                )}
                {canChange(opened) && (
                  <Button size="small" variant="outlined" color="error" onClick={() => setDeletingUser(opened)}>
                    Delete
                  </Button>
                )}
              </Stack>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenedId(null)}>Done</Button>
          </DialogActions>
        </Dialog>
      )}

      <Dialog open={confirmUser !== null} onClose={() => setConfirmUser(null)}>
        <DialogTitle>Reset password?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmUser?.name} will get a temporary password and must choose a new one at their next login.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmUser(null)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={() => confirmUser && void reset(confirmUser)}>
            Reset
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deletingUser !== null} onClose={() => setDeletingUser(null)}>
        <DialogTitle>Delete {deletingUser?.name}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            They will no longer be able to log in and will disappear from player lists and stats. Their name stays on
            past games. Their email and phone number can be used to register again.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeletingUser(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={() => deletingUser && void remove(deletingUser)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={result !== null} onClose={() => setResult(null)}>
        <DialogTitle>Temporary password</DialogTitle>
        <DialogContent>
          <DialogContentText gutterBottom>
            Share this with {result?.user.name}. It won't be shown again.
          </DialogContentText>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography sx={{ fontFamily: 'monospace', fontSize: 20 }}>{result?.password}</Typography>
            <Tooltip title="Copy">
              <IconButton onClick={() => result && void navigator.clipboard.writeText(result.password)}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResult(null)}>Done</Button>
        </DialogActions>
      </Dialog>

      {positionsUser && (
        <PositionsDialog
          user={positionsUser}
          onClose={() => setPositionsUser(null)}
          onSaved={() => {
            setPositionsUser(null);
            void reload();
          }}
        />
      )}

      <AddGuestDialog
        open={addingGuest}
        onClose={() => setAddingGuest(false)}
        onCreated={() => {
          setAddingGuest(false);
          void reload();
        }}
      />
    </Card>
  );
}

/** Rendered only while open, so the draft starts from the user's current positions. */
function PositionsDialog({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<Position[]>(user.positions);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.setPositions(user.id, draft);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Positions for {user.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <PositionsEditor value={draft} onChange={setDraft} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function AddGuestDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createGuest(name.trim());
      setName('');
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Add guest player</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <DialogContentText>
              Guests can be picked for games and appear in stats, but they can't log in.
            </DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 50 } }}
              required
              autoFocus
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !name.trim()}>
            Add
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
