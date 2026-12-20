import {
  BatchGetCommand,
  type BatchGetCommandOutput,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { db, scanAll, tables } from '../db.js';
import { nowIso } from '../time.js';

export type Role = 'user' | 'admin' | 'superadmin';
// 'deleted' users keep their name and stats so past games still show them
export type UserStatus = 'active' | 'inactive' | 'deleted';
export type Position = 'GK' | 'DEF' | 'MID' | 'ATT';
/** A football club the user follows; the name is kept so it shows even if ESPN is down */
export interface FavouriteClub {
  id: string;
  name: string;
}

export interface User {
  id: string;
  /** Their own name. Shown to others only through displayName() */
  name: string;
  nickname?: string;
  /** Show the nickname instead of the name everywhere */
  useNickname?: boolean;
  /** They've confirmed how their name shows, so the app stops asking */
  nameChecked?: boolean;
  // email, phone and passwordHash are absent for guest players, who can't log in
  email?: string;
  passwordHash?: string;
  phone?: string;
  role: Role;
  status: UserStatus;
  guest?: boolean;
  /** Most preferred first; absent for users who haven't set any */
  positions?: Position[];
  /** How long they can keep running, 1–10: set by the player or an admin. Absent until set. */
  stamina?: number;
  /** Football clubs whose fixtures the user follows (ESPN team IDs) */
  clubs?: FavouriteClub[];
  wins: number;
  losses: number;
  draws: number;
  mustChangePassword: boolean;
  /** Base rating (1–10): starts as the admins' ratings (3–8): the unrounded average. Absent until rated. */
  baseRating?: number;
  /** Who gave the base rating and what, for admins to see */
  ratingVotes?: RatingVote[];
  ratedAt?: string;
  /** "Keep as is" on a rating check: no new check while the rating stays at or above this */
  ratingKeptAt?: number;
  /** Stats table columns this user switched on; absent = the defaults for their role */
  statsColumns?: string[];
  /** Task keys this admin skipped (turf details), so they stop showing for them */
  skippedTasks?: string[];
  createdAt: string;
  updatedAt: string;
}

/** The name everyone sees: the nickname if they chose to use it. */
export const displayName = (u: Pick<User, 'name' | 'nickname' | 'useNickname'>): string =>
  u.useNickname && u.nickname ? u.nickname : u.name;

const sameName = (a: string, b: string): boolean => {
  const plain = (n: string) => n.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  return plain(a) === plain(b);
};

export interface RatingVote {
  adminId: string;
  rating: number;
}

export async function setBaseRating(id: string, baseRating: number, votes: RatingVote[]): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET baseRating = :base, ratingVotes = :votes, ratedAt = :now, updatedAt = :now REMOVE ratingKeptAt',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':base': baseRating, ':votes': votes, ':now': nowIso() },
    }),
  );
}

export async function setRatingKept(id: string, rating: number): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET ratingKeptAt = :r, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':r': rating, ':now': nowIso() },
    }),
  );
}

export async function addSkippedTask(id: string, key: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET skippedTasks = list_append(if_not_exists(skippedTasks, :empty), :key)',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':empty': [], ':key': [key] },
    }),
  );
}

export async function findUserById(id: string): Promise<User | undefined> {
  const res = await db.send(new GetCommand({ TableName: tables.users, Key: { id } }));
  return res.Item as User | undefined;
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  const res = await db.send(
    new QueryCommand({
      TableName: tables.users,
      IndexName: 'email-index',
      KeyConditionExpression: 'email = :email',
      ExpressionAttributeValues: { ':email': email },
      Limit: 1,
    }),
  );
  return res.Items?.[0] as User | undefined;
}

export async function phoneExists(phone: string): Promise<boolean> {
  const res = await db.send(
    new QueryCommand({
      TableName: tables.users,
      IndexName: 'phone-index',
      KeyConditionExpression: 'phone = :phone',
      ExpressionAttributeValues: { ':phone': phone },
      Limit: 1,
    }),
  );
  return (res.Items?.length ?? 0) > 0;
}

export const listUsers = (): Promise<User[]> => scanAll<User>(tables.users);

/** Whether someone else shows as this name. Members can't rename guests, so guests don't block them. */
export async function nameTaken(shown: string, by: { exceptId?: string; guests: boolean }): Promise<boolean> {
  return (await listUsers()).some(
    (u) => u.id !== by.exceptId && u.status !== 'deleted' && (by.guests || !u.guest) && sameName(displayName(u), shown),
  );
}

export async function findUsersByIds(ids: string[]): Promise<User[]> {
  const users: User[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    let keys: Record<string, unknown>[] | undefined = ids.slice(i, i + 100).map((id) => ({ id }));
    while (keys && keys.length > 0) {
      const res: BatchGetCommandOutput = await db.send(
        new BatchGetCommand({ RequestItems: { [tables.users]: { Keys: keys } } }),
      );
      users.push(...((res.Responses?.[tables.users] ?? []) as User[]));
      keys = res.UnprocessedKeys?.[tables.users]?.Keys;
    }
  }
  return users;
}

export async function createUser(user: User): Promise<void> {
  await db.send(
    new PutCommand({ TableName: tables.users, Item: user, ConditionExpression: 'attribute_not_exists(id)' }),
  );
}

export async function updateProfile(
  id: string,
  changes: {
    name?: string;
    nickname?: string | null;
    useNickname?: boolean;
    nameChecked?: boolean;
    positions?: Position[];
    stamina?: number | null;
    statsColumns?: string[];
  },
): Promise<User> {
  const sets = ['updatedAt = :now'];
  const removes: string[] = []; // null clears
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = { ':now': nowIso() };
  if (changes.name !== undefined) {
    sets.push('#name = :name');
    names['#name'] = 'name';
    values[':name'] = changes.name;
  }
  if (changes.nickname === null) removes.push('nickname');
  else if (changes.nickname !== undefined) {
    sets.push('nickname = :nickname');
    values[':nickname'] = changes.nickname;
  }
  if (changes.useNickname !== undefined) {
    sets.push('useNickname = :useNickname');
    values[':useNickname'] = changes.useNickname;
  }
  if (changes.nameChecked !== undefined) {
    sets.push('nameChecked = :nameChecked');
    values[':nameChecked'] = changes.nameChecked;
  }
  if (changes.positions !== undefined) {
    sets.push('positions = :positions');
    values[':positions'] = changes.positions;
  }
  if (changes.stamina === null) removes.push('stamina');
  else if (changes.stamina !== undefined) {
    sets.push('stamina = :stamina');
    values[':stamina'] = changes.stamina;
  }
  if (changes.statsColumns !== undefined) {
    sets.push('statsColumns = :columns');
    values[':columns'] = changes.statsColumns;
  }
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: `SET ${sets.join(', ')}${removes.length > 0 ? ` REMOVE ${removes.join(', ')}` : ''}`,
      ConditionExpression: 'attribute_exists(id)',
      ...(Object.keys(names).length > 0 && { ExpressionAttributeNames: names }),
      ExpressionAttributeValues: values,
      ReturnValues: 'ALL_NEW',
    }),
  );
  return res.Attributes as User;
}

export async function updateClubs(id: string, clubs: FavouriteClub[]): Promise<User> {
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET clubs = :clubs, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':clubs': clubs, ':now': nowIso() },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return res.Attributes as User;
}

export async function updatePassword(id: string, passwordHash: string, mustChangePassword: boolean): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET passwordHash = :hash, mustChangePassword = :must, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeValues: { ':hash': passwordHash, ':must': mustChangePassword, ':now': nowIso() },
    }),
  );
}

export async function updateRole(id: string, role: Role): Promise<User> {
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET #role = :role, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeNames: { '#role': 'role' },
      ExpressionAttributeValues: { ':role': role, ':now': nowIso() },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return res.Attributes as User;
}

/** Removing email/phone/password blocks login and frees them for a new registration. */
export async function softDeleteUser(id: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.users,
      Key: { id },
      UpdateExpression: 'SET #status = :deleted, updatedAt = :now REMOVE email, phone, passwordHash',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':deleted': 'deleted', ':now': nowIso() },
    }),
  );
}

/** For the user themselves and admins. `name` is the shown name, as everywhere in the API. */
export const toSelfDto = (u: User) => ({
  id: u.id,
  name: displayName(u),
  realName: u.name,
  nickname: u.nickname ?? null,
  useNickname: u.useNickname ?? false,
  nameChecked: u.nameChecked ?? false,
  email: u.email ?? null,
  phone: u.phone ?? null,
  role: u.role,
  status: u.status,
  guest: u.guest ?? false,
  positions: u.positions ?? [],
  stamina: u.stamina ?? null,
  clubs: u.clubs ?? [],
  statsColumns: u.statsColumns ?? null,
  wins: u.wins,
  losses: u.losses,
  draws: u.draws,
  mustChangePassword: u.mustChangePassword,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

/** What every member sees about a player. Stamina isn't here: who sees it is a setting. */
export const toPublicDto = (u: User) => ({
  id: u.id,
  name: displayName(u),
  status: u.status,
  guest: u.guest ?? false,
  positions: u.positions ?? [],
  wins: u.wins,
  losses: u.losses,
  draws: u.draws,
});
