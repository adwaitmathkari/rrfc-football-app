import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { db, tables } from '../db.js';
import { DEFAULT_TEAM_SETTINGS, type TeamSettings } from '../teams.js';
import { DEFAULT_VISIBILITY, type Visibility } from '../visibility.js';
import { nowIso } from '../time.js';

/** Group-wide settings that admins change; one item in the settings table. */
export interface GroupSettings {
  /** Rematch is offered when at most this many players differ from an earlier game (0–4) */
  rematchCap: number;
  /** How teams are suggested, and who saved that last (absent until an admin changes it) */
  teams: TeamSettings & { savedBy?: string; savedAt?: string };
  /** Who can see which feature; the super admin changes it */
  visibility: Visibility;
}

export const DEFAULT_SETTINGS: GroupSettings = { rematchCap: 2, teams: DEFAULT_TEAM_SETTINGS, visibility: DEFAULT_VISIBILITY };

const withDefaults = (saved?: Partial<GroupSettings>): GroupSettings => ({
  ...DEFAULT_SETTINGS,
  ...saved,
  // Features added after it was last saved start at their default
  visibility: { ...DEFAULT_VISIBILITY, ...saved?.visibility },
});
const KEY = { id: 'group' };

/** Never fails: if the table is missing or a read fails, the defaults apply. */
export async function getSettings(): Promise<GroupSettings> {
  try {
    const res = await db.send(new GetCommand({ TableName: tables.settings, Key: KEY }));
    return withDefaults(res.Item as Partial<GroupSettings> | undefined);
  } catch (err) {
    console.error('Could not read group settings; using defaults', err);
    return DEFAULT_SETTINGS;
  }
}

export async function updateSettings(changes: Partial<GroupSettings>, userId: string): Promise<GroupSettings> {
  const entries = Object.entries(changes).filter(([, v]) => v !== undefined);
  const res = await db.send(
    new UpdateCommand({
      TableName: tables.settings,
      Key: KEY,
      UpdateExpression: `SET ${[...entries.map((_, i) => `#k${i} = :v${i}`), 'updatedAt = :now', 'updatedBy = :by'].join(', ')}`,
      ExpressionAttributeNames: Object.fromEntries(entries.map(([k], i) => [`#k${i}`, k])),
      ExpressionAttributeValues: { ...Object.fromEntries(entries.map(([, v], i) => [`:v${i}`, v])), ':now': nowIso(), ':by': userId },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return withDefaults(res.Attributes as Partial<GroupSettings>);
}
