import { z } from 'zod';
import { TEAM_ELEMENTS } from './teams.js';
import { AUDIENCES } from './visibility.js';

const passwordSchema = z.string().min(8, 'must be at least 8 characters').max(72, 'must be at most 72 characters');

// Indian mobile numbers only; stored normalized as +91XXXXXXXXXX.
const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'must be a valid Indian mobile number')
  .transform((p) => `+91${p.slice(-10)}`);

const nameSchema = z.string().trim().min(1, 'is required').max(50);

export const registerSchema = z.object({
  name: nameSchema,
  email: z.string().trim().toLowerCase().email().max(254),
  password: passwordSchema,
  phone: indianPhoneSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
});

export const POSITIONS = ['GK', 'DEF', 'MID', 'ATT'] as const;

/** Positions the player plays, most preferred first. Omitted positions are ones they don't play. */
const positionsSchema = z
  .array(z.enum(POSITIONS))
  .max(POSITIONS.length)
  .refine((p) => new Set(p).size === p.length, 'must not repeat a position');

/** 1 (tires quickly) to 10 (runs all game); null clears it */
const staminaSchema = z.number().int().min(1).max(10).nullable();

/** Optional columns on the Stats table; the order on screen is fixed. */
export const STATS_COLUMNS = ['positions', 'rating', 'form', 'stamina', 'last5', 'record', 'motm'] as const;

export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    /** Empty or null removes it */
    nickname: z.string().trim().max(30).nullable().transform((n) => n || null).optional(),
    useNickname: z.boolean().optional(),
    /** "Looks good" on the name pop-up */
    nameChecked: z.literal(true).optional(),
    positions: positionsSchema.optional(),
    stamina: staminaSchema.optional(),
    statsColumns: z
      .array(z.enum(STATS_COLUMNS))
      .max(STATS_COLUMNS.length)
      .refine((c) => new Set(c).size === c.length, 'a column can only be listed once')
      .optional(),
  })
  .refine(
    (p) => Object.values(p).some((v) => v !== undefined),
    'nothing to change',
  );

export const MAX_CLUBS = 5;
export const clubIdsSchema = z.object({
  clubIds: z
    .array(z.string().regex(/^\d{1,10}$/, 'must be a club ID'))
    .max(MAX_CLUBS, `pick at most ${MAX_CLUBS} clubs`)
    .refine((ids) => new Set(ids).size === ids.length, 'must not repeat a club'),
});

export const clubFeedSchema = z.object({ scope: z.enum(['mine', 'group']).default('mine') });

export const updatePositionsSchema = z.object({ positions: positionsSchema });
export const updateStaminaSchema = z.object({ stamina: staminaSchema });

export const createGuestSchema = z.object({ name: nameSchema });

// superadmin is only assigned via the seed script, never through the API
export const updateRoleSchema = z.object({ role: z.enum(['user', 'admin']) });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const createPollSchema = z.object({
  question: z.string().trim().min(1).max(200),
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(10),
  validUntil: z.iso.datetime({ offset: true }).refine((v) => new Date(v) > new Date(), 'must be in the future'),
  displayAfterClosed: z.boolean(),
});

export const MAX_REMATCH_CAP = 4;
const weight = z.number().int().min(0).max(100);
const teamSettingsSchema = z.object({
  weights: z
    .object({ skill: weight, position: weight, stamina: weight, form: weight, cohesion: weight })
    .refine((w) => Object.values(w).reduce((a, b) => a + b, 0) === 100, 'must add up to 100'),
  priority: z
    .array(z.enum(TEAM_ELEMENTS))
    .refine((p) => p.length === TEAM_ELEMENTS.length && new Set(p).size === p.length, 'must list every element once'),
  cohesionMin: z.number().int().min(3).max(10),
});

const audience = z.enum(AUDIENCES);
const visibilitySchema = z.object({
  ownRating: audience,
  othersRating: audience,
  ownStamina: audience,
  othersStamina: audience,
  teammates: audience,
  lineup: audience,
  motmResults: audience,
  suggestTeams: audience,
  // A group-wide setting, so never open to members
  teamWeights: z.enum(['admins', 'superadmin']),
});

export const settingsSchema = z
  .object({
    rematchCap: z.number().int().min(0).max(MAX_REMATCH_CAP).optional(),
    teams: teamSettingsSchema.optional(),
    visibility: visibilitySchema.optional(),
  })
  .refine((s) => Object.values(s).some((v) => v !== undefined), 'nothing to change');

/** The teams on screen. `keep`: leave them as they are and only place whoever isn't on one (a rematch). */
export const suggestTeamsSchema = z.object({
  blue: z.array(z.string().min(1).max(64)).max(40).default([]),
  white: z.array(z.string().min(1).max(64)).max(40).default([]),
  keep: z.boolean().default(false),
});

export const voteSchema = z.object({ optionId: z.string().min(1).max(64) });
export const motmVoteSchema = z.object({ playerId: z.string().min(1).max(64) });

// --- Directory (turfs, medical) ---

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

export const SPECIALTIES = ['Physio', 'Sports doctor', 'Orthopaedic', 'Hospital', 'Clinic', 'Other'] as const;

const directoryFields = {
  name: z.string().trim().min(1, 'is required').max(80),
  area: optionalText(80),
  // https only, so a stored link can never run script when clicked
  mapsUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || undefined)
    .refine((v) => v === undefined || /^https:\/\/\S+$/.test(v), 'must be an https:// link'),
  phone: optionalText(20).refine((v) => v === undefined || /^\+?[\d\s-]{6,19}$/.test(v), 'must be a phone number'),
  notes: optionalText(300),
};

export const turfSchema = z.object({
  kind: z.literal('turf'),
  ...directoryFields,
  format: optionalText(20),
  price: optionalText(40),
  upiId: optionalText(100).refine((v) => v === undefined || /^[\w.-]{2,64}@[a-zA-Z][\w.]{1,63}$/.test(v), 'must be a UPI ID like name@bank'),
  upiName: optionalText(50),
});

export const medicalSchema = z.object({
  kind: z.literal('medical'),
  ...directoryFields,
  specialty: z.enum(SPECIALTIES),
});

export const directoryEntrySchema = z.discriminatedUnion('kind', [turfSchema, medicalSchema]);

export const linkLocationsSchema = z.object({
  locations: z.array(z.string().trim().min(1).max(100)).min(1).max(50),
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isRealDate = (d: string) => {
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d);
};
const userId = z.string().min(1).max(64);
const goals = z.number().int().min(0).max(99);
const unique = (ids: string[]) => new Set(ids).size === ids.length;

/**
 * A game has a squad (`players`) and, once picked, teams drawn from that squad.
 * Teams can be empty or partial while being picked; a score needs everyone assigned.
 * `players` may be omitted by older clients, in which case the squad is team1 + team2.
 */
/** True when two players who share a spot aren't on the same side (including only one having a team). */
export const onDifferentTeams = (spot: string[], team1: string[], team2: string[]): boolean =>
  [team1, team2].some((team) => spot.some((id) => team.includes(id)) && !spot.every((id) => team.includes(id)));

export const gameSchema = z
  .object({
    date: z
      .string()
      .regex(DATE, 'must be YYYY-MM-DD')
      .refine(isRealDate, 'is not a valid date')
      .refine((d) => d >= '2000-01-01' && d <= new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10), 'must be between 2000 and a year from now'),
    timeFrom: z.string().regex(TIME, 'must be HH:mm'),
    timeTo: z.string().regex(TIME, 'must be HH:mm'),
    location: z.string().trim().min(1).max(100),
    /** When set, the location is taken from this directory turf */
    turfId: z.string().min(1).max(64).nullable().optional(),
    players: z.array(userId).max(40).optional(),
    team1: z.array(userId).max(20).default([]),
    team2: z.array(userId).max(20).default([]),
    /** Half games: [a, b] swap with each other, [a] plays half with no swap; omitted keeps what's saved */
    half: z.array(z.array(userId).min(1).max(2)).max(40).optional(),
    score: z.object({ team1: goals, team2: goals }).nullable().optional(),
    /** Id of the earlier game these teams repeat (Rematch); null clears it, omitted keeps it */
    rematchOf: z.string().min(1).max(64).nullable().optional(),
    /** Editing: the version the admin started from, so a save can't silently undo someone else's */
    updatedAt: z.string().max(40).optional(),
  })
  .transform((g) => ({ ...g, players: g.players ?? [...g.team1, ...g.team2] }))
  .refine((g) => g.timeTo > g.timeFrom, { message: 'must be after timeFrom', path: ['timeTo'] })
  .refine((g) => g.players.length >= 2, { message: 'needs at least 2 players', path: ['players'] })
  .refine((g) => unique(g.players), { message: 'a player can only be listed once', path: ['players'] })
  .refine((g) => unique([...g.team1, ...g.team2]), { message: 'a player can only be picked once', path: ['team1'] })
  .refine((g) => [...g.team1, ...g.team2].every((id) => g.players.includes(id)), {
    message: 'team players must be in the squad',
    path: ['team1'],
  })
  .refine((g) => !g.half || unique(g.half.flat()), { message: 'a player can only have one swap', path: ['half'] })
  .refine((g) => !g.half || g.half.flat().every((id) => g.players.includes(id)), {
    message: 'half-game players must be in the squad',
    path: ['half'],
  })
  .refine((g) => !g.half || g.half.every((spot) => !onDifferentTeams(spot, g.team1, g.team2)), {
    message: 'players who swap must be on the same team',
    path: ['half'],
  })
  .refine(
    (g) => !g.score || (g.team1.length > 0 && g.team2.length > 0 && g.team1.length + g.team2.length === g.players.length),
    { message: 'pick teams for every player before entering a score', path: ['score'] },
  );

export type GameInput = z.infer<typeof gameSchema>;

/** Admins give whole-number ratings from 3 to 8; results can move a rating anywhere from 1 to 10. */
export const taskRatingSchema = z.object({ rating: z.number().int().min(3).max(8) });
