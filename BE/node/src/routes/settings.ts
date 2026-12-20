import { Router } from 'express';
import { currentUser, isAdminRole, requireAdmin } from '../auth/middleware.js';
import { type GroupSettings, getSettings, updateSettings } from '../repositories/settings.js';
import { findUserById, type Role } from '../repositories/users.js';
import { DEFAULT_TEAM_SETTINGS } from '../teams.js';
import { nowIso } from '../time.js';
import { settingsSchema } from '../validation.js';

/** Group-wide settings: admins change them; everyone else only needs the rematch limit. */
export const settingsRouter = Router();

async function toSettingsDto(s: GroupSettings, role: Role) {
  if (!isAdminRole(role)) return { rematchCap: s.rematchCap };
  const { savedBy, savedAt, ...teams } = s.teams;
  const by = savedBy ? await findUserById(savedBy) : undefined;
  return {
    rematchCap: s.rematchCap,
    teams: { ...teams, defaults: DEFAULT_TEAM_SETTINGS, saved: savedAt ? { by: by?.name ?? 'An admin', at: savedAt } : null },
  };
}

settingsRouter.get('/', async (req, res) => {
  res.json(await toSettingsDto(await getSettings(), currentUser(req).role));
});

settingsRouter.put('/', requireAdmin, async (req, res) => {
  const { userId, role } = currentUser(req);
  const { teams, ...changes } = settingsSchema.parse(req.body);
  const saved = await updateSettings(
    { ...changes, ...(teams && { teams: { ...teams, savedBy: userId, savedAt: nowIso() } }) },
    userId,
  );
  res.json(await toSettingsDto(saved, role));
});
