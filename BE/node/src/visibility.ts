import { isAdminRole } from './auth/roles.js';
import type { Role } from './repositories/users.js';

/**
 * Features the super admin can open or close per kind of member ("Who can see what" on the Admin tab).
 * Ratings, stamina, Man of the Match results and suggestions are held back by the API. `teammates` and
 * `lineup` only hide the screen: both are made from teams and scores that every member can see anyway.
 */
export const FEATURES = [
  'ownRating',
  'othersRating',
  'ownStamina',
  'othersStamina',
  'teammates',
  'lineup',
  'motmResults',
  'suggestTeams',
  'teamWeights',
] as const;
export type Feature = (typeof FEATURES)[number];

export const AUDIENCES = ['everyone', 'admins', 'superadmin'] as const;
export type Audience = (typeof AUDIENCES)[number];
export type Visibility = Record<Feature, Audience>;
export type Features = Record<Feature, boolean>;

export const DEFAULT_VISIBILITY: Visibility = {
  ownRating: 'everyone',
  othersRating: 'admins',
  ownStamina: 'everyone',
  othersStamina: 'admins',
  teammates: 'everyone',
  lineup: 'everyone',
  motmResults: 'everyone',
  suggestTeams: 'everyone',
  teamWeights: 'admins',
};

const inAudience = (audience: Audience, role: Role): boolean =>
  audience === 'everyone' || role === 'superadmin' || (audience === 'admins' && isAdminRole(role));

export const featuresFor = (visibility: Visibility, role: Role): Features =>
  Object.fromEntries(FEATURES.map((f) => [f, inAudience(visibility[f], role)])) as Features;
