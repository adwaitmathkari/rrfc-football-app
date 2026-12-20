import { randomUUID } from 'node:crypto';
import { type Request, Router } from 'express';
import { currentUser, isAdminRole, requireAdmin } from '../auth/middleware.js';
import { checkIdParam, HttpError } from '../errors.js';
import { type Game, deleteGameWithStats, findGameById, hasScore, listGames, saveGameWithStats, toGameDto } from '../repositories/games.js';
import { findEntryById } from '../repositories/directory.js';
import {
  MOTM_LATEST_START_MS,
  MOTM_OPEN_MS,
  type MotmVote,
  castMotmVote,
  deleteMotmVote,
  findMotmVote,
  listMotmVotes,
  openMotmVote,
  toMotmDto,
  updateMotmVoters,
} from '../repositories/motm.js';
import { getSettings } from '../repositories/settings.js';
import { type User, findUsersByIds, listUsers } from '../repositories/users.js';
import { getFeatures, requireFeature } from '../me.js';
import { computeRatings } from '../ratings.js';
import { placeNewcomers, suggestTeams } from '../teams.js';
import { gameEndsAt, gameStartsAt, nowIso } from '../time.js';
import { type GameInput, gameSchema, motmVoteSchema, onDifferentTeams, suggestTeamsSchema } from '../validation.js';
import { checkReturning } from '../tasks.js';

export const gamesRouter = Router();
gamesRouter.param('id', checkIdParam);

const startKey = (g: Game) => `${g.date}T${g.timeFrom}`;

/** Games plus their Man of the Match vote, as this user sees it (null if there's no vote). */
async function motmView(req: Request) {
  const { userId, role } = currentUser(req);
  const { motmResults } = await getFeatures(role);
  return (g: Game, vote: MotmVote | undefined) => ({
    ...toGameDto(g),
    motm: vote ? { ...toMotmDto(vote, userId), ...(!motmResults && { results: null, winners: [] }) } : null,
  });
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/**
 * Keeps the game's Man of the Match vote in step with the game, and returns it (undefined if none).
 * - When a game first gets a score (within 3 days of the game), opens a vote for its squad. It opens
 *   when the game ends (straight away if it already has) and stays open 24 hours.
 * - If the squad or teams change before the vote closes, updates who can vote and be voted for.
 * A failure here doesn't undo the saved game; the vote just doesn't open or update.
 */
async function syncMotm(game: Game, squad: User[], existing: MotmVote | undefined, previous?: Game): Promise<MotmVote | undefined> {
  try {
    const now = new Date();
    const candidates = [...game.team1, ...game.team2];
    const electorate = squad.filter((u) => !u.guest && u.status === 'active').map((u) => u.id);
    if (existing) {
      if (now.toISOString() >= existing.closesAt) return existing;
      if (sameIds(candidates, existing.candidates) && sameIds(electorate, existing.electorate)) return existing;
      return await updateMotmVoters(existing, candidates, electorate, now.toISOString());
    }
    if (!hasScore(game) || hasScore(previous)) return undefined;
    const end = gameEndsAt(game.date, game.timeTo).getTime();
    if (now.getTime() - end > MOTM_LATEST_START_MS) return undefined;
    const opensAt = Math.max(now.getTime(), end);
    return await openMotmVote({
      gameId: game.id,
      candidates,
      electorate,
      voterIds: [],
      counts: Object.fromEntries(candidates.map((id) => [id, 0])),
      opensAt: new Date(opensAt).toISOString(),
      closesAt: new Date(opensAt + MOTM_OPEN_MS).toISOString(),
    }) ?? (await findMotmVote(game.id));
  } catch (err) {
    console.error('Could not open or update the MOTM vote for game', game.id, err);
    return existing;
  }
}

gamesRouter.get('/', async (req, res) => {
  const status = req.query.status;
  const now = new Date();
  // Upcoming games can't have a vote yet, so skip reading the votes for them
  const [games, votes, view] = await Promise.all([listGames(), status === 'upcoming' ? [] : listMotmVotes(), motmView(req)]);
  const voteOf = new Map(votes.map((v) => [v.gameId, v]));
  const upcoming = games.filter((g) => gameEndsAt(g.date, g.timeTo) > now);
  const past = games.filter((g) => gameEndsAt(g.date, g.timeTo) <= now);
  upcoming.sort((a, b) => startKey(a).localeCompare(startKey(b)));
  past.sort((a, b) => startKey(b).localeCompare(startKey(a)));
  const result = status === 'upcoming' ? upcoming : status === 'past' ? past : [...upcoming, ...past];
  res.json(result.map((g) => view(g, voteOf.get(g.id))));
});

gamesRouter.get('/:id', async (req, res) => {
  const [game, vote, view] = await Promise.all([findGameById(req.params.id), findMotmVote(req.params.id), motmView(req)]);
  if (!game) throw new HttpError(404, 'Game not found');
  res.json(view(game, vote));
});

/** Saved half games when a client doesn't send them: drops players who left, and ends swaps now split over two teams. */
const keptHalf = (half: string[][], { players, team1, team2 }: GameInput): string[][] =>
  half
    .map((spot) => spot.filter((id) => players.includes(id)))
    .filter((spot) => spot.length > 0)
    .flatMap((spot) => (onDifferentTeams(spot, team1, team2) ? spot.map((id) => [id]) : [spot]));

async function buildGame(
  input: GameInput,
  base: Pick<Game, 'id' | 'createdBy' | 'createdAt'>,
  previous?: Game,
): Promise<{ game: Game; squad: User[] }> {
  if (input.score && gameStartsAt(input.date, input.timeFrom) > new Date()) {
    throw new HttpError(400, 'A score can only be entered once the game has started');
  }
  const { players } = input;
  const found = await findUsersByIds(players);
  if (found.length !== players.length) throw new HttpError(400, 'One or more players do not exist');
  let location = input.location;
  if (input.turfId) {
    const turf = await findEntryById(input.turfId);
    if (turf?.kind !== 'turf') throw new HttpError(400, 'Turf not found');
    location = turf.name;
  }
  let rematchOf = input.rematchOf === undefined ? previous?.rematchOf : undefined;
  if (input.rematchOf) {
    if (input.rematchOf === previous?.rematchOf?.gameId) rematchOf = previous.rematchOf;
    else {
      const earlier = input.rematchOf === base.id ? undefined : await findGameById(input.rematchOf);
      if (!earlier) throw new HttpError(400, 'The game this is a rematch of was not found');
      rematchOf = { gameId: earlier.id, date: earlier.date };
    }
  }
  const half = input.half ?? keptHalf(previous?.half ?? [], input);
  const game: Game = {
    ...base,
    date: input.date,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    location,
    ...(input.turfId && { turfId: input.turfId }),
    ...(rematchOf && { rematchOf }),
    players,
    team1: input.team1,
    team2: input.team2,
    ...(half.length > 0 && { half }),
    scoreTeam1: input.score?.team1,
    scoreTeam2: input.score?.team2,
    updatedAt: nowIso(),
  };
  return { game, squad: found };
}

function rethrowConflict(err: unknown): never {
  if ((err as Error).name === 'TransactionCanceledException') {
    throw new HttpError(409, 'The game was changed by someone else. Reload and try again.');
  }
  throw err;
}

gamesRouter.post('/', requireAdmin, async (req, res) => {
  const input = gameSchema.parse(req.body);
  const { game, squad } = await buildGame(input, { id: randomUUID(), createdBy: currentUser(req).userId, createdAt: nowIso() });
  await saveGameWithStats(game).catch(rethrowConflict);
  await checkReturning(game.players, game.date, game.id);
  res.status(201).json((await motmView(req))(game, await syncMotm(game, squad, undefined)));
});

gamesRouter.put('/:id', requireAdmin, async (req, res) => {
  const input = gameSchema.parse(req.body);
  const id = String(req.params.id);
  const [previous, existing] = await Promise.all([findGameById(id), findMotmVote(id)]);
  if (!previous) throw new HttpError(404, 'Game not found');
  if (input.updatedAt && input.updatedAt !== previous.updatedAt) {
    throw new HttpError(409, 'Someone else changed this game while you were editing. Reload and try again.');
  }
  const { game, squad } = await buildGame(input, {
    id: previous.id,
    createdBy: previous.createdBy,
    createdAt: previous.createdAt,
  }, previous);
  await saveGameWithStats(game, previous).catch(rethrowConflict);
  await checkReturning(game.players.filter((id) => !previous.players.includes(id)), game.date, game.id);
  res.json((await motmView(req))(game, await syncMotm(game, squad, existing, previous)));
});

/** Deletes a game (admins). Its result comes off everyone's stats and its Man of the Match vote goes too. */
gamesRouter.delete('/:id', requireAdmin, async (req, res) => {
  const game = await findGameById(String(req.params.id));
  if (!game) throw new HttpError(404, 'Game not found');
  await deleteGameWithStats(game).catch(async (err) => {
    // Two deletes at once: the second finds the game already gone
    if (!(await findGameById(game.id))) throw new HttpError(404, 'Game not found');
    rethrowConflict(err);
  });
  await deleteMotmVote(game.id).catch((err) => console.error('Could not delete the MOTM vote for game', game.id, err));
  res.status(204).end();
});

/**
 * Fair teams for a game's squad, by the group's settings. Nothing is saved. Worked out here and not in
 * the app, so ratings and stamina never have to be sent to someone who may not see them.
 */
gamesRouter.post('/:id/suggest-teams', async (req, res) => {
  const { role } = currentUser(req);
  const { keep, ...current } = suggestTeamsSchema.parse(req.body ?? {});
  // A rematch is for admins: trying out who goes where against fixed teams could give away ratings
  if (!keep) await requireFeature(role, 'suggestTeams');
  else if (!isAdminRole(role)) throw new HttpError(403, 'Admin access required');
  const [games, users, settings] = await Promise.all([listGames(), listUsers(), getSettings()]);
  const game = games.find((g) => g.id === String(req.params.id));
  if (!game) throw new HttpError(404, 'Game not found');
  if (hasScore(game)) throw new HttpError(400, 'This game has already been played');
  const input = { game, users, ratings: computeRatings(users, games), games, settings: settings.teams };
  if (!keep) {
    res.json(suggestTeams(input, current));
    return;
  }
  const placed = [...current.blue, ...current.white];
  if (new Set(placed).size !== placed.length) throw new HttpError(400, 'A player can only be on one team');
  if (game.players.filter((id) => !placed.includes(id)).length > 10) throw new HttpError(400, 'Too many players to place');
  res.json(placeNewcomers(input, current));
});

/** Anonymous Man of the Match vote: squad members only, one vote each, not for yourself, within 24 hours. */
gamesRouter.post('/:id/motm', async (req, res) => {
  const gameId = String(req.params.id);
  const { playerId } = motmVoteSchema.parse(req.body);
  const userId = currentUser(req).userId;
  const [game, vote] = await Promise.all([findGameById(gameId), findMotmVote(gameId)]);
  if (!game || !vote) throw new HttpError(404, 'There is no Man of the Match vote for this game');
  if (playerId === userId) throw new HttpError(400, "You can't vote for yourself");
  if (!vote.electorate.includes(userId)) throw new HttpError(403, 'Only players from this game can vote');
  if (!vote.candidates.includes(playerId)) throw new HttpError(400, "That player wasn't in this game");
  if (vote.voterIds.includes(userId)) throw new HttpError(409, 'You have already voted');
  const now = new Date().toISOString();
  if (now < vote.opensAt) throw new HttpError(409, 'Voting opens when the game ends');
  if (now >= vote.closesAt) throw new HttpError(409, 'Voting has closed');
  const updated = await castMotmVote(gameId, userId, playerId, now).catch((err: Error) => {
    if (err.name === 'ConditionalCheckFailedException') throw new HttpError(409, 'You have already voted, or voting has closed');
    throw err;
  });
  res.json((await motmView(req))(game, updated));
});
