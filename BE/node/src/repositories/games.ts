import { GetCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { db, scanAll, tables } from '../db.js';
import { nowIso } from '../time.js';

export interface Game {
  id: string;
  date: string; // YYYY-MM-DD
  timeFrom: string; // HH:mm
  timeTo: string; // HH:mm
  /** Display name; copied from the turf when `turfId` is set */
  location: string;
  /** Directory turf this game was played at, if linked */
  turfId?: string;
  /** Set when the teams were picked with Rematch: the earlier game they repeat */
  rematchOf?: { gameId: string; date: string };
  players: string[];
  team1: string[]; // Blue
  team2: string[]; // White
  scoreTeam1?: number | null;
  scoreTeam2?: number | null;
  /** Goals recorded live, oldest first. The score follows them while the game is live. */
  goals?: Goal[];
  /** Set when someone presses Full time on the live screen */
  fullTimeAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: string;
  team: 'team1' | 'team2';
  /** Who scored; null when nobody picked a name */
  scorerId: string | null;
  at: string;
  /** Who recorded it */
  by: string;
}

type Outcome = 'wins' | 'losses' | 'draws';
type StatDelta = Record<Outcome, number>;

export async function findGameById(id: string): Promise<Game | undefined> {
  const res = await db.send(new GetCommand({ TableName: tables.games, Key: { id } }));
  return res.Item as Game | undefined;
}

export const listGames = (): Promise<Game[]> => scanAll<Game>(tables.games);

export const hasScore = (g: Game | undefined): g is Game & { scoreTeam1: number; scoreTeam2: number } =>
  g != null && g.scoreTeam1 != null && g.scoreTeam2 != null;

function outcomesOf(game: Game | undefined): Map<string, Outcome> {
  const result = new Map<string, Outcome>();
  if (!hasScore(game)) return result;
  const [team1Outcome, team2Outcome]: Outcome[] =
    game.scoreTeam1 > game.scoreTeam2
      ? ['wins', 'losses']
      : game.scoreTeam1 < game.scoreTeam2
        ? ['losses', 'wins']
        : ['draws', 'draws'];
  game.team1.forEach((id) => result.set(id, team1Outcome));
  game.team2.forEach((id) => result.set(id, team2Outcome));
  return result;
}

/** Per-user change in wins/losses/draws when a game goes from `previous` to `next` (undefined = deleted). */
function statDeltas(previous: Game | undefined, next: Game | undefined): Map<string, StatDelta> {
  const deltas = new Map<string, StatDelta>();
  const bump = (userId: string, outcome: Outcome, by: number) => {
    const delta = deltas.get(userId) ?? { wins: 0, losses: 0, draws: 0 };
    delta[outcome] += by;
    deltas.set(userId, delta);
  };
  outcomesOf(previous).forEach((outcome, userId) => bump(userId, outcome, -1));
  outcomesOf(next).forEach((outcome, userId) => bump(userId, outcome, 1));
  for (const [userId, d] of deltas) {
    if (d.wins === 0 && d.losses === 0 && d.draws === 0) deltas.delete(userId);
  }
  return deltas;
}

/**
 * Saves the game and adjusts player stats in one transaction.
 * When `previous` is given, the write only succeeds if the game was not modified in the meantime.
 */
export async function saveGameWithStats(game: Game, previous?: Game): Promise<void> {
  const gameWrite = {
    Put: {
      TableName: tables.games,
      Item: game,
      ...(previous
        ? { ConditionExpression: 'updatedAt = :previousUpdatedAt', ExpressionAttributeValues: { ':previousUpdatedAt': previous.updatedAt } }
        : { ConditionExpression: 'attribute_not_exists(id)' }),
    },
  };

  await db.send(new TransactWriteCommand({ TransactItems: [gameWrite, ...statWrites(previous, game)] }));
}

/**
 * Deletes the game and takes its result off player stats in one transaction.
 * Only succeeds if the game was not modified since it was read.
 */
export async function deleteGameWithStats(game: Game): Promise<void> {
  const gameDelete = {
    Delete: {
      TableName: tables.games,
      Key: { id: game.id },
      ConditionExpression: 'updatedAt = :previousUpdatedAt',
      ExpressionAttributeValues: { ':previousUpdatedAt': game.updatedAt },
    },
  };
  await db.send(new TransactWriteCommand({ TransactItems: [gameDelete, ...statWrites(game, undefined)] }));
}

function statWrites(previous: Game | undefined, next: Game | undefined) {
  return [...statDeltas(previous, next)].map(([userId, d]) => ({
    Update: {
      TableName: tables.users,
      Key: { id: userId },
      UpdateExpression: 'ADD wins :wins, losses :losses, draws :draws',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':wins': d.wins, ':losses': d.losses, ':draws': d.draws },
    },
  }));
}

/** Links an existing game to a turf without touching teams, score or stats. */
export async function setGameTurf(gameId: string, turfId: string, location: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.games,
      Key: { id: gameId },
      UpdateExpression: 'SET turfId = :turfId, #location = :location, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeNames: { '#location': 'location' },
      ExpressionAttributeValues: { ':turfId': turfId, ':location': location, ':now': nowIso() },
    }),
  );
}

export const toGameDto = (g: Game) => ({
  id: g.id,
  date: g.date,
  timeFrom: g.timeFrom,
  timeTo: g.timeTo,
  location: g.location,
  turfId: g.turfId ?? null,
  rematchOf: g.rematchOf ?? null,
  players: g.players,
  team1: g.team1,
  team2: g.team2,
  score: hasScore(g) ? { team1: g.scoreTeam1, team2: g.scoreTeam2 } : null,
  goals: (g.goals ?? []).map(({ id, team, scorerId, at }) => ({ id, team, scorerId, at })),
  fullTime: Boolean(g.fullTimeAt),
  createdBy: g.createdBy,
  createdAt: g.createdAt,
  updatedAt: g.updatedAt,
});
