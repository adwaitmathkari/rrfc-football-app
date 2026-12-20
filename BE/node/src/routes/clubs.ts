import { Router } from 'express';
import { currentUser } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { type Match, LEAGUES, clubCatalog, clubSchedule } from '../football/espn.js';
import { toMeDto } from '../me.js';
import { findUserById, listUsers, updateClubs } from '../repositories/users.js';
import { clubFeedSchema, clubIdsSchema } from '../validation.js';

export const clubsRouter = Router();

const RECENT_DAYS = 30;
const UPCOMING_DAYS = 14;
const MAX_MATCHES = 40;
// Clubs fetched at a time (each is two ESPN requests), to stay polite and within the Lambda timeout
const CLUB_CONCURRENCY = 3;
const DAY_MS = 24 * 60 * 60_000;
// Stop starting ESPN requests after this, so the feed answers well inside the 15 s Lambda timeout
const FEED_BUDGET_MS = 7_000;

async function catalogOr503() {
  try {
    return await clubCatalog();
  } catch (err) {
    console.error(err);
    throw new HttpError(503, 'Club list is unavailable right now. Try again in a bit.');
  }
}

/** Every club that can be followed, with its league. */
clubsRouter.get('/', async (_req, res) => {
  res.json({ leagues: LEAGUES.map((l) => l.name), clubs: await catalogOr503() });
});

/** Replace the clubs the current user follows. */
clubsRouter.put('/mine', async (req, res) => {
  const { clubIds } = clubIdsSchema.parse(req.body);
  const catalog = clubIds.length > 0 ? await catalogOr503() : [];
  const clubs = clubIds.map((id) => {
    const club = catalog.find((c) => c.id === id);
    if (!club) throw new HttpError(400, `Unknown club ${id}`);
    return { id: club.id, name: club.name };
  });
  res.json(await toMeDto(await updateClubs(currentUser(req).userId, clubs)));
});

/** Runs `fn` over `items`, at most `limit` at a time. */
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Fixtures and recent results for the current user's clubs (scope=mine) or for every club
 * anyone in the group follows (scope=group), with who follows each club.
 */
clubsRouter.get('/feed', async (req, res) => {
  const { scope } = clubFeedSchema.parse(req.query);
  const followers = new Map<string, { id: string; name: string; followers: string[] }>();
  const users =
    scope === 'group'
      ? (await listUsers()).filter((u) => u.status === 'active')
      : [await findUserById(currentUser(req).userId)].filter((u) => u !== undefined);
  for (const user of users) {
    for (const club of user.clubs ?? []) {
      const entry = followers.get(club.id) ?? { id: club.id, name: club.name, followers: [] };
      entry.followers.push(user.id);
      followers.set(club.id, entry);
    }
  }
  const clubs = [...followers.values()].sort(
    (a, b) => b.followers.length - a.followers.length || a.name.localeCompare(b.name),
  );

  const deadline = Date.now() + FEED_BUDGET_MS;
  const schedules = await mapLimited(clubs, CLUB_CONCURRENCY, (c) => {
    if (Date.now() > deadline) throw new Error(`Feed time budget used up before ${c.name}`);
    return clubSchedule(c.id);
  });
  const unavailable: string[] = [];
  const matches = new Map<string, Match>();
  schedules.forEach((s, i) => {
    if (s.status === 'rejected') {
      console.error(s.reason);
      unavailable.push(clubs[i].name);
    } else {
      // A derby between two followed clubs appears in both schedules; keep it once
      for (const m of s.value) matches.set(m.id, m);
    }
  });

  const now = Date.now();
  const all = [...matches.values()];
  const live = all.filter((m) => m.state === 'in');
  const upcoming = all
    .filter((m) => m.state === 'pre' && Date.parse(m.date) < now + UPCOMING_DAYS * DAY_MS)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_MATCHES);
  const recent = all
    .filter((m) => m.state === 'post' && Date.parse(m.date) > now - RECENT_DAYS * DAY_MS)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_MATCHES);
  res.json({ clubs, live, upcoming, recent, unavailable });
});
