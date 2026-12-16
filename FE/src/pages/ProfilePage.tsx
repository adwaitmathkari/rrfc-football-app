import EditIcon from '@mui/icons-material/Edit';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { api } from '../api/endpoints';
import type { Position, User } from '../api/types';
import { ChangePasswordDialog } from '../components/ChangePasswordDialog';
import { FormGuide } from '../components/FormGuide';
import { POSITION_META, PositionDot } from '../components/PositionBadges';
import { PositionsEditor } from '../components/PositionsEditor';
import { RatingInfoDialog } from '../components/RatingInfoDialog';
import { TeamChip } from '../components/TeamChip';
import { useAuth } from '../context/AuthContext';
import { useLoad, usePastGameStats } from '../hooks/useLoad';
import { errorMessage, formatDate, outcomeFor, teamOf } from '../utils/format';
import { isAdmin } from '../utils/roles';
import { AdminUsersCard } from './AdminUsersCard';
import { AppearanceCard, MeLinksCard, MyClubsCard } from './MeSections';

export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Stack spacing={3}>
      <ProfileCard user={user} />
      <MyClubsCard user={user} />
      <MeLinksCard />
      <AppearanceCard />
      <MatchHistory userId={user.id} />
      {isAdmin(user) && <AdminUsersCard />}
    </Stack>
  );
}

const signed = (n: number) => (n > 0 ? `+${n.toFixed(2)}` : n < 0 ? `−${Math.abs(n).toFixed(2)}` : '± 0');

/** Your own rating: base (the admins' rating plus results since) plus form. */
function MyRating({ userId }: { userId: string }) {
  const ratings = useLoad(api.ratings);
  const [info, setInfo] = useState(false);
  const mine = ratings.data?.[userId];
  if (!mine) return null;
  const form = mine.form;
  const formText = signed(form);
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      <Typography sx={{ fontSize: 36, fontWeight: 800, lineHeight: 1, color: 'primary.main' }}>
        {mine.rating.toFixed(1)}
      </Typography>
      <Box>
        <Typography variant="body2" color="text.secondary">
          {mine.base === null
            ? 'Not rated yet (counts as 6)'
            : `Base ${+mine.base.toFixed(2)}${mine.fromResults !== 0 ? ` (results ${signed(mine.fromResults)})` : ''}`}{' '}
          · form{' '}
          <Box component="span" sx={{ fontWeight: 700, color: form > 0 ? 'success.main' : form < 0 ? 'error.main' : 'text.secondary' }}>
            {formText}
          </Box>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Your rating
        </Typography>
      </Box>
      <IconButton size="small" onClick={() => setInfo(true)} aria-label="How ratings work">
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
      {info && <RatingInfoDialog onClose={() => setInfo(false)} />}
    </Stack>
  );
}

function ProfileCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ name: name.trim() }));
      setEditing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const played = user.wins + user.losses + user.draws;

  const { form: allForm, motm } = usePastGameStats();
  const form = allForm.get(user.id);
  const motmAwards = motm.get(user.id) ?? 0;

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {editing ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 50 } }}
                autoFocus
              />
              <Button variant="contained" onClick={save} disabled={saving || !name.trim()}>
                Save
              </Button>
              <Button
                onClick={() => {
                  setName(user.name);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </Stack>
          ) : (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="h5">{user.name}</Typography>
              <IconButton size="small" onClick={() => setEditing(true)} aria-label="Edit name">
                <EditIcon fontSize="small" />
              </IconButton>
            </Stack>
          )}

          <MyRating userId={user.id} />

          <Stack direction="row" spacing={1}>
            <Chip size="small" label={user.role} color={isAdmin(user) ? 'secondary' : 'default'} />
            <Chip size="small" label={user.status} color={user.status === 'active' ? 'success' : 'default'} />
          </Stack>

          <Box>
            <Typography color="text.secondary">Email: {user.email}</Typography>
            <Typography color="text.secondary">Phone: {user.phone}</Typography>
          </Box>

          <Typography>
            Played {played} · <strong>{user.wins}</strong> W · <strong>{user.losses}</strong> L ·{' '}
            <strong>{user.draws}</strong> D
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography color="text.secondary">Form</Typography>
            <FormGuide outcomes={form} />
            {motmAwards > 0 && (
              <Typography sx={{ pl: 1 }}>
                🏅 Man of the Match × <strong>{motmAwards}</strong>
              </Typography>
            )}
          </Stack>

          <MyPositions user={user} />

          <Box>
            <Button variant="outlined" onClick={() => setPasswordOpen(true)}>
              Change password
            </Button>
          </Box>
        </Stack>
      </CardContent>
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Card>
  );
}

function MyPositions({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [draft, setDraft] = useState<Position[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      setUser(await api.updateMe({ positions: draft }));
      setDraft(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle1">Preferred positions</Typography>
        {!draft && (
          <IconButton size="small" aria-label="Edit positions" onClick={() => setDraft(user.positions)}>
            <EditIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {draft ? (
        <Stack spacing={1.5} sx={{ maxWidth: 420 }}>
          <PositionsEditor value={draft} onChange={setDraft} />
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={saving}>
              Save
            </Button>
            <Button onClick={() => setDraft(null)}>Cancel</Button>
          </Stack>
        </Stack>
      ) : user.positions.length > 0 ? (
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {user.positions.map((p, i) => (
            <Stack key={p} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <PositionDot position={p} main={i === 0} />
              <Typography variant="body2" sx={{ fontWeight: i === 0 ? 700 : 400 }}>
                {i + 1}. {POSITION_META[p].label}
              </Typography>
            </Stack>
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" color="text.secondary">
          Not set yet. Admins use this to balance teams.
        </Typography>
      )}
    </Box>
  );
}

const outcomeColor = { W: 'success', L: 'error', D: 'default' } as const;

function MatchHistory({ userId }: { userId: string }) {
  const { data: games, error, loading } = useLoad(api.myGames);

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Match history
        </Typography>
        {loading && <CircularProgress size={24} />}
        {error && <Alert severity="error">{error}</Alert>}
        {games && games.length === 0 && <Typography color="text.secondary">No matches yet.</Typography>}
        {games && games.length > 0 && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Match</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Location</TableCell>
                  <TableCell>Team</TableCell>
                  <TableCell>Score (Blue–White)</TableCell>
                  <TableCell>Result</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {games.map((g) => {
                  const team = teamOf(g, userId);
                  const outcome = outcomeFor(g, userId);
                  return (
                    <TableRow key={g.id}>
                      <TableCell>
                        <Link component={RouterLink} to={`/games/${g.id}`}>
                          #{g.id.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell>{formatDate(g.date)}</TableCell>
                      <TableCell>{g.location}</TableCell>
                      <TableCell>
                        {/* Squad games can be on the list before teams are picked */}
                        <TeamChip team={team} label={team === 'blue' ? 'Blue' : team === 'white' ? 'White' : 'Squad'} />
                      </TableCell>
                      <TableCell>{g.score ? `${g.score.team1} – ${g.score.team2}` : '—'}</TableCell>
                      <TableCell>
                        {outcome ? <Chip size="small" label={outcome} color={outcomeColor[outcome]} /> : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}
