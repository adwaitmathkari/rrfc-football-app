import { randomUUID } from 'node:crypto';
import { isAdminRole } from './auth/middleware.js';
import { HttpError } from './errors.js';
import { listGames } from './repositories/games.js';
import {
  type Task,
  type TaskReason,
  claimOnce,
  createTask,
  findTask,
  listTasks,
  saveTask,
} from './repositories/tasks.js';
import { type User, listUsers, setBaseRating, setRatingKept } from './repositories/users.js';
import { DEFAULT_RATING, computeRatings } from './ratings.js';
import { nowIso } from './time.js';

/** Admins have this long to answer; after that, whoever answered decides. */
const ANSWER_WITHIN_MS = 7 * 24 * 60 * 60 * 1000;
/** A rating under this gets a monthly check by one admin. */
export const CHECK_BELOW = 4;
/** A player back after this long gets rated again. */
export const RETURNING_AFTER_DAYS = 183;
const SAVE_RETRIES = 5;

const isPlayer = (u: User) => u.status === 'active';
const isAdmin = (u: User) => u.status === 'active' && !u.guest && isAdminRole(u.role);

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Picks admins at random, never the player themselves or anyone already asked. */
function pickAdmins(admins: User[], exclude: Set<string>, count: number): string[] {
  return shuffle(admins.filter((a) => !exclude.has(a.id)))
    .slice(0, count)
    .map((a) => a.id);
}

/** A rate task goes to every admin except the player being rated. */
const ratersFor = (admins: User[], playerId: string) => admins.filter((a) => a.id !== playerId).map((a) => a.id);

/** The same task, still waiting on every current admin who hasn't answered or skipped (admins come and go). */
function withCurrentAdmins(task: Task, admins: User[]): Task {
  const responded = new Set([...task.skipped, ...task.answers.map((a) => a.adminId)]);
  return { ...task, assignees: ratersFor(admins, task.playerId).filter((id) => !responded.has(id)) };
}

function newTask(type: Task['type'], reason: TaskReason, playerId: string, assignees: string[]): Task {
  const now = Date.now();
  return {
    id: randomUUID(),
    type,
    reason,
    playerId,
    assignees,
    answers: [],
    skipped: [],
    status: 'open',
    createdAt: new Date(now).toISOString(),
    dueAt: new Date(now + ANSWER_WITHIN_MS).toISOString(),
    version: 0,
  };
}

/** A rating task for one player (new or returning). Does nothing if one is already open. */
export async function requestRating(playerId: string, reason: TaskReason): Promise<void> {
  const [users, tasks] = await Promise.all([listUsers(), listTasks()]);
  if (tasks.some((t) => t.status === 'open' && t.type === 'rate' && t.playerId === playerId)) return;
  const assignees = ratersFor(users.filter(isAdmin), playerId);
  if (assignees.length === 0) return;
  await createTask(newTask('rate', reason, playerId, assignees));
}

/** Same, but never lets a failure break the request that triggered it (registering, saving a game). */
export const requestRatingQuietly = (playerId: string, reason: TaskReason) =>
  requestRating(playerId, reason).catch((err) => console.error('Could not create a rating task for', playerId, err));

/** First run: every active player without a base rating gets a rating task, sent to all admins. */
async function launchRatings(users: User[], tasks: Task[]): Promise<void> {
  if (!(await claimOnce('ratings-launch'))) return;
  const admins = users.filter(isAdmin);
  const open = new Set(tasks.filter((t) => t.status === 'open' && t.type === 'rate').map((t) => t.playerId));
  for (const player of users.filter((u) => isPlayer(u) && u.baseRating === undefined && !open.has(u.id))) {
    const assignees = ratersFor(admins, player.id);
    if (assignees.length > 0) await createTask(newTask('rate', 'launch', player.id, assignees));
  }
}

/** On the 1st of each month (first visit that month): one check per player rated under 4. */
async function monthlyCheck(users: User[], tasks: Task[]): Promise<void> {
  const month = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 7); // IST
  if (!(await claimOnce(`rating-check#${month}`))) return;
  const ratings = computeRatings(users, await listGames());
  const admins = users.filter(isAdmin);
  const open = new Set(tasks.filter((t) => t.status === 'open').map((t) => t.playerId));
  for (const player of users.filter(isPlayer)) {
    const r = ratings.get(player.id);
    if (!r || r.games === 0 || r.rating >= CHECK_BELOW || open.has(player.id)) continue;
    if (player.ratingKeptAt !== undefined && r.rating >= player.ratingKeptAt) continue; // kept, and no lower since
    const [admin] = pickAdmins(admins, new Set([player.id]), 1);
    if (admin) await createTask(newTask('check', 'low', player.id, [admin]));
  }
}

/**
 * Closes a rate task: the average of the ratings given. If nobody rated, a rated player keeps their base
 * (with what results have added to it) and an unrated one gets 6.
 */
async function finishRate(task: Task, player: User | undefined): Promise<void> {
  if (!player) return;
  const ratings = task.answers.map((a) => a.rating);
  if (ratings.length === 0 && player.baseRating !== undefined) return;
  const base = ratings.length > 0 ? ratings.reduce((s, r) => s + r, 0) / ratings.length : DEFAULT_RATING;
  await setBaseRating(player.id, Math.round(base * 100) / 100, task.answers.map(({ adminId, rating }) => ({ adminId, rating })));
}

/** Applies one admin's action to a task, saving and finishing it; retries if someone else saved first. */
async function act(taskId: string, change: (task: Task, admins: User[], users: User[]) => Task, after?: (task: Task, users: User[]) => Promise<void>) {
  for (let attempt = 0; ; attempt++) {
    const [task, users] = await Promise.all([findTask(taskId), listUsers()]);
    if (!task || task.status !== 'open') throw new HttpError(404, 'This task is already done');
    let next = change(task, users.filter(isAdmin), users);
    if (next.type === 'rate' && !next.closedBy) next = withCurrentAdmins(next, users.filter(isAdmin));
    const done = next.assignees.length === 0 || Date.now() > new Date(next.dueAt).getTime();
    if (done) next = { ...next, status: 'done', closedAt: nowIso() };
    if (!(await saveTask(next, task.version))) {
      if (attempt < SAVE_RETRIES) continue;
      throw new HttpError(409, 'Someone else just answered. Try again.');
    }
    if (done && next.type === 'rate') await finishRate(next, users.find((u) => u.id === next.playerId));
    if (after) await after(next, users);
    return next;
  }
}

function mustBeAsked(task: Task, adminId: string) {
  if (!task.assignees.includes(adminId)) throw new HttpError(403, "This task isn't yours");
}

export const rateTask = (taskId: string, adminId: string, rating: number) =>
  act(
    taskId,
    (task) => {
      mustBeAsked(task, adminId);
      return {
        ...task,
        assignees: task.type === 'check' ? [] : task.assignees.filter((id) => id !== adminId),
        answers: [...task.answers, { adminId, rating, at: nowIso() }],
      };
    },
    async (task) => {
      // A rating check sets the new base straight away
      if (task.type === 'check') await setBaseRating(task.playerId, rating, [{ adminId, rating }]);
    },
  );

export const skipTask = (taskId: string, adminId: string) =>
  act(taskId, (task, admins) => {
    mustBeAsked(task, adminId);
    const skipped = [...task.skipped, adminId];
    const assignees = task.assignees.filter((id) => id !== adminId);
    if (task.type === 'check') {
      // Pass it to one other admin, if anyone is left
      const [next] = pickAdmins(admins, new Set([task.playerId, ...skipped]), 1);
      return { ...task, skipped, assignees: next ? [next] : [] };
    }
    return { ...task, skipped, assignees };
  });

/** Rating check: "Keep as is". No new check until the rating drops below today's. */
export const keepTask = (taskId: string, adminId: string) =>
  act(
    taskId,
    (task) => {
      mustBeAsked(task, adminId);
      if (task.type !== 'check') throw new HttpError(400, 'Only a rating check can be kept as is');
      return { ...task, assignees: [] };
    },
    async (task, users) => {
      const rating = computeRatings(users, await listGames()).get(task.playerId)?.rating;
      if (rating !== undefined) await setRatingKept(task.playerId, rating);
    },
  );

/** Super admin: ends a rate task now, without waiting for everyone. Needs at least one rating to go on. */
export const closeTask = (taskId: string, superAdminId: string) =>
  act(taskId, (task) => {
    if (task.type !== 'rate') throw new HttpError(400, 'Only a rating task can be closed early');
    if (task.answers.length === 0) throw new HttpError(400, 'Nobody has rated this player yet');
    return { ...task, assignees: [], closedBy: superAdminId };
  });

/** Super admin: closes every open rate task that has a rating; the ones without stay open. */
export async function closeAllTasks(superAdminId: string): Promise<{ closed: number; leftOpen: number }> {
  const [users, tasks] = await Promise.all([listUsers(), listTasks()]);
  const open = openRateTasks(tasks, users);
  let closed = 0;
  for (const task of open.filter((t) => t.answers.length > 0)) {
    try {
      await closeTask(task.id, superAdminId);
      closed++;
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 404)) throw err; // 404: finished by itself meanwhile
    }
  }
  return { closed, leftOpen: open.filter((t) => t.answers.length === 0).length };
}

/** Rate tasks still collecting ratings, leaving out players removed since. */
export const openRateTasks = (tasks: Task[], users: User[]): Task[] => {
  const players = new Set(users.filter(isPlayer).map((u) => u.id));
  return tasks.filter((t) => t.status === 'open' && t.type === 'rate' && players.has(t.playerId));
};

/** Closes tasks past their 7 days, with whatever answers came in. */
async function closeOverdue(tasks: Task[], users: User[]): Promise<void> {
  const now = Date.now();
  for (const task of tasks.filter((t) => t.status === 'open' && new Date(t.dueAt).getTime() < now)) {
    const closed: Task = { ...task, status: 'done', closedAt: nowIso() };
    if ((await saveTask(closed, task.version)) && task.type === 'rate') {
      await finishRate(closed, users.find((u) => u.id === task.playerId));
    }
  }
}

/**
 * Open rate tasks follow the current admins: new admins are added, former ones dropped. Also moves tasks
 * made when only 3 admins were asked over to all admins.
 */
async function syncRaters(tasks: Task[], users: User[]): Promise<void> {
  const admins = users.filter(isAdmin);
  for (const task of tasks.filter((t) => t.status === 'open' && t.type === 'rate')) {
    const next = withCurrentAdmins(task, admins);
    const before = new Set(task.assignees);
    if (next.assignees.length === before.size && next.assignees.every((id) => before.has(id))) continue;
    const done = next.assignees.length === 0;
    const saved = await saveTask(done ? { ...next, status: 'done', closedAt: nowIso() } : next, task.version);
    if (saved && done) await finishRate(next, users.find((u) => u.id === task.playerId));
  }
}

/** Housekeeping that runs when an admin opens their tasks: overdue tasks, who's asked, launch, monthly check. */
export async function tidyTasks(): Promise<void> {
  let [users, tasks] = await Promise.all([listUsers(), listTasks()]);
  await closeOverdue(tasks, users);
  [users, tasks] = await Promise.all([listUsers(), listTasks()]);
  await syncRaters(tasks, users);
  [users, tasks] = await Promise.all([listUsers(), listTasks()]);
  await launchRatings(users, tasks);
  tasks = await listTasks();
  await monthlyCheck(users, tasks);
}

/** After a game is saved: players back after 6+ months get rated again. */
export async function checkReturning(squad: string[], gameDate: string, gameId: string): Promise<void> {
  try {
    const games = await listGames();
    const cutoff = new Date(`${gameDate}T00:00:00+05:30`).getTime() - RETURNING_AFTER_DAYS * 24 * 3600 * 1000;
    for (const playerId of squad) {
      const before = games.filter((g) => g.id !== gameId && g.date < gameDate && g.players.includes(playerId));
      if (before.length === 0) continue; // a first game: new players are rated when they're added
      const last = before.reduce((a, g) => (g.date > a ? g.date : a), '');
      if (new Date(`${last}T00:00:00+05:30`).getTime() < cutoff) await requestRatingQuietly(playerId, 'returning');
    }
  } catch (err) {
    console.error('Could not check for returning players', err);
  }
}
