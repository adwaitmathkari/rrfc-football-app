import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { db, scanAll, tables } from '../db.js';

/**
 * - rate: all admins (except the player) give a player a base rating (new player, back after 6+ months, or at launch)
 * - check: once a month, a rating below 4 asks one admin whether to change the base rating
 */
export type TaskType = 'rate' | 'check';
export type TaskReason = 'launch' | 'new' | 'returning' | 'low';

export interface TaskAnswer {
  adminId: string;
  rating: number;
  at: string;
}

export interface Task {
  id: string;
  type: TaskType;
  reason: TaskReason;
  playerId: string;
  /** Admins asked who haven't answered or skipped yet */
  assignees: string[];
  answers: TaskAnswer[];
  skipped: string[];
  status: 'open' | 'done';
  createdAt: string;
  dueAt: string;
  closedAt?: string;
  /** The super admin who closed it without waiting for everyone */
  closedBy?: string;
  /** Bumped on every write, so two admins answering at once can't overwrite each other */
  version: number;
}

export const listTasks = (): Promise<Task[]> => scanAll<Task>(tables.tasks);

export async function findTask(id: string): Promise<Task | undefined> {
  const res = await db.send(new GetCommand({ TableName: tables.tasks, Key: { id } }));
  return res.Item as Task | undefined;
}

export async function createTask(task: Task): Promise<void> {
  await db.send(new PutCommand({ TableName: tables.tasks, Item: task, ConditionExpression: 'attribute_not_exists(id)' }));
}

/** Saves a changed task if nobody else changed it since it was read; returns false if they did. */
export async function saveTask(task: Task, readVersion: number): Promise<boolean> {
  try {
    await db.send(
      new PutCommand({
        TableName: tables.tasks,
        Item: { ...task, version: readVersion + 1 },
        ConditionExpression: 'version = :v',
        ExpressionAttributeValues: { ':v': readVersion },
      }),
    );
    return true;
  } catch (err) {
    if ((err as Error).name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}

/** Claims a one-off job (e.g. "the rating check for 2026-12") so only one request runs it. */
export async function claimOnce(key: string): Promise<boolean> {
  try {
    await db.send(
      new PutCommand({
        TableName: tables.settings,
        Item: { id: key, claimedAt: new Date().toISOString() },
        ConditionExpression: 'attribute_not_exists(id)',
      }),
    );
    return true;
  } catch (err) {
    if ((err as Error).name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}
