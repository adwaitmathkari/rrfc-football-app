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
  Position,
  PublicUser,
  RegisterInput,
  Session,
  User,
} from './types';

const id = (value: string) => encodeURIComponent(value);

export const api = {
  register: (input: RegisterInput) => request<Session>('POST', '/api/auth/register', input),
  login: (email: string, password: string) => request<Session>('POST', '/api/auth/login', { email, password }),
  logout: () => request<void>('POST', '/api/auth/logout'),

  updateMe: (changes: { name?: string; positions?: Position[] }) => request<User>('PATCH', '/api/users/me', changes),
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
  settings: () => request<GroupSettings>('GET', '/api/settings'),
  updateSettings: (changes: Partial<GroupSettings>) => request<GroupSettings>('PUT', '/api/settings', changes),
  game: (gameId: string) => request<Game>('GET', `/api/games/${id(gameId)}`),
  addGoal: (gameId: string, team: 'team1' | 'team2', scorerId: string | null) =>
    request<Game>('POST', `/api/games/${id(gameId)}/goals`, { team, scorerId }),
  undoGoal: (gameId: string, goalId: string) => request<Game>('DELETE', `/api/games/${id(gameId)}/goals/${id(goalId)}`),
  fullTime: (gameId: string, fullTime: boolean) =>
    request<Game>('POST', `/api/games/${id(gameId)}/full-time`, { fullTime }),
  deleteGame: (gameId: string) => request<void>('DELETE', `/api/games/${id(gameId)}`),

  clubCatalog: () => request<ClubCatalog>('GET', '/api/clubs'),
  setMyClubs: (clubIds: string[]) => request<User>('PUT', '/api/clubs/mine', { clubIds }),
  clubFeed: (scope: 'mine' | 'group') => request<ClubFeed>('GET', `/api/clubs/feed?scope=${scope}`),

  directory: () => request<Directory>('GET', '/api/directory'),
  createEntry: (input: DirectoryInput) => request<DirectoryEntry>('POST', '/api/directory', input),
  updateEntry: (entryId: string, input: DirectoryInput) =>
    request<DirectoryEntry>('PUT', `/api/directory/${id(entryId)}`, input),
  deleteEntry: (entryId: string) => request<void>('DELETE', `/api/directory/${id(entryId)}`),
  unlinkedLocations: () => request<UnlinkedLocation[]>('GET', '/api/directory/unlinked-locations'),
  linkLocations: (turfId: string, locations: string[]) =>
    request<{ linked: number }>('POST', `/api/directory/${id(turfId)}/link`, { locations }),
};
