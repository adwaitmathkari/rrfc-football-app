import AddIcon from '@mui/icons-material/Add';
import CallIcon from '@mui/icons-material/Call';
import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined';
import DirectionsIcon from '@mui/icons-material/Directions';
import EditIcon from '@mui/icons-material/Edit';
import LinkIcon from '@mui/icons-material/Link';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';
import QrCodeIcon from '@mui/icons-material/QrCode2';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { type ReactNode, useState } from 'react';
import { api } from '../api/endpoints';
import type { DirectoryEntry, EntryKind, Turf } from '../api/types';
import { DirectoryEntryDialog } from '../components/DirectoryEntryDialog';
import { LinkLocationsDialog } from '../components/LinkLocationsDialog';
import { UpiPayDialog } from '../components/UpiPayDialog';
import { useAuth } from '../context/AuthContext';
import { useLoad } from '../hooks/useLoad';
import { errorMessage, formatDate } from '../utils/format';
import { isAdmin } from '../utils/roles';
import { mapsLink } from '../utils/upi';

type Editing = { kind: EntryKind; entry?: DirectoryEntry };

export function DirectoryPage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const { data, error, loading, reload } = useLoad(api.directory);
  const [tab, setTab] = useState<EntryKind>('turf');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [paying, setPaying] = useState<DirectoryEntry | null>(null);
  const [deleting, setDeleting] = useState<DirectoryEntry | null>(null);
  const [linking, setLinking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const canEdit = (e: DirectoryEntry) => admin || (e.kind === 'medical' && e.createdBy === user?.id);

  const remove = async (entry: DirectoryEntry) => {
    setDeleting(null);
    setActionError(null);
    try {
      await api.deleteEntry(entry.id);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h5">Directory</Typography>
      <Tabs value={tab} onChange={(_e, v: EntryKind) => setTab(v)}>
        <Tab value="turf" label="Turfs" icon={<SportsSoccerIcon />} iconPosition="start" />
        <Tab value="medical" label="Medical" icon={<LocalHospitalIcon />} iconPosition="start" />
      </Tabs>

      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {(tab === 'medical' || admin) && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ kind: tab })}>
            {tab === 'turf' ? 'Add turf' : 'Add medical contact'}
          </Button>
        )}
        {tab === 'turf' && admin && (
          <Button variant="outlined" startIcon={<LinkIcon />} onClick={() => setLinking(true)}>
            Link past games
          </Button>
        )}
      </Stack>

      {loading && <CircularProgress size={24} />}
      {(error || actionError) && <Alert severity="error">{error ?? actionError}</Alert>}

      {data && tab === 'turf' && (
        <EntryList empty="No turfs yet." entries={data.turfs}>
          {(t) => (
            <EntryCard
              key={t.id}
              entry={t}
              subtitle={<TurfStats turf={t} />}
              chips={[t.format, t.price]}
              onPay={t.upiId ? () => setPaying(t) : undefined}
              onEdit={canEdit(t) ? () => setEditing({ kind: 'turf', entry: t }) : undefined}
              onDelete={canEdit(t) ? () => setDeleting(t) : undefined}
            />
          )}
        </EntryList>
      )}

      {data && tab === 'medical' && (
        <EntryList empty="No medical contacts yet. Add a physio or the nearest hospital." entries={data.medical}>
          {(m) => (
            <EntryCard
              key={m.id}
              entry={m}
              chips={[m.specialty]}
              onEdit={canEdit(m) ? () => setEditing({ kind: 'medical', entry: m }) : undefined}
              onDelete={canEdit(m) ? () => setDeleting(m) : undefined}
            />
          )}
        </EntryList>
      )}

      {editing && (
        <DirectoryEntryDialog
          kind={editing.kind}
          entry={editing.entry}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
      {paying && <UpiPayDialog entry={paying} onClose={() => setPaying(null)} />}
      {linking && data && (
        <LinkLocationsDialog
          turfs={data.turfs}
          onClose={() => setLinking(false)}
          onTurfAdded={() => void reload()}
          onLinked={() => {
            setLinking(false);
            void reload();
          }}
        />
      )}
      <Dialog open={deleting !== null} onClose={() => setDeleting(null)}>
        <DialogTitle>Remove {deleting?.name}?</DialogTitle>
        <DialogContent>
          <DialogContentText>It will no longer show in the directory.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => deleting && void remove(deleting)}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function EntryList<T extends DirectoryEntry>({
  entries,
  empty,
  children,
}: {
  entries: T[];
  empty: string;
  children: (entry: T) => ReactNode;
}) {
  if (entries.length === 0) return <Typography color="text.secondary">{empty}</Typography>;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>{entries.map(children)}</Box>
  );
}

function TurfStats({ turf }: { turf: Turf }) {
  if (turf.playCount === 0) return <>Not played here yet</>;
  return (
    <>
      Played here {turf.playCount} {turf.playCount === 1 ? 'time' : 'times'}
      {turf.lastPlayed && ` · last ${formatDate(turf.lastPlayed)}`}
    </>
  );
}

interface EntryCardProps {
  entry: DirectoryEntry;
  subtitle?: ReactNode;
  chips: (string | null)[];
  onPay?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function EntryCard({ entry, subtitle, chips, onPay, onEdit, onDelete }: EntryCardProps) {
  return (
    <Card variant="outlined" sx={{ display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ flex: 1 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6">{entry.name}</Typography>
            {entry.area && (
              <Typography variant="body2" color="text.secondary">
                {entry.area}
              </Typography>
            )}
          </Box>
          <Stack direction="row">
            {onEdit && (
              <Tooltip title="Edit">
                <IconButton size="small" aria-label={`Edit ${entry.name}`} onClick={onEdit}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {onDelete && (
              <Tooltip title="Remove">
                <IconButton size="small" aria-label={`Remove ${entry.name}`} onClick={onDelete}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        </Stack>
        {subtitle && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
          {chips.filter(Boolean).map((c) => (
            <Chip key={c} size="small" label={c} />
          ))}
        </Stack>
        {entry.notes && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, whiteSpace: 'pre-line' }}>
            {entry.notes}
          </Typography>
        )}
      </CardContent>
      <CardActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        <Button size="small" startIcon={<DirectionsIcon />} href={mapsLink(entry)} target="_blank" rel="noopener">
          Directions
        </Button>
        {entry.phone && (
          <Button size="small" startIcon={<CallIcon />} href={`tel:${entry.phone.replace(/[\s-]/g, '')}`}>
            {entry.phone}
          </Button>
        )}
        {onPay && (
          <Button size="small" color="success" variant="contained" startIcon={<QrCodeIcon />} onClick={onPay}>
            Pay
          </Button>
        )}
      </CardActions>
    </Card>
  );
}
