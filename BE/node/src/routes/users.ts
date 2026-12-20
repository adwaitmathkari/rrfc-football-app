import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { currentUser } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { listGames, toGameDto } from '../repositories/games.js';
import {
  findUserById,
  listUsers,
  toPublicDto,
  updatePassword,
  updateProfile,
} from '../repositories/users.js';
import { getFeatures, requireFeature, toMeDto } from '../me.js';
import { changePasswordSchema, updateProfileSchema } from '../validation.js';
import { BCRYPT_ROUNDS } from './auth.js';

export const usersRouter = Router();

usersRouter.get('/', async (req, res) => {
  const { userId, role } = currentUser(req);
  const [users, can] = await Promise.all([listUsers(), getFeatures(role)]);
  res.json(
    users
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((u) => ({
        ...toPublicDto(u),
        ...((u.id === userId ? can.ownStamina : can.othersStamina) && { stamina: u.stamina ?? null }),
      })),
  );
});

usersRouter.get('/me', async (req, res) => {
  const user = await findUserById(currentUser(req).userId);
  if (!user) throw new HttpError(404, 'User not found');
  res.json(await toMeDto(user));
});

usersRouter.patch('/me', async (req, res) => {
  const changes = updateProfileSchema.parse(req.body);
  const { userId, role } = currentUser(req);
  if (changes.stamina !== undefined) await requireFeature(role, 'ownStamina');
  const user = await updateProfile(userId, changes);
  res.json(await toMeDto(user));
});

usersRouter.post('/me/password', async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await findUserById(currentUser(req).userId);
  if (!user) throw new HttpError(404, 'User not found');
  if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Current password is incorrect');
  }
  await updatePassword(user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS), false);
  res.status(204).end();
});

usersRouter.get('/me/games', async (req, res) => {
  const { userId } = currentUser(req);
  const games = (await listGames())
    .filter((g) => g.players.includes(userId))
    .sort((a, b) => `${b.date}${b.timeFrom}`.localeCompare(`${a.date}${a.timeFrom}`));
  res.json(games.map(toGameDto));
});
