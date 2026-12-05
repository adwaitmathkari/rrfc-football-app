import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { currentUser, requireAdmin } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { type Game, findGameById, listGames, saveGameWithStats, toGameDto } from '../repositories/games.js';
import { findEntryById } from '../repositories/directory.js';
import {
  MOTM_LATEST_START_MS,
  MOTM_OPEN_MS,
  type MotmVote,
  castMotmVote,
  findMotmVote,
  listMotmVotes,
  openMotmVote,
  toMotmDto,
} from '../repositories/motm.js';
import { findUsersByIds } from '../repositories/users.js';
import { gameEndsAt, nowIso } from '../time.js';
import { type GameInput, gameSchema, motmVoteSchema } from '../validation.js';

export const gamesRouter = Router();

const startKey = (g: Game) => `${g.date}T${g.timeFrom}`;

/** The game plus its Man of the Match vote, as this user sees it (null if there's no vote). */
const withMotm = (g: Game, vote: MotmVote | undefined, userId: string) => ({
  ...toGameDto(g),
  motm: vote ? toMotmDto(vote, userId) : null,
});

/**
 * When a game first gets a score, open a 24-hour Man of the Match vote for its squad.
 * Skipped for scores entered long after the game (e.g. old games added later).
 * A failure here doesn't undo the saved game; the vote just doesn't open.
 */
async function maybeOpenMotm(game: Game, previous?: Game): Promise<void> {
  const scored = (g?: Game) => g?.scoreTeam1 != null && g?.scoreTeam2 != null;
  if (!scored(game) || scored(previous)) return;
  const now = new Date();
  if (now.getTime() - gameEndsAt(game.date, game.timeTo).getTime() > MOTM_LATEST_START_MS) return;
  const squad = await findUsersByIds(game.players);
  const candidates = [...game.team1, ...game.team2];
  await openMotmVote({
    gameId: game.id,
    candidates,
    electorate: squad.filter((u) => !u.guest && u.status === 'active').map((u) => u.id),
    voterIds: [],
    counts: Object.fromEntries(candidates.map((id) => [id, 0])),
    opensAt: now.toISOString(),
    closesAt: new Date(now.getTime() + MOTM_OPEN_MS).toISOString(),
  }).catch((err) => console.error('Could not open the MOTM vote for game', game.id, err));
}

gamesRouter.get('/', async (req, res) => {
  const status = req.query.status;
  const now = new Date();
  const [games, votes] = await Promise.all([listGames(), listMotmVotes()]);
  const voteOf = new Map(votes.map((v) => [v.gameId, v]));
  const userId = currentUser(req).userId;
  const upcoming = games.filter((g) => gameEndsAt(g.date, g.timeTo) > now);
  const past = games.filter((g) => gameEndsAt(g.date, g.timeTo) <= now);
  upcoming.sort((a, b) => startKey(a).localeCompare(startKey(b)));
  past.sort((a, b) => startKey(b).localeCompare(startKey(a)));
  const result = status === 'upcoming' ? upcoming : status === 'past' ? past : [...upcoming, ...past];
  res.json(result.map((g) => withMotm(g, voteOf.get(g.id), userId)));
});

gamesRouter.get('/:id', async (req, res) => {
  const [game, vote] = await Promise.all([findGameById(req.params.id), findMotmVote(req.params.id)]);
  if (!game) throw new HttpError(404, 'Game not found');
  res.json(withMotm(game, vote, currentUser(req).userId));
});

async function buildGame(input: GameInput, base: Pick<Game, 'id' | 'createdBy' | 'createdAt'>): Promise<Game> {
  const { players } = input;
  const found = await findUsersByIds(players);
  if (found.length !== players.length) throw new HttpError(400, 'One or more players do not exist');
  let location = input.location;
  if (input.turfId) {
    const turf = await findEntryById(input.turfId);
    if (turf?.kind !== 'turf') throw new HttpError(400, 'Turf not found');
    location = turf.name;
  }
  return {
    ...base,
    date: input.date,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    location,
    ...(input.turfId && { turfId: input.turfId }),
    players,
    team1: input.team1,
    team2: input.team2,
    scoreTeam1: input.score?.team1,
    scoreTeam2: input.score?.team2,
    updatedAt: nowIso(),
  };
}

function rethrowConflict(err: unknown): never {
  if ((err as Error).name === 'TransactionCanceledException') {
    throw new HttpError(409, 'The game was changed by someone else. Reload and try again.');
  }
  throw err;
}

gamesRouter.post('/', requireAdmin, async (req, res) => {
  const input = gameSchema.parse(req.body);
  const game = await buildGame(input, { id: randomUUID(), createdBy: currentUser(req).userId, createdAt: nowIso() });
  await saveGameWithStats(game).catch(rethrowConflict);
  await maybeOpenMotm(game);
  res.status(201).json(withMotm(game, await findMotmVote(game.id), currentUser(req).userId));
});

gamesRouter.put('/:id', requireAdmin, async (req, res) => {
  const input = gameSchema.parse(req.body);
  const previous = await findGameById(String(req.params.id));
  if (!previous) throw new HttpError(404, 'Game not found');
  const game = await buildGame(input, {
    id: previous.id,
    createdBy: previous.createdBy,
    createdAt: previous.createdAt,
  });
  await saveGameWithStats(game, previous).catch(rethrowConflict);
  await maybeOpenMotm(game, previous);
  res.json(withMotm(game, await findMotmVote(game.id), currentUser(req).userId));
});

/** Anonymous Man of the Match vote: squad members only, one vote each, not for yourself, within 24 hours. */
gamesRouter.post('/:id/motm', async (req, res) => {
  const gameId = String(req.params.id);
  const { playerId } = motmVoteSchema.parse(req.body);
  const userId = currentUser(req).userId;
  const vote = await findMotmVote(gameId);
  if (!vote) throw new HttpError(404, 'There is no Man of the Match vote for this game');
  if (playerId === userId) throw new HttpError(400, "You can't vote for yourself");
  if (!vote.electorate.includes(userId)) throw new HttpError(403, 'Only players from this game can vote');
  if (!vote.candidates.includes(playerId)) throw new HttpError(400, "That player wasn't in this game");
  if (vote.voterIds.includes(userId)) throw new HttpError(409, 'You have already voted');
  const now = new Date();
  if (now.toISOString() >= vote.closesAt) throw new HttpError(409, 'Voting has closed');
  await castMotmVote(gameId, userId, playerId, now.toISOString()).catch((err: Error) => {
    if (err.name === 'ConditionalCheckFailedException') throw new HttpError(409, 'You have already voted, or voting has closed');
    throw err;
  });
  const [game, updated] = await Promise.all([findGameById(gameId), findMotmVote(gameId)]);
  if (!game) throw new HttpError(404, 'Game not found');
  res.json(withMotm(game, updated, userId));
});
