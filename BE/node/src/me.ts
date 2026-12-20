import { HttpError } from './errors.js';
import { getSettings } from './repositories/settings.js';
import { type Role, toSelfDto, type User } from './repositories/users.js';
import { type Feature, type Features, featuresFor } from './visibility.js';

/** What someone with this role may see and use right now. */
export const getFeatures = async (role: Role): Promise<Features> => featuresFor((await getSettings()).visibility, role);

export async function requireFeature(role: Role, feature: Feature): Promise<void> {
  if (!(await getFeatures(role))[feature]) throw new HttpError(403, "You don't have access to this");
}

/** The signed-in user's own account, plus `can`: which features the app should show them. */
export async function toMeDto(user: User) {
  const can = await getFeatures(user.role);
  return { ...toSelfDto(user), stamina: can.ownStamina ? (user.stamina ?? null) : null, can };
}
