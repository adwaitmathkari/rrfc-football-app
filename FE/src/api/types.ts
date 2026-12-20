export type Role = 'user' | 'admin' | 'superadmin';
export type UserStatus = 'active' | 'inactive' | 'deleted';
export type Position = 'GK' | 'DEF' | 'MID' | 'ATT';
/** Optional Stats table columns */
export type StatsColumn = 'positions' | 'rating' | 'form' | 'stamina' | 'last5' | 'record' | 'motm';

/** A football club someone follows (ESPN team ID) */
export interface FavouriteClub {
  id: string;
  name: string;
}

/** Features the super admin opens or closes per kind of member */
export type Feature =
  | 'ownRating'
  | 'othersRating'
  | 'ownStamina'
  | 'othersStamina'
  | 'teammates'
  | 'lineup'
  | 'motmResults'
  | 'suggestTeams'
  | 'teamWeights';
export type Audience = 'everyone' | 'admins' | 'superadmin';
export type Visibility = Record<Feature, Audience>;

export interface User {
  id: string;
  /** The name everyone sees: the nickname if they use it, else their own name */
  name: string;
  realName: string;
  nickname: string | null;
  useNickname: boolean;
  /** Has confirmed how their name shows; until then the app asks */
  nameChecked: boolean;
  /** null for guest players */
  email: string | null;
  /** null for guest players */
  phone: string | null;
  role: Role;
  status: UserStatus;
  /** Guest players are added by admins and can't log in */
  guest: boolean;
  /** Positions the player plays, most preferred first */
  positions: Position[];
  /** 1–10; null until set, or if you may not see it */
  stamina: number | null;
  /** Your own account only: what you may see and use. Check it with can() */
  can?: Record<Feature, boolean>;
  /** Stats columns this user switched on; null = the defaults for their role */
  statsColumns: StatsColumn[] | null;
  /** Football clubs whose fixtures the user follows */
  clubs: FavouriteClub[];
  wins: number;
  losses: number;
  draws: number;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  status: UserStatus;
  guest: boolean;
  positions: Position[];
  /** Missing if you may not see it, null if not set */
  stamina?: number | null;
  wins: number;
  losses: number;
  draws: number;
}

export interface Session {
  accessToken: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollResult {
  optionId: string;
  count: number;
  voterIds: string[];
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  validUntil: string;
  displayAfterClosed: boolean;
  closed: boolean;
  hasVoted: boolean;
  myOptionId: string | null;
  /** null when the current user isn't allowed to see results yet */
  results: PollResult[] | null;
}

export interface CreatePollInput {
  question: string;
  options: string[];
  validUntil: string;
  displayAfterClosed: boolean;
}

export interface Score {
  team1: number;
  team2: number;
}

export interface Game {
  id: string;
  date: string;
  timeFrom: string;
  timeTo: string;
  location: string;
  /** Directory turf this game is linked to, if any */
  turfId: string | null;
  /** Set when the teams were picked with Rematch: the earlier game they repeat */
  rematchOf: { gameId: string; date: string } | null;
  players: string[];
  /** Blue */
  team1: string[];
  /** White */
  team2: string[];
  /** Half games: [a, b] swap with each other and share one spot, [a] plays half with no swap */
  half?: string[][];
  score: Score | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Man of the Match vote; opens when the score is saved. Absent on some lists (e.g. match history). */
  motm?: Motm | null;
}

/** Anonymous Man of the Match vote: open for 24 hours to the game's squad; tallies only after it closes. */
export interface Motm {
  open: boolean;
  closesAt: string;
  /** Everyone who played; they can be voted for */
  candidates: string[];
  canVote: boolean;
  hasVoted: boolean;
  turnout: { voted: number; of: number };
  /** Null until the vote closes */
  results: { playerId: string; votes: number }[] | null;
  /** Empty until the vote closes; more than one on a tie */
  winners: string[];
}

export interface GameInput {
  date: string;
  timeFrom: string;
  timeTo: string;
  location: string;
  /** Directory turf; when set, the server copies its name into `location` */
  turfId?: string | null;
  /** The squad; teams are picked from it, possibly later */
  players: string[];
  team1: string[];
  team2: string[];
  /** Omitted keeps the saved half games */
  half?: string[][];
  score: Score | null;
  /** Earlier game these teams repeat (Rematch); null clears it, omitted keeps it */
  rematchOf?: string | null;
  /** When editing: the game's updatedAt when the form opened, so the server can refuse a stale save */
  updatedAt?: string;
}

/** What suggested teams weigh up */
export type TeamElement = 'skill' | 'position' | 'stamina' | 'form' | 'cohesion';

export interface TeamSettings {
  /** Adds up to 100 */
  weights: Record<TeamElement, number>;
  /** Breaks ties, most important first */
  priority: TeamElement[];
  /** Games together before a pair's record counts (3–10) */
  cohesionMin: number;
}

/** Group-wide settings; admins change them */
export interface GroupSettings {
  /** Rematch is offered when at most this many players differ from an earlier game (0–4) */
  rematchCap: number;
  /** Only sent to those who can change it */
  teams?: TeamSettings & { defaults: TeamSettings; saved: { by: string; at: string } | null };
  /** Super admin only */
  visibility?: Visibility;
  visibilityDefaults?: Visibility;
}

export type EntryKind = 'turf' | 'medical';

export const SPECIALTIES = ['Physio', 'Sports doctor', 'Orthopaedic', 'Hospital', 'Clinic', 'Other'] as const;
export type Specialty = (typeof SPECIALTIES)[number];

export interface DirectoryEntry {
  id: string;
  kind: EntryKind;
  name: string;
  area: string | null;
  mapsUrl: string | null;
  phone: string | null;
  notes: string | null;
  format: string | null;
  price: string | null;
  upiId: string | null;
  upiName: string | null;
  specialty: Specialty | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Turf extends DirectoryEntry {
  playCount: number;
  lastPlayed: string | null;
}

export interface Directory {
  turfs: Turf[];
  medical: DirectoryEntry[];
}

/** Editable fields; empty strings are treated as "not set" by the API */
export type DirectoryInput = { kind: EntryKind; name: string } & Partial<
  Record<'area' | 'mapsUrl' | 'phone' | 'notes' | 'format' | 'price' | 'upiId' | 'upiName' | 'specialty', string>
>;

export interface UnlinkedLocation {
  location: string;
  count: number;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  league: string;
}

export interface ClubCatalog {
  leagues: string[];
  clubs: Club[];
}

export interface MatchSide {
  id: string;
  name: string;
  shortName: string;
  score: number | null;
  winner: boolean;
}

export interface Match {
  id: string;
  /** ISO kick-off time */
  date: string;
  competition: string;
  /** Cup or European round, e.g. "Fourth Round"; null for league games */
  round: string | null;
  home: MatchSide;
  away: MatchSide;
  state: 'pre' | 'in' | 'post';
  /** Live minute, "FT", "Postponed"…; empty for normally scheduled games */
  status: string;
}

export interface FollowedClub extends FavouriteClub {
  /** User IDs following this club */
  followers: string[];
}

export interface ClubFeed {
  clubs: FollowedClub[];
  live: Match[];
  upcoming: Match[];
  recent: Match[];
  /** Clubs whose fixtures couldn't be loaded right now */
  unavailable: string[];
}

/**
 * A player's rating: base plus form. The base is the admins' rating plus what results have added since
 * (null until rated, then 6 is used).
 */
export interface PlayerRating {
  base: number | null;
  /** How much results have moved the base since the admins last rated */
  fromResults: number;
  form: number;
  rating: number;
  /** Admins only: who gave the base rating */
  ratedBy?: { name: string; rating: number }[];
}
export type Ratings = Record<string, PlayerRating>;

export type TaskReason = 'launch' | 'new' | 'returning' | 'low';

export interface PlayerTask {
  id: string;
  type: 'rate' | 'check';
  reason: TaskReason;
  dueAt: string;
  player: {
    id: string;
    name: string;
    guest: boolean;
    positions: Position[];
    games: number;
    last5: ('W' | 'D' | 'L')[];
    base: number | null;
    fromResults: number;
    form: number;
    rating: number | null;
  };
  asked: { name: string; answered: boolean; rating: number | null }[];
}

export interface TurfTask {
  id: string;
  type: 'turf';
  turfId: string;
  name: string;
  missing: string[];
}

/** A player still collecting ratings, for the super admin to close early. */
export interface WaitingTask {
  id: string;
  name: string;
  rated: number;
  asked: number;
  dueAt: string;
}

export interface Tasks {
  players: PlayerTask[];
  turfs: TurfTask[];
  /** Empty unless you're the super admin */
  waiting: WaitingTask[];
}
