import { Router } from 'express';
import { currentUser, isAdminRole, requireAdmin, requireSuperAdmin } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { listEntries } from '../repositories/directory.js';
import { listGames } from '../repositories/games.js';
import { listTasks } from '../repositories/tasks.js';
import { addSkippedTask, displayName, findUserById, listUsers, type User } from '../repositories/users.js';
import { getFeatures } from '../me.js';
import { computeRatings } from '../ratings.js';
import { closeAllTasks, closeTask, keepTask, openRateTasks, rateTask, skipTask, tidyTasks } from '../tasks.js';
import { taskRatingSchema } from '../validation.js';

/** Turf details an admin is asked to fill in when any are missing. */
const TURF_FIELDS = [
  ['upiId', 'UPI ID'],
  ['mapsUrl', 'maps link'],
  ['phone', 'booking number'],
  ['price', 'price'],
] as const;

const nameIn = (users: User[]) => (id: string) => {
  const user = users.find((u) => u.id === id);
  return user ? displayName(user) : 'Someone';
};

/** Admin to-dos shown on the Admin tab. */
export const tasksRouter = Router();
tasksRouter.use(requireAdmin);

tasksRouter.get('/', async (req, res) => {
  const me = currentUser(req).userId;
  await tidyTasks();
  const [tasks, users, games, entries, self, can] = await Promise.all([
    listTasks(),
    listUsers(),
    listGames(),
    listEntries(),
    findUserById(me),
    getFeatures(currentUser(req).role),
  ]);
  const ratings = computeRatings(users, games);
  const nameOf = nameIn(users);

  const playerTasks = tasks
    .filter((t) => t.status === 'open' && t.assignees.includes(me))
    // A player removed since the task was made: nothing to rate
    .filter((t) => users.find((u) => u.id === t.playerId)?.status === 'active')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((t) => {
      const player = users.find((u) => u.id === t.playerId);
      const r = ratings.get(t.playerId);
      // Ratings can be closed to admins; they can still give one
      const seen = can.othersRating ? r : undefined;
      return {
        id: t.id,
        type: t.type,
        reason: t.reason,
        dueAt: t.dueAt,
        player: {
          id: t.playerId,
          name: player ? displayName(player) : 'Player',
          guest: player?.guest ?? false,
          positions: player?.positions ?? [],
          games: r?.games ?? 0,
          last5: r?.last5 ?? [],
          base: seen?.base ?? null,
          fromResults: seen?.fromResults ?? 0,
          form: seen?.form ?? 0,
          rating: seen?.rating ?? null,
        },
        // Not anonymous to admins: who was asked, and what those who answered gave
        asked: [
          ...t.answers.map((a) => ({ name: a.adminId === me ? 'You' : nameOf(a.adminId), answered: true, rating: can.othersRating ? a.rating : null })),
          ...t.assignees.map((id) => ({ name: id === me ? 'You' : nameOf(id), answered: false, rating: null })),
        ],
      };
    });

  const skipped = new Set(self?.skippedTasks ?? []);
  const turfTasks = entries
    .filter((e) => e.kind === 'turf' && !skipped.has(`turf:${e.id}`))
    .map((e) => ({ turf: e, missing: TURF_FIELDS.filter(([key]) => !e[key]?.trim()).map(([, label]) => label) }))
    .filter((t) => t.missing.length > 0)
    .map(({ turf, missing }) => ({ id: `turf:${turf.id}`, type: 'turf' as const, turfId: turf.id, name: turf.name, missing }));

  // Super admin only: every player still collecting ratings, including ones they've already rated
  const waiting =
    currentUser(req).role !== 'superadmin'
      ? []
      : openRateTasks(tasks, users)
          .map((t) => ({
            id: t.id,
            name: nameOf(t.playerId),
            rated: t.answers.length,
            asked: t.answers.length + t.assignees.length,
            dueAt: t.dueAt,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));

  res.json({ players: playerTasks, turfs: turfTasks, waiting });
});

tasksRouter.post('/close-all', requireSuperAdmin, async (req, res) => {
  res.json(await closeAllTasks(currentUser(req).userId));
});

tasksRouter.post('/:id/close', requireSuperAdmin, async (req, res) => {
  await closeTask(String(req.params.id), currentUser(req).userId);
  res.status(204).end();
});

tasksRouter.post('/:id/rate', async (req, res) => {
  const { rating } = taskRatingSchema.parse(req.body);
  await rateTask(String(req.params.id), currentUser(req).userId, rating);
  res.status(204).end();
});

tasksRouter.post('/:id/skip', async (req, res) => {
  const id = String(req.params.id);
  const me = currentUser(req).userId;
  if (id.startsWith('turf:')) {
    // Turf tasks are shared by all admins; skipping hides it for you only
    if (!/^turf:[\w-]{1,64}$/.test(id)) throw new HttpError(400, 'Unknown task');
    await addSkippedTask(me, id);
  } else {
    await skipTask(id, me);
  }
  res.status(204).end();
});

tasksRouter.post('/:id/keep', async (req, res) => {
  await keepTask(String(req.params.id), currentUser(req).userId);
  res.status(204).end();
});

/** Ratings and form: your own and everyone else's are separate settings. Admins also see who rated. */
export const ratingsRouter = Router();

ratingsRouter.get('/', async (req, res) => {
  const { userId, role } = currentUser(req);
  const [users, games, can] = await Promise.all([listUsers(), listGames(), getFeatures(role)]);
  const ratings = computeRatings(users, games);
  const admin = isAdminRole(role);
  const nameOf = nameIn(users);
  res.json(
    Object.fromEntries(
      users
        .filter((u) => u.status !== 'deleted' && (u.id === userId ? can.ownRating : can.othersRating))
        .map((u) => {
          const r = ratings.get(u.id)!;
          return [
            u.id,
            {
              base: r.base,
              fromResults: r.fromResults,
              form: r.form,
              rating: r.rating,
              ...(admin && { ratedBy: (u.ratingVotes ?? []).map((v) => ({ name: nameOf(v.adminId), rating: v.rating })) }),
            },
          ];
        }),
    ),
  );
});
