import { Router } from 'express';
import { currentUser, requireAdmin } from '../auth/middleware.js';
import { getSettings, toSettingsDto, updateSettings } from '../repositories/settings.js';
import { settingsSchema } from '../validation.js';

/** Group-wide settings: everyone can read them, admins change them. */
export const settingsRouter = Router();

settingsRouter.get('/', async (_req, res) => {
  res.json(toSettingsDto(await getSettings()));
});

settingsRouter.put('/', requireAdmin, async (req, res) => {
  const changes = settingsSchema.parse(req.body);
  res.json(toSettingsDto(await updateSettings(changes, currentUser(req).userId)));
});
