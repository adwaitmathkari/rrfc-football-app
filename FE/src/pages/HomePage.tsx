import GroupsIcon from '@mui/icons-material/Groups';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import StarIcon from '@mui/icons-material/Star';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import { Alert, Badge, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { DirectoryEntry, Game, Match, Poll, Tasks } from '../api/types';
import { ClubPickerDialog } from '../components/ClubPickerDialog';
import { DirectoryEntryDialog } from '../components/DirectoryEntryDialog';
import { FeedGameCard } from '../components/FeedGameCard';
import { MatchRow } from '../components/MatchRow';
import { MotmVoteCard } from '../components/MotmVoteCard';
import { PollCard } from '../components/PollCard';
import { PlayerTaskCard, RatingPanelIntro, TasksEmpty, TurfTaskCard } from '../components/TaskCards';
import { WaitingTasksCard } from '../components/WaitingTasksCard';
import { useAuth } from '../context/AuthContext';
import { useLoad, useUsers } from '../hooks/useLoad';
import { gameStartsAt } from '../utils/format';
import { isAdmin } from '../utils/roles';

type Filter = 'rrfc' | 'mine' | 'friends';
const FILTERS_KEY = 'rrfc.feedFilters';
const DEFAULT_FILTERS: Filter[] = ['rrfc', 'mine'];
// Coming up and Results each show up to FEED_LIMIT items, FIRST_PAGE at first.
// Club matches cover the next 2 weeks / last month (set on the server); RRFC games are always included.
const FEED_LIMIT = 10;
const FIRST_PAGE = 5;
const LIVE_REFRESH_MS = 60_000;

function loadFilters(): Set<Filter> {
  try {
    const saved = JSON.parse(localStorage.getItem(FILTERS_KEY) ?? 'null') as Filter[] | null;
    if (Array.isArray(saved)) return new Set(saved);
  } catch {
    // ignore a corrupt value
  }
  return new Set(DEFAULT_FILTERS);
}

const loadActivePolls = () => api.polls('active');
const loadUpcoming = () => api.games('upcoming');
const loadPast = () => api.games('past');
const noTasks = (): Promise<Tasks | null> => Promise.resolve(null);
const INTRO_KEY = 'rrfc.ratingIntroSeen';

type FeedItem = { at: string; key: string } & ({ kind: 'game'; game: Game } | { kind: 'match'; match: Match });
const gameItem = (game: Game): FeedItem => ({ kind: 'game', game, at: gameStartsAt(game).toISOString(), key: `g${game.id}` });
const matchItem = (match: Match): FeedItem => ({ kind: 'match', match, at: match.date, key: `m${match.id}` });

export function HomePage() {
  const { user } = useAuth();
  const { nameOf } = useUsers();
  const [filters, setFilters] = useState(loadFilters);
  const [pickingClubs, setPickingClubs] = useState(false);
  // Polls voted on during this visit stay visible (showing the vote) until the next load
  const [votedNow, setVotedNow] = useState<Set<string>>(new Set());
  // Same for Man of the Match votes, by game id
  const [motmVotedNow, setMotmVotedNow] = useState<Set<string>>(new Set());

  const polls = useLoad(loadActivePolls);
  const upcomingGames = useLoad(loadUpcoming);
  const pastGames = useLoad(loadPast);
  const directory = useLoad(api.directory);
  // Admin to-dos; the chip shows the count, tapping it shows the cards
  const admin = isAdmin(user);
  const tasks = useLoad(admin ? api.tasks : noTasks);
  const [showTasks, setShowTasks] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [fillingTurf, setFillingTurf] = useState<DirectoryEntry | null>(null);

  const scope = filters.has('friends') ? 'group' : filters.has('mine') ? 'mine' : null;
  const loadClubFeed = useCallback(() => (scope ? api.clubFeed(scope) : Promise.resolve(null)), [scope]);
  const clubFeed = useLoad(loadClubFeed);

  // While a followed club is playing, quietly refresh the scores every minute
  const hasLive = (clubFeed.data?.live.length ?? 0) > 0;
  const { setData: setClubFeed } = clubFeed;
  useEffect(() => {
    if (!hasLive) return;
    const timer = setInterval(() => {
      if (document.hidden) return; // no point refreshing a tab nobody is looking at
      loadClubFeed()
        .then(setClubFeed)
        .catch(() => undefined); // keep showing the last scores
    }, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [hasLive, loadClubFeed, setClubFeed]);

  const toggle = (f: Filter) => {
    const next = new Set(filters);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    setFilters(next);
    localStorage.setItem(FILTERS_KEY, JSON.stringify([...next]));
  };

  const myClubIds = useMemo(() => new Set(user?.clubs.map((c) => c.id)), [user]);

  // Which club matches to show, and who follows the clubs in each (for other clubs)
  const clubs = useMemo(() => {
    const feed = clubFeed.data;
    const followers = new Map(feed?.clubs.map((c) => [c.id, c.followers.filter((id) => id !== user?.id)]));
    const isMine = (m: Match) => myClubIds.has(m.home.id) || myClubIds.has(m.away.id);
    const isFriends = (m: Match) =>
      !isMine(m) && [m.home.id, m.away.id].some((id) => (followers.get(id)?.length ?? 0) > 0);
    const keep = (m: Match) => (filters.has('mine') && isMine(m)) || (filters.has('friends') && isFriends(m));
    const followedBy = (m: Match) => {
      if (isMine(m)) return undefined;
      const names = [...new Set([m.home.id, m.away.id].flatMap((id) => followers.get(id) ?? []))].map(nameOf);
      return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
    };
    const highlight = new Set([...myClubIds, ...(filters.has('friends') ? followers.keys() : [])]);
    return {
      live: (feed?.live ?? []).filter(keep),
      upcoming: (feed?.upcoming ?? []).filter(keep),
      recent: (feed?.recent ?? []).filter(keep),
      followedBy,
      highlight,
    };
  }, [clubFeed.data, filters, myClubIds, nameOf, user?.id]);

  if (!user) return null;
  const turfOf = (id: string | null) => directory.data?.turfs.find((t) => t.id === id);
  const rrfc = filters.has('rrfc');

  const needsVote = (polls.data ?? []).filter((p) => !p.closed && (!p.hasVoted || votedNow.has(p.id)));
  const onVoted = (updated: Poll) => {
    setVotedNow((s) => new Set(s).add(updated.id));
    polls.setData((list) => list?.map((p) => (p.id === updated.id ? updated : p)));
  };

  // Man of the Match votes for games you played in that are still open
  const motmToVote = (pastGames.data ?? []).filter((g) => g.motm?.open && (g.motm.canVote || motmVotedNow.has(g.id)));
  const onMotmVoted = (updated: Game) => {
    setMotmVotedNow((s) => new Set(s).add(updated.id));
    pastGames.setData((list) => list?.map((g) => (g.id === updated.id ? updated : g)));
  };

  const latestGame = pastGames.data?.[0];
  const comingUp = [...(rrfc ? (upcomingGames.data ?? []) : []).map(gameItem), ...clubs.upcoming.map(matchItem)].sort(
    (a, b) => a.at.localeCompare(b.at),
  );
  const results = [...(rrfc && latestGame ? [gameItem(latestGame)] : []), ...clubs.recent.map(matchItem)].sort(
    (a, b) => b.at.localeCompare(a.at),
  );

  const renderItem = (item: FeedItem) =>
    item.kind === 'game' ? (
      <FeedGameCard key={item.key} game={item.game} userId={user.id} nameOf={nameOf} turf={turfOf(item.game.turfId)} />
    ) : (
      <MatchRow
        key={item.key}
        match={item.match}
        highlight={clubs.highlight}
        followedBy={clubs.followedBy(item.match)}
      />
    );

  const taskCount = (tasks.data?.players.length ?? 0) + (tasks.data?.turfs.length ?? 0);
  const toggleTasks = () => {
    if (!showTasks && !localStorage.getItem(INTRO_KEY)) setIntroOpen(true);
    setShowTasks(!showTasks);
  };
  const reloadTasks = () => void tasks.reload();

  const clubsOn = scope !== null;
  const noClubs = filters.has('mine') && user.clubs.length === 0;
  const loading = upcomingGames.loading || pastGames.loading || (clubsOn && clubFeed.loading);
  const error = upcomingGames.error ?? pastGames.error ?? polls.error;

  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <FilterChip label="RRFC" icon={<SportsSoccerIcon />} on={rrfc} onClick={() => toggle('rrfc')} />
        <FilterChip label="My clubs" icon={<StarIcon />} on={filters.has('mine')} onClick={() => toggle('mine')} />
        <FilterChip
          label="Other clubs"
          icon={<GroupsIcon />}
          on={filters.has('friends')}
          onClick={() => toggle('friends')}
        />
        {admin && (
          <Badge badgeContent={taskCount} color="error" overlap="rectangular" sx={{ '& .MuiBadge-badge': { top: 4, right: 4 } }}>
            <Chip
              label="Tasks"
              icon={<TaskAltIcon />}
              onClick={toggleTasks}
              color="secondary"
              variant={showTasks ? 'filled' : 'outlined'}
              aria-pressed={showTasks}
              aria-label={`Tasks, ${taskCount} to do`}
            />
          </Badge>
        )}
      </Stack>

      {showTasks && (
        <Section title="Tasks">
          {tasks.error && <Alert severity="error">{tasks.error}</Alert>}
          {tasks.loading && !tasks.data && <CircularProgress size={24} />}
          {tasks.data && taskCount === 0 && <TasksEmpty />}
          {tasks.data?.players.map((t) => <PlayerTaskCard key={t.id} task={t} onDone={reloadTasks} />)}
          {tasks.data?.turfs.map((t) => (
            <TurfTaskCard
              key={t.id}
              task={t}
              onFill={() => setFillingTurf(directory.data?.turfs.find((x) => x.id === t.turfId) ?? null)}
              onSkip={() => void api.skipTask(t.id).then(reloadTasks, reloadTasks)}
            />
          ))}
          {tasks.data && tasks.data.waiting.length > 0 && <WaitingTasksCard tasks={tasks.data.waiting} onDone={reloadTasks} />}
        </Section>
      )}

      {error && <Alert severity="error">{error}</Alert>}
      {clubsOn && clubFeed.error && (
        <Alert severity="warning">Club fixtures couldn't load right now. {clubFeed.error}</Alert>
      )}
      {clubFeed.data && clubFeed.data.unavailable.length > 0 && (
        <Alert severity="info">Couldn't load {clubFeed.data.unavailable.join(', ')} right now.</Alert>
      )}

      {filters.size === 0 && (
        <Typography color="text.secondary">Everything's switched off. Turn on RRFC or clubs above.</Typography>
      )}

      {((rrfc && (needsVote.length > 0 || motmToVote.length > 0)) || noClubs) && (
        <Section title="Needs you">
          {rrfc &&
            motmToVote.map((g) => (
              <MotmVoteCard key={`motm${g.id}`} game={g} userId={user.id} nameOf={nameOf} onVoted={onMotmVoted} />
            ))}
          {rrfc && needsVote.map((p) => <PollCard key={p.id} poll={p} nameOf={nameOf} onUpdated={onVoted} />)}
          {noClubs && (
            <Card variant="outlined">
              <CardContent>
                <Typography variant="subtitle1">Follow your clubs</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  Pick up to 5 clubs from the big European leagues to see their fixtures and results here, cups and
                  Europe included.
                </Typography>
                <Button variant="contained" startIcon={<StarIcon />} onClick={() => setPickingClubs(true)}>
                  Pick clubs
                </Button>
              </CardContent>
            </Card>
          )}
        </Section>
      )}

      {clubs.live.length > 0 && (
        <Section title="Live now">
          {clubs.live.map((m) => (
            <MatchRow key={m.id} match={m} highlight={clubs.highlight} followedBy={clubs.followedBy(m)} />
          ))}
        </Section>
      )}

      {loading && <CircularProgress size={24} />}

      {!loading && filters.size > 0 && (
        <>
          <PagedSection title="Coming up" items={comingUp} render={renderItem} empty="Nothing scheduled yet." />
          <PagedSection title="Results" items={results} render={renderItem} empty="No recent results." />
        </>
      )}

      {introOpen && (
        <RatingPanelIntro
          count={tasks.data?.players.filter((t) => t.type === 'rate').length ?? 0}
          onClose={() => {
            localStorage.setItem(INTRO_KEY, '1');
            setIntroOpen(false);
          }}
        />
      )}
      {fillingTurf && (
        <DirectoryEntryDialog
          kind="turf"
          entry={fillingTurf}
          onClose={() => setFillingTurf(null)}
          onSaved={() => {
            setFillingTurf(null);
            void directory.reload();
            reloadTasks();
          }}
        />
      )}
      {pickingClubs && <ClubPickerDialog onClose={() => setPickingClubs(false)} onSaved={() => void clubFeed.reload()} />}
    </Stack>
  );
}

function FilterChip({ label, icon, on, onClick }: { label: string; icon: ReactElement; on: boolean; onClick: () => void }) {
  return (
    <Chip
      label={label}
      icon={icon}
      onClick={onClick}
      color={on ? 'primary' : 'default'}
      variant={on ? 'filled' : 'outlined'}
      aria-pressed={on}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1, lineHeight: 1.5 }}>
        {title}
      </Typography>
      <Stack spacing={1}>{children}</Stack>
    </Box>
  );
}

function PagedSection({
  title,
  items,
  render,
  empty,
}: {
  title: string;
  items: FeedItem[];
  render: (item: FeedItem) => ReactNode;
  empty: string;
}) {
  const [shown, setShown] = useState(FIRST_PAGE);
  const capped = items.slice(0, FEED_LIMIT);
  return (
    <Section title={title}>
      {capped.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          {empty}
        </Typography>
      )}
      {capped.slice(0, shown).map(render)}
      {capped.length > shown && (
        <Button onClick={() => setShown(FEED_LIMIT)} sx={{ alignSelf: 'flex-start' }}>
          Show {capped.length - shown} more
        </Button>
      )}
    </Section>
  );
}
