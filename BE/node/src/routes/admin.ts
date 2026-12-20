import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { type Request, Router } from 'express';
import { currentUser, requireSuperAdmin } from '../auth/middleware.js';
import { checkIdParam, HttpError } from '../errors.js';
import {
  type User,
  createUser,
  displayName,
  findUserById,
  listUsers,
  nameTaken,
  softDeleteUser,
  toSelfDto,
  updatePassword,
  updateProfile,
  updateRole,
} from '../repositories/users.js';
import { nowIso } from '../time.js';
import { createGuestSchema, updatePositionsSchema, updateRoleSchema, updateStaminaSchema } from '../validation.js';
import { BCRYPT_ROUNDS } from './auth.js';
import { requestRatingQuietly } from '../tasks.js';
import { getFeatures, requireFeature } from '../me.js';

export const adminRouter = Router();
adminRouter.param('id', checkIdParam);

async function findExistingUser(id: string): Promise<User> {
  const user = await findUserById(id);
  if (!user || user.status === 'deleted') throw new HttpError(404, 'User not found');
  return user;
}

/** A user as this admin may see them: without stamina if that's closed to admins. */
async function forAdmin(req: Request): Promise<(u: User) => ReturnType<typeof toSelfDto>> {
  const { userId, role } = currentUser(req);
  const can = await getFeatures(role);
  return (u) => ({ ...toSelfDto(u), ...(!(u.id === userId ? can.ownStamina : can.othersStamina) && { stamina: null }) });
}

adminRouter.get('/users', async (req, res) => {
  const [users, toDto] = await Promise.all([listUsers(), forAdmin(req)]);
  res.json(
    users
      .filter((u) => u.status !== 'deleted')
      .sort((a, b) => displayName(a).localeCompare(displayName(b)))
      .map(toDto),
  );
});

adminRouter.post('/guests', async (req, res) => {
  const { name } = createGuestSchema.parse(req.body);
  if (await nameTaken(name, { guests: true })) {
    throw new HttpError(409, `Someone already shows as “${name}”. Add a surname or initial.`);
  }
  const now = nowIso();
  const guest: User = {
    id: randomUUID(),
    name,
    role: 'user',
    status: 'active',
    guest: true,
    wins: 0,
    losses: 0,
    draws: 0,
    mustChangePassword: false,
    createdAt: now,
    updatedAt: now,
  };
  await createUser(guest);
  await requestRatingQuietly(guest.id, 'new');
  res.status(201).json(toSelfDto(guest));
});

adminRouter.post('/users/:id/reset-password', requireSuperAdmin, async (req, res) => {
  const user = await findExistingUser(String(req.params.id));
  if (user.guest) throw new HttpError(400, 'Guest players cannot log in');
  const temporaryPassword = randomBytes(9).toString('base64url');
  await updatePassword(user.id, await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS), true);
  res.json({ temporaryPassword });
});

adminRouter.put('/users/:id/role', requireSuperAdmin, async (req, res) => {
  const { role } = updateRoleSchema.parse(req.body);
  const user = await findExistingUser(String(req.params.id));
  if (user.id === currentUser(req).userId) throw new HttpError(400, 'You cannot change your own role');
  if (user.guest) throw new HttpError(400, 'Guest players cannot be admins');
  if (user.role === 'superadmin') throw new HttpError(400, "A super admin's role cannot be changed");
  res.json((await forAdmin(req))(await updateRole(user.id, role)));
});

// Any admin can set positions, mainly for guest players who can't log in to do it themselves
adminRouter.put('/users/:id/positions', async (req, res) => {
  const { positions } = updatePositionsSchema.parse(req.body);
  const user = await findExistingUser(String(req.params.id));
  res.json((await forAdmin(req))(await updateProfile(user.id, { positions })));
});

adminRouter.put('/users/:id/stamina', async (req, res) => {
  const { stamina } = updateStaminaSchema.parse(req.body);
  const user = await findExistingUser(String(req.params.id));
  const { userId, role } = currentUser(req);
  await requireFeature(role, user.id === userId ? 'ownStamina' : 'othersStamina');
  res.json(toSelfDto(await updateProfile(user.id, { stamina })));
});

adminRouter.delete('/users/:id', requireSuperAdmin, async (req, res) => {
  const user = await findExistingUser(String(req.params.id));
  if (user.id === currentUser(req).userId) throw new HttpError(400, 'You cannot delete yourself');
  if (user.role === 'superadmin') throw new HttpError(400, 'A super admin cannot be deleted');
  await softDeleteUser(user.id);
  res.status(204).end();
});
