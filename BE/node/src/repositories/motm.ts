import { DeleteCommand, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { db, scanAll, tables } from '../db.js';

/** How long a Man of the Match vote stays open after the score is saved. */
export const MOTM_OPEN_MS = 24 * 60 * 60_000;
/** Scores saved later than this after the game (e.g. old games entered afterwards) don't start a vote. */
export const MOTM_LATEST_START_MS = 3 * 24 * 60 * 60_000;

/**
 * One Man of the Match vote per game, keyed by game id.
 * Anonymous by design: `voterIds` records only *that* someone voted (one vote each);
 * `counts` records only how many votes each player got. Nothing links a voter to their pick.
 */
export interface MotmVote {
  gameId: string;
  /** Everyone who played (both teams); they can be voted for */
  candidates: string[];
  /** Squad members who can vote (players with accounts; guests can't log in) */
  electorate: string[];
  voterIds: string[];
  counts: Record<string, number>;
  opensAt: string;
  closesAt: string;
}

/**
 * Reads never fail the games list: if the vote table is missing or a read fails, games still load,
 * just without Man of the Match.
 */
export const listMotmVotes = (): Promise<MotmVote[]> =>
  scanAll<MotmVote>(tables.motm).catch((err) => {
    console.error('Could not read MOTM votes', err);
    return [];
  });

export async function findMotmVote(gameId: string): Promise<MotmVote | undefined> {
  try {
    const res = await db.send(new GetCommand({ TableName: tables.motm, Key: { gameId } }));
    return res.Item as MotmVote | undefined;
  } catch (err) {
    console.error('Could not read the MOTM vote for game', gameId, err);
    return undefined;
  }
}

/** Removes a deleted game's vote. */
export async function deleteMotmVote(gameId: string): Promise<void> {
  await db.send(new DeleteCommand({ TableName: tables.motm, Key: { gameId } }));
}

/** Starts the vote for a game. Returns undefined if one already exists (e.g. two saves at once). */
export async function openMotmVote(vote: MotmVote): Promise<MotmVote | undefined> {
  try {
    await db.send(new PutCommand({ TableName: tables.motm, Item: vote, ConditionExpression: 'attribute_not_exists(gameId)' }));
    return vote;
  } catch (err) {
    if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
    return undefined;
  }
}

/**
 * The game's squad or teams changed while its vote hasn't closed: update who can vote and who can be
 * voted for. Votes already cast stay; new players start on 0.
 */
export async function updateMotmVoters(vote: MotmVote, candidates: string[], electorate: string[], now: string): Promise<MotmVote> {
  const added = candidates.filter((id) => !(id in vote.counts));
  const names = Object.fromEntries(added.map((id, i) => [`#c${i}`, id]));
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.motm,
      Key: { gameId: vote.gameId },
      UpdateExpression: ['SET candidates = :candidates, electorate = :electorate', ...added.map((_, i) => `counts.#c${i} = :zero`)].join(', '),
      ConditionExpression: 'closesAt > :now',
      ...(added.length > 0 && { ExpressionAttributeNames: names }),
      ExpressionAttributeValues: { ':candidates': candidates, ':electorate': electorate, ':now': now, ...(added.length > 0 && { ':zero': 0 }) },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return res.Attributes as MotmVote;
}

/** Records one anonymous vote and returns the updated vote. Fails (ConditionalCheckFailedException) if not open, already voted, or not a voter. */
export async function castMotmVote(gameId: string, voterId: string, candidateId: string, now: string): Promise<MotmVote> {
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.motm,
      Key: { gameId },
      UpdateExpression: 'SET voterIds = list_append(voterIds, :voter) ADD counts.#candidate :one',
      ConditionExpression:
        'opensAt <= :now AND closesAt > :now AND contains(electorate, :voterId) AND contains(candidates, :candidateId) AND NOT contains(voterIds, :voterId)',
      ExpressionAttributeNames: { '#candidate': candidateId },
      ExpressionAttributeValues: {
        ':voter': [voterId],
        ':voterId': voterId,
        ':candidateId': candidateId,
        ':one': 1,
        ':now': now,
      },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return res.Attributes as MotmVote;
}

/**
 * What a user sees. Before the game ends: nothing to do yet. While open: whether they can vote and have voted, and turnout (no tallies,
 * so early votes don't sway later ones). Once closed: the tallies and the winner(s).
 */
export function toMotmDto(vote: MotmVote, userId: string, now = new Date()) {
  const at = now.toISOString();
  const open = vote.opensAt <= at && at < vote.closesAt;
  const closed = at >= vote.closesAt;
  const hasVoted = vote.voterIds.includes(userId);
  const results = Object.entries(vote.counts)
    .filter(([id, n]) => n > 0 && vote.candidates.includes(id))
    .map(([playerId, votes]) => ({ playerId, votes }))
    .sort((a, b) => b.votes - a.votes);
  const top = results[0]?.votes ?? 0;
  return {
    open,
    closesAt: vote.closesAt,
    candidates: vote.candidates,
    canVote: open && !hasVoted && vote.electorate.includes(userId),
    hasVoted,
    turnout: { voted: vote.voterIds.filter((id) => vote.electorate.includes(id)).length, of: vote.electorate.length },
    results: closed ? results : null,
    winners: !closed ? [] : results.filter((r) => r.votes === top).map((r) => r.playerId),
  };
}

export type MotmDto = ReturnType<typeof toMotmDto>;
