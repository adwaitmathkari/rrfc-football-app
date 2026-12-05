import { randomUUID } from 'node:crypto';
import { type Request, Router } from 'express';
import { currentUser, isAdminRole, requireAdmin } from '../auth/middleware.js';
import { checkIdParam, HttpError } from '../errors.js';
import {
  type DirectoryEntry,
  addAliases,
  createEntry,
  findEntryById,
  listEntries,
  replaceEntry,
  softDeleteEntry,
  toEntryDto,
} from '../repositories/directory.js';
import { listGames, setGameTurf } from '../repositories/games.js';
import { gameEndsAt, nowIso } from '../time.js';
import { directoryEntrySchema, linkLocationsSchema } from '../validation.js';

export const directoryRouter = Router();
directoryRouter.param('id', checkIdParam);

/** Points the given games at the turf (and its current name), a few writes at a time. */
async function linkGames(games: { id: string }[], turf: Pick<DirectoryEntry, 'id' | 'name'>): Promise<void> {
  for (let i = 0; i < games.length; i += 10) {
    await Promise.all(games.slice(i, i + 10).map((g) => setGameTurf(g.id, turf.id, turf.name)));
  }
}
const normalize = (location: string) => location.trim().toLowerCase().replace(/\s+/g, ' ');

/** Turfs and payment details: admins only (a wrong UPI ID sends money to the wrong person). Medical: anyone adds; creator or admin edits. */
function assertCanEdit(req: Request, entry: Pick<DirectoryEntry, 'kind' | 'createdBy'>) {
  if (isAdminRole(currentUser(req).role)) return;
  if (entry.kind === 'turf') throw new HttpError(403, 'Only admins can change turfs');
  if (entry.createdBy && entry.createdBy !== currentUser(req).userId) {
    throw new HttpError(403, 'Only the person who added this, or an admin, can change it');
  }
}

async function findOr404(id: string): Promise<DirectoryEntry> {
  const entry = await findEntryById(id);
  if (!entry) throw new HttpError(404, 'Entry not found');
  return entry;
}

/** Turfs sorted by how often the group has played there (then name), plus medical contacts by name. */
directoryRouter.get('/', async (_req, res) => {
  const [entries, games] = await Promise.all([listEntries(), listGames()]);
  const now = new Date();
  const stats = new Map<string, { count: number; last: string }>();
  for (const g of games) {
    // Only games already played count; upcoming ones would make "last played" a future date
    if (!g.turfId || gameEndsAt(g.date, g.timeTo) > now) continue;
    const s = stats.get(g.turfId) ?? { count: 0, last: '' };
    s.count += 1;
    if (g.date > s.last) s.last = g.date;
    stats.set(g.turfId, s);
  }
  const turfs = entries
    .filter((e) => e.kind === 'turf')
    .map((e) => ({ ...toEntryDto(e), playCount: stats.get(e.id)?.count ?? 0, lastPlayed: stats.get(e.id)?.last || null }))
    .sort((a, b) => b.playCount - a.playCount || a.name.localeCompare(b.name));
  const medical = entries
    .filter((e) => e.kind === 'medical')
    .map(toEntryDto)
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ turfs, medical });
});

directoryRouter.post('/', async (req, res) => {
  const fields = directoryEntrySchema.parse(req.body);
  const userId = currentUser(req).userId;
  assertCanEdit(req, { kind: fields.kind, createdBy: userId });
  const now = nowIso();
  const entry: DirectoryEntry = { ...fields, id: randomUUID(), status: 'active', createdBy: userId, createdAt: now, updatedAt: now };
  await createEntry(entry);
  res.status(201).json(toEntryDto(entry));
});

directoryRouter.put('/:id', async (req, res) => {
  const existing = await findOr404(String(req.params.id));
  assertCanEdit(req, existing);
  const fields = directoryEntrySchema.parse({ ...req.body, kind: existing.kind });
  const updated = await replaceEntry(existing, fields).catch((err: Error) => {
    if (err.name === 'ConditionalCheckFailedException') throw new HttpError(409, 'Someone else just changed this. Reload and try again.');
    throw err;
  });
  // Games keep a copy of the turf's name (shown in match history and by the Java backend); keep it current
  if (updated.kind === 'turf' && updated.name !== existing.name) {
    const linked = (await listGames()).filter((g) => g.turfId === updated.id);
    await linkGames(linked, updated);
  }
  res.json(toEntryDto(updated));
});

directoryRouter.delete('/:id', async (req, res) => {
  const existing = await findOr404(String(req.params.id));
  assertCanEdit(req, existing);
  if (existing.kind === 'turf' && (await listGames()).some((g) => g.turfId === existing.id)) {
    throw new HttpError(409, "Games are linked to this turf, so it can't be removed. Edit it instead; renaming updates those games too.");
  }
  await softDeleteEntry(existing.id);
  res.status(204).end();
});

/** Free-text locations on games that aren't linked to a turf yet, with how many games use each. */
directoryRouter.get('/unlinked-locations', requireAdmin, async (_req, res) => {
  const counts = new Map<string, { location: string; count: number }>();
  for (const g of await listGames()) {
    if (g.turfId) continue;
    const key = normalize(g.location);
    const c = counts.get(key) ?? { location: g.location.trim(), count: 0 };
    c.count += 1;
    counts.set(key, c);
  }
  res.json([...counts.values()].sort((a, b) => b.count - a.count || a.location.localeCompare(b.location)));
});

/** Links every unlinked game whose location matches one of `locations` (ignoring case/spaces) to this turf. */
directoryRouter.post('/:id/link', requireAdmin, async (req, res) => {
  const turf = await findOr404(String(req.params.id));
  if (turf.kind !== 'turf') throw new HttpError(400, 'Games can only be linked to a turf');
  const { locations } = linkLocationsSchema.parse(req.body);
  const wanted = new Set(locations.map(normalize));
  const games = (await listGames()).filter((g) => !g.turfId && wanted.has(normalize(g.location)));
  await linkGames(games, turf);
  const known = new Set((turf.aliases ?? []).map(normalize));
  await addAliases(turf.id, [...new Set(locations.map((l) => l.trim()))].filter((l) => !known.has(normalize(l))));
  res.json({ linked: games.length });
});
