import { request } from './client';
import type {
  ClubCatalog,
  ClubFeed,
  CreatePollInput,
  Directory,
  DirectoryEntry,
  DirectoryInput,
  UnlinkedLocation,
  Game,
  GroupSettings,
  GameInput,
  Poll,
  Ratings,
  StatsColumn,
  TeamSettings,
  Tasks,
  Position,
  PublicUser,
  RegisterInput,
  Session,
  User,
  Visibility,
} from './types';

const id = (value: string) => encodeURIComponent(value);

export const api = {
  register: (input: RegisterInput) => request<Session>('POST', '/api/auth/register', input),
  login: (email: string, password: string) => request<Session>('POST', '/api/auth/login', { email, password }),
  logout: () => request<void>('POST', '/api/auth/logout'),

  me: () => request<User>('GET', '/api/users/me'),
  updateMe: (changes: {
    name?: string;
    /** '' removes it */
    nickname?: string;
    useNickname?: boolean;
    nameChecked?: true;
    positions?: Position[];
    stamina?: number | null;
    statsColumns?: StatsColumn[];
  }) => request<User>('PATCH', '/api/users/me', changes),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('POST', '/api/users/me/password', { currentPassword, newPassword }),
  myGames: () => request<Game[]>('GET', '/api/users/me/games'),
  users: () => request<PublicUser[]>('GET', '/api/users'),

  adminUsers: () => request<User[]>('GET', '/api/admin/users'),
  createGuest: (name: string) => request<User>('POST', '/api/admin/guests', { name }),
  updateRole: (userId: string, role: 'user' | 'admin') =>
    request<User>('PUT', `/api/admin/users/${id(userId)}/role`, { role }),
  setPositions: (userId: string, positions: Position[]) =>
    request<User>('PUT', `/api/admin/users/${id(userId)}/positions`, { positions }),
  setStamina: (userId: string, stamina: number | null) =>
    request<User>('PUT', `/api/admin/users/${id(userId)}/stamina`, { stamina }),
  deleteUser: (userId: string) => request<void>('DELETE', `/api/admin/users/${id(userId)}`),
  resetPassword: (userId: string) =>
    request<{ temporaryPassword: string }>('POST', `/api/admin/users/${id(userId)}/reset-password`),

  polls: (status: 'active' | 'closed') => request<Poll[]>('GET', `/api/polls?status=${status}`),
  createPoll: (input: CreatePollInput) => request<Poll>('POST', '/api/polls', input),
  vote: (pollId: string, optionId: string) => request<Poll>('POST', `/api/polls/${id(pollId)}/vote`, { optionId }),
  voteMotm: (gameId: string, playerId: string) => request<Game>('POST', `/api/games/${id(gameId)}/motm`, { playerId }),

  games: (status: 'upcoming' | 'past') => request<Game[]>('GET', `/api/games?status=${status}`),
  createGame: (input: GameInput) => request<Game>('POST', '/api/games', input),
  updateGame: (gameId: string, input: GameInput) => request<Game>('PUT', `/api/games/${id(gameId)}`, input),
  /** Nothing is saved. `keep` leaves the given teams as they are and only places whoever isn't on one. */
  suggestTeams: (gameId: string, current: { blue: string[]; white: string[] }, keep = false) =>
    request<{ blue: string[]; white: string[] }>('POST', `/api/games/${id(gameId)}/suggest-teams`, { ...current, keep }),
  settings: () => request<GroupSettings>('GET', '/api/settings'),
  updateSettings: (changes: { rematchCap?: number; teams?: TeamSettings; visibility?: Visibility }) => request<GroupSettings>('PUT', '/api/settings', changes),
  deleteGame: (gameId: string) => request<void>('DELETE', `/api/games/${id(gameId)}`),

  clubCatalog: () => request<ClubCatalog>('GET', '/api/clubs'),
  setMyClubs: (clubIds: string[]) => request<User>('PUT', '/api/clubs/mine', { clubIds }),
  clubFeed: (scope: 'mine' | 'group') => request<ClubFeed>('GET', `/api/clubs/feed?scope=${scope}`),

  directory: () => request<Directory>('GET', '/api/directory'),

  ratings: () => request<Ratings>('GET', '/api/ratings'),
  tasks: () => request<Tasks>('GET', '/api/tasks'),
  rateTask: (taskId: string, rating: number) => request<void>('POST', `/api/tasks/${id(taskId)}/rate`, { rating }),
  skipTask: (taskId: string) => request<void>('POST', `/api/tasks/${id(taskId)}/skip`),
  keepTask: (taskId: string) => request<void>('POST', `/api/tasks/${id(taskId)}/keep`),
  closeTask: (taskId: string) => request<void>('POST', `/api/tasks/${id(taskId)}/close`),
  closeAllTasks: () => request<{ closed: number; leftOpen: number }>('POST', '/api/tasks/close-all'),
  createEntry: (input: DirectoryInput) => request<DirectoryEntry>('POST', '/api/directory', input),
  updateEntry: (entryId: string, input: DirectoryInput) =>
    request<DirectoryEntry>('PUT', `/api/directory/${id(entryId)}`, input),
  deleteEntry: (entryId: string) => request<void>('DELETE', `/api/directory/${id(entryId)}`),
  unlinkedLocations: () => request<UnlinkedLocation[]>('GET', '/api/directory/unlinked-locations'),
  linkLocations: (turfId: string, locations: string[]) =>
    request<{ linked: number }>('POST', `/api/directory/${id(turfId)}/link`, { locations }),
};
