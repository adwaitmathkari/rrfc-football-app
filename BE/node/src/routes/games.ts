import { randomUUID } from 'node:crypto';
import { type Request, Router } from 'express';
import { currentUser, isAdminRole, requireAdmin } from '../auth/middleware.js';
import { checkIdParam, HttpError } from '../errors.js';
import { type Game, type Goal, deleteGameWithStats, findGameById, hasScore, listGames, saveGameWithStats, toGameDto } from '../repositories/games.js';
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
import { type User, findUsersByIds } from '../repositories/users.js';
import { gameEndsAt, gameStartsAt, nowIso } from '../time.js';
import { type GameInput, MAX_GOALS, fullTimeSchema, gameSchema, goalSchema, motmVoteSchema } from '../validation.js';

export const gamesRouter = Router();
gamesRouter.param('id', checkIdParam);

const startKey = (g: Game) => `${g.date}T${g.timeFrom}`;

/** The game plus its Man of the Match vote, as this user sees it (null if there's no vote). */
const withMotm = (g: Game, vote: MotmVote | undefined, userId: string) => ({
  ...toGameDto(g),
  motm: vote ? toMotmDto(vote, userId) : null,
});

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
  const [games, votes] = await Promise.all([listGames(), status === 'upcoming' ? [] : listMotmVotes()]);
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

async function buildGame(
  input: GameInput,
  base: Pick<Game, 'id' | 'createdBy' | 'createdAt'>,
  previous?: Game,
): Promise<{ game: Game; squad: User[] }> {
  if (input.score && gameStartsAt(input.date, input.timeFrom) > new Date()) {
    throw new HttpError(400, 'A score can only be entered once the game has started');
  }
  const goals = previous?.goals ?? [];
  if (goals.length > 0) {
    // The score of a game scored live comes from its goals; changing it here would be undone by the next goal
    const fromGoals = { team1: goals.filter((g) => g.team === 'team1').length, team2: goals.filter((g) => g.team === 'team2').length };
    if (input.score?.team1 !== fromGoals.team1 || input.score?.team2 !== fromGoals.team2) {
      throw new HttpError(400, "This game's score comes from the goals in Live scoring. Add or undo goals there to change it.");
    }
    if (gameStartsAt(input.date, input.timeFrom) > new Date()) {
      throw new HttpError(400, 'This game has goals recorded, so it can’t move to a later start. Undo the goals first.');
    }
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
    scoreTeam1: input.score?.team1,
    scoreTeam2: input.score?.team2,
    ...(previous?.goals && { goals: previous.goals }),
    ...(previous?.fullTimeAt && { fullTimeAt: previous.fullTimeAt }),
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
  res.status(201).json(withMotm(game, await syncMotm(game, squad, undefined), currentUser(req).userId));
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
  res.json(withMotm(game, await syncMotm(game, squad, existing, previous), currentUser(req).userId));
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
  res.json(withMotm(game, updated, userId));
});

// --- Live scoring ---

/** Two phones tapping at once: the loser re-reads the game and tries again, up to this many times. */
const LIVE_RETRIES = 6;

/** Score from the recorded goals. Null (no score yet) when there are none, unless the game is at full time. */
function scoreFromGoals(goals: Goal[], fullTime: boolean): Pick<Game, 'scoreTeam1' | 'scoreTeam2'> {
  if (goals.length === 0 && !fullTime) return { scoreTeam1: undefined, scoreTeam2: undefined };
  return {
    scoreTeam1: goals.filter((g) => g.team === 'team1').length,
    scoreTeam2: goals.filter((g) => g.team === 'team2').length,
  };
}

/**
 * Applies a live change to a game (admins only, from kick-off), saves the game and stats together,
 * and retries a couple of times when two phones tap at the same moment.
 */
async function changeLive(req: Request, change: (game: Game, userId: string) => Game, { atFullTime = false } = {}) {
  const { userId, role } = currentUser(req);
  if (!isAdminRole(role)) throw new HttpError(403, 'Only admins can record goals');
  const id = String(req.params.id);
  for (let attempt = 0; ; attempt++) {
    const [previous, existing] = await Promise.all([findGameById(id), findMotmVote(id)]);
    if (!previous) throw new HttpError(404, 'Game not found');
    const now = Date.now();
    if (gameStartsAt(previous.date, previous.timeFrom).getTime() > now) {
      throw new HttpError(409, 'Live scoring starts at kick-off');
    }
    if (previous.fullTimeAt && !atFullTime) throw new HttpError(409, 'Full time has been called. Reopen scoring first.');
    if (previous.team1.length + previous.team2.length !== previous.players.length) {
      throw new HttpError(409, 'Pick the teams before scoring');
    }
    const next = change(previous, userId);
    const game: Game = { ...next, ...scoreFromGoals(next.goals ?? [], Boolean(next.fullTimeAt)), updatedAt: nowIso() };
    try {
      await saveGameWithStats(game, previous);
    } catch (err) {
      if ((err as Error).name === 'TransactionCanceledException' && attempt < LIVE_RETRIES) {
        await new Promise((r) => setTimeout(r, 20 + Math.random() * 80 * (attempt + 1)));
        continue;
      }
      rethrowConflict(err);
    }
    // All goals undone before full time: the game has no score again, so drop its vote if nobody has voted yet
    if (!hasScore(game) && existing && existing.voterIds.length === 0) {
      await deleteMotmVote(game.id).catch((err) => console.error('Could not delete the MOTM vote for game', game.id, err));
      return withMotm(game, undefined, userId);
    }
    const squad = await findUsersByIds(game.players);
    return withMotm(game, await syncMotm(game, squad, existing, previous), userId);
  }
}

/** Records a goal for Blue (team1) or White (team2), with the scorer if known. */
gamesRouter.post('/:id/goals', async (req, res) => {
  const { team, scorerId } = goalSchema.parse(req.body);
  res.status(201).json(
    await changeLive(req, (game, userId) => {
      if (scorerId && !game[team].includes(scorerId)) throw new HttpError(400, "That player isn't on this team");
      const goals = game.goals ?? [];
      if (goals.length >= MAX_GOALS) throw new HttpError(400, `A game can have at most ${MAX_GOALS} goals`);
      return { ...game, goals: [...goals, { id: randomUUID(), team, scorerId, at: nowIso(), by: userId }] };
    }),
  );
});

/** Takes a goal back off (a mistap, or a goal that was ruled out). */
gamesRouter.delete('/:id/goals/:goalId', async (req, res) => {
  const goalId = String(req.params.goalId);
  res.json(
    await changeLive(req, (game) => {
      const goals = game.goals ?? [];
      if (!goals.some((g) => g.id === goalId)) throw new HttpError(404, 'Goal not found');
      return { ...game, goals: goals.filter((g) => g.id !== goalId) };
    }),
  );
});

/** Full time: the score stands as recorded (0–0 if nobody scored). Undo with `{ "fullTime": false }`. */
gamesRouter.post('/:id/full-time', async (req, res) => {
  const { fullTime } = fullTimeSchema.parse(req.body ?? {});
  res.json(
    await changeLive(req, (game) => {
      const { fullTimeAt: _drop, ...rest } = game;
      return fullTime ? { ...rest, fullTimeAt: game.fullTimeAt ?? nowIso() } : rest;
    }, { atFullTime: true }),
  );
});
