import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { db, scanAll, tables } from '../db.js';
import { nowIso } from '../time.js';

export type EntryKind = 'turf' | 'medical';

/** One row of the group directory. Turf-only and medical-only fields are optional. */
export interface DirectoryEntry {
  id: string;
  kind: EntryKind;
  name: string;
  area?: string;
  mapsUrl?: string;
  phone?: string;
  notes?: string;
  // Turf
  format?: string;
  price?: string;
  upiId?: string;
  upiName?: string;
  /** Free-text game locations that were linked to this turf */
  aliases?: string[];
  // Medical
  specialty?: string;
  // Entries are hidden, not erased, so links from games keep working
  status: 'active' | 'deleted';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export async function findEntryById(id: string): Promise<DirectoryEntry | undefined> {
  const res = await db.send(new GetCommand({ TableName: tables.directory, Key: { id } }));
  const entry = res.Item as DirectoryEntry | undefined;
  return entry?.status === 'active' ? entry : undefined;
}

export const listEntries = async (): Promise<DirectoryEntry[]> =>
  (await scanAll<DirectoryEntry>(tables.directory)).filter((e) => e.status === 'active');

export async function createEntry(entry: DirectoryEntry): Promise<void> {
  await db.send(
    new PutCommand({ TableName: tables.directory, Item: entry, ConditionExpression: 'attribute_not_exists(id)' }),
  );
}

/** Replaces the entry's editable fields; kind, aliases and audit fields are kept from `existing`. */
export async function replaceEntry(existing: DirectoryEntry, fields: Partial<DirectoryEntry>): Promise<DirectoryEntry> {
  const entry: DirectoryEntry = {
    ...fields,
    id: existing.id,
    kind: existing.kind,
    name: fields.name ?? existing.name,
    aliases: existing.aliases,
    status: 'active',
    createdBy: existing.createdBy,
    createdAt: existing.createdAt,
    updatedAt: nowIso(),
  };
  await db.send(
    new PutCommand({
      TableName: tables.directory,
      Item: entry,
      ConditionExpression: 'updatedAt = :previous',
      ExpressionAttributeValues: { ':previous': existing.updatedAt },
    }),
  );
  return entry;
}

export async function softDeleteEntry(id: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: tables.directory,
      Key: { id },
      UpdateExpression: 'SET #status = :deleted, updatedAt = :now',
      ConditionExpression: 'attribute_exists(id)',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':deleted': 'deleted', ':now': nowIso() },
    }),
  );
}

export async function addAliases(id: string, aliases: string[]): Promise<void> {
  if (aliases.length === 0) return;
  await db.send(
    new UpdateCommand({
      TableName: tables.directory,
      Key: { id },
      UpdateExpression: 'SET aliases = list_append(if_not_exists(aliases, :empty), :aliases), updatedAt = :now',
      ExpressionAttributeValues: { ':aliases': aliases, ':empty': [], ':now': nowIso() },
    }),
  );
}

export const toEntryDto = (e: DirectoryEntry) => ({
  id: e.id,
  kind: e.kind,
  name: e.name,
  area: e.area ?? null,
  mapsUrl: e.mapsUrl ?? null,
  phone: e.phone ?? null,
  notes: e.notes ?? null,
  format: e.format ?? null,
  price: e.price ?? null,
  upiId: e.upiId ?? null,
  upiName: e.upiName ?? null,
  specialty: e.specialty ?? null,
  createdBy: e.createdBy,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});
