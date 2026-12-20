import type { Feature, User } from '../api/types';

export const isAdmin = (user: User | null | undefined): boolean =>
  user?.role === 'admin' || user?.role === 'superadmin';

export const isSuperAdmin = (user: User | null | undefined): boolean => user?.role === 'superadmin';

const ADMINS_BY_DEFAULT: Feature[] = ['othersRating', 'othersStamina', 'teamWeights'];

/** Whether to show this user a feature (the super admin decides, under Who can see what). The API checks too. */
export const can = (user: User | null | undefined, feature: Feature): boolean =>
  user?.can?.[feature] ?? (isAdmin(user) || !ADMINS_BY_DEFAULT.includes(feature));
