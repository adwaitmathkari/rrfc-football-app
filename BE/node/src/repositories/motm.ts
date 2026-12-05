import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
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

export const listMotmVotes = (): Promise<MotmVote[]> => scanAll<MotmVote>(tables.motm);

export async function findMotmVote(gameId: string): Promise<MotmVote | undefined> {
  const res = await db.send(new GetCommand({ TableName: tables.motm, Key: { gameId } }));
  return res.Item as MotmVote | undefined;
}

/** Starts the vote for a game; does nothing if one already exists (e.g. the score was edited). */
export async function openMotmVote(vote: MotmVote): Promise<void> {
  await db
    .send(new PutCommand({ TableName: tables.motm, Item: vote, ConditionExpression: 'attribute_not_exists(gameId)' }))
    .catch((err: Error) => {
      if (err.name !== 'ConditionalCheckFailedException') throw err;
    });
}

/** Records one anonymous vote. Fails (ConditionalCheckFailedException) if closed, already voted, or not a voter. */
export async function castMotmVote(gameId: string, voterId: string, candidateId: string, now: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.motm,
      Key: { gameId },
      UpdateExpression: 'SET voterIds = list_append(voterIds, :voter) ADD counts.#candidate :one',
      ConditionExpression:
        'closesAt > :now AND contains(electorate, :voterId) AND contains(candidates, :candidateId) AND NOT contains(voterIds, :voterId)',
      ExpressionAttributeNames: { '#candidate': candidateId },
      ExpressionAttributeValues: {
        ':voter': [voterId],
        ':voterId': voterId,
        ':candidateId': candidateId,
        ':one': 1,
        ':now': now,
      },
    }),
  );
}

/**
 * What a user sees. While open: whether they can vote and have voted, and turnout (no tallies,
 * so early votes don't sway later ones). Once closed: the tallies and the winner(s).
 */
export function toMotmDto(vote: MotmVote, userId: string, now = new Date()) {
  const open = now.toISOString() < vote.closesAt;
  const hasVoted = vote.voterIds.includes(userId);
  const results = Object.entries(vote.counts)
    .filter(([, n]) => n > 0)
    .map(([playerId, votes]) => ({ playerId, votes }))
    .sort((a, b) => b.votes - a.votes);
  const top = results[0]?.votes ?? 0;
  return {
    open,
    closesAt: vote.closesAt,
    candidates: vote.candidates,
    canVote: open && !hasVoted && vote.electorate.includes(userId),
    hasVoted,
    turnout: { voted: vote.voterIds.length, of: vote.electorate.length },
    results: open ? null : results,
    winners: open ? [] : results.filter((r) => r.votes === top).map((r) => r.playerId),
  };
}

export type MotmDto = ReturnType<typeof toMotmDto>;
