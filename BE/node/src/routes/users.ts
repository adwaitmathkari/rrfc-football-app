import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { currentUser } from '../auth/middleware.js';
import { HttpError } from '../errors.js';
import { listGames, toGameDto } from '../repositories/games.js';
import {
  displayName,
  findUserById,
  listUsers,
  nameTaken,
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
      .sort((a, b) => displayName(a).localeCompare(displayName(b)))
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

/** The whole name after this edit. Refused if someone else already shows as it, so teams stay clear. */
async function checkedName(userId: string, edit: { name?: string; nickname?: string | null; useNickname?: boolean }) {
  const user = await findUserById(userId);
  if (!user) throw new HttpError(404, 'User not found');
  const name = edit.name ?? user.name;
  const nickname = edit.nickname === undefined ? (user.nickname ?? null) : edit.nickname;
  const next = { name, nickname, useNickname: nickname !== null && (edit.useNickname ?? user.useNickname ?? false) };
  const shown = displayName({ ...next, nickname: nickname ?? undefined });
  if (await nameTaken(shown, { exceptId: userId, guests: false })) {
    throw new HttpError(409, `Someone else already shows as “${shown}”. Add a surname or initial, or use a nickname.`);
  }
  return { ...next, nameChecked: true };
}

usersRouter.patch('/me', async (req, res) => {
  const changes = updateProfileSchema.parse(req.body);
  const { userId, role } = currentUser(req);
  if (changes.stamina !== undefined) await requireFeature(role, 'ownStamina');
  const { name, nickname, useNickname, nameChecked, ...rest } = changes;
  const nameEdit = [name, nickname, useNickname, nameChecked].some((v) => v !== undefined);
  const user = await updateProfile(userId, {
    ...rest,
    ...(nameEdit && (await checkedName(userId, { name, nickname, useNickname }))),
  });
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
