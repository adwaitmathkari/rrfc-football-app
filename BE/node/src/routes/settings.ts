import { Router } from 'express';
import { currentUser, requireAdmin } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { requireFeature } from '../me.js';
import { type GroupSettings, getSettings, updateSettings } from '../repositories/settings.js';
import { displayName, findUserById, type Role } from '../repositories/users.js';
import { DEFAULT_TEAM_SETTINGS } from '../teams.js';
import { nowIso } from '../time.js';
import { settingsSchema } from '../validation.js';
import { DEFAULT_VISIBILITY, featuresFor } from '../visibility.js';

/** Group-wide settings. Everyone gets the rematch limit; the rest goes only to those who can change it. */
export const settingsRouter = Router();

async function toSettingsDto(s: GroupSettings, role: Role) {
  const base = {
    rematchCap: s.rematchCap,
    ...(role === 'superadmin' && { visibility: s.visibility, visibilityDefaults: DEFAULT_VISIBILITY }),
  };
  if (!featuresFor(s.visibility, role).teamWeights) return base;
  const { savedBy, savedAt, ...teams } = s.teams;
  const by = savedBy ? await findUserById(savedBy) : undefined;
  return {
    ...base,
    teams: { ...teams, defaults: DEFAULT_TEAM_SETTINGS, saved: savedAt ? { by: by ? displayName(by) : 'An admin', at: savedAt } : null },
  };
}

settingsRouter.get('/', async (req, res) => {
  res.json(await toSettingsDto(await getSettings(), currentUser(req).role));
});

settingsRouter.put('/', requireAdmin, async (req, res) => {
  const { userId, role } = currentUser(req);
  const { teams, ...changes } = settingsSchema.parse(req.body);
  if (changes.visibility && role !== 'superadmin') throw new HttpError(403, 'Super admin access required');
  if (teams) await requireFeature(role, 'teamWeights');
  const saved = await updateSettings(
    { ...changes, ...(teams && { teams: { ...teams, savedBy: userId, savedAt: nowIso() } }) },
    userId,
  );
  res.json(await toSettingsDto(saved, role));
});
