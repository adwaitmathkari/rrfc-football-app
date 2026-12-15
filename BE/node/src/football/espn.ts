/**
 * Club fixtures and results from ESPN's public JSON feed (the one espn.com itself uses).
 * It needs no API key, but it is unofficial and undocumented, so everything ESPN-specific
 * lives in this file: if the feed changes or goes away, only this file needs replacing.
 * Responses are cached in memory; on AWS that's per warm Lambda instance, which is plenty
 * for a group of friends.
 */

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const FETCH_TIMEOUT_MS = 5_000;
const SCHEDULE_TTL_MS = 5 * 60_000;
// While a club is playing, refresh often enough for the score to feel live
const LIVE_TTL_MS = 60_000;
// A game that kicked off this long ago is surely over, even if ESPN hasn't updated its state
const MAX_GAME_LENGTH_MS = 3 * 60 * 60_000;
// After ESPN fails for a key, don't ask again for this long; serve the last copy (or fail fast) meanwhile
const FAILURE_BACKOFF_MS = 60_000;
const CATALOG_TTL_MS = 24 * 60 * 60_000;

/** Clubs can be picked from these leagues; their cup and European games show up too. */
export const LEAGUES = [
  { slug: 'eng.1', name: 'Premier League' },
  { slug: 'esp.1', name: 'LaLiga' },
  { slug: 'ger.1', name: 'Bundesliga' },
  { slug: 'ita.1', name: 'Serie A' },
  { slug: 'fra.1', name: 'Ligue 1' },
] as const;

/** Competitive games only: domestic leagues and cups of these countries, and UEFA/FIFA club competitions. */
const COUNTRY_PREFIXES = ['eng.', 'esp.', 'ger.', 'ita.', 'fra.', 'uefa.', 'fifa.cwc'];
const isCompetitive = (slug: string) =>
  COUNTRY_PREFIXES.some((p) => slug.startsWith(p)) && !slug.includes('friendly') && !/\.w\./.test(slug);

export interface Club {
  id: string;
  name: string;
  shortName: string;
  league: string;
}

export interface Side {
  id: string;
  name: string;
  shortName: string;
  score: number | null;
  winner: boolean;
}

export interface Match {
  id: string;
  /** ISO kick-off time (UTC) */
  date: string;
  competition: string;
  /** e.g. "Fourth Round" for cups; null for league games */
  round: string | null;
  home: Side;
  away: Side;
  state: 'pre' | 'in' | 'post';
  /** Short status such as "FT", "AET", "Postponed", or the live minute */
  status: string;
}

class Cache<T> {
  private entries = new Map<string, { at: number; value: T }>();
  private inflight = new Map<string, Promise<T>>();
  private failedAt = new Map<string, number>();

  /** `ttlFor` lets a value choose a shorter life, e.g. a schedule with a game in progress. */
  constructor(
    private readonly ttlMs: number,
    private readonly ttlFor: (value: T) => number = () => ttlMs,
  ) {}

  /**
   * Fresh value, else refetch; if the refetch fails, a stale value beats an error.
   * A recent failure isn't retried straight away, so an ESPN outage can't make every request wait on timeouts.
   */
  async get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && Date.now() - hit.at < this.ttlFor(hit.value)) return hit.value;
    if (Date.now() - (this.failedAt.get(key) ?? 0) < FAILURE_BACKOFF_MS) {
      if (hit) return hit.value;
      throw new Error(`ESPN failed recently for ${key}; not retrying yet`);
    }
    let pending = this.inflight.get(key);
    if (!pending) {
      pending = load().finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    try {
      const value = await pending;
      this.entries.set(key, { at: Date.now(), value });
      this.failedAt.delete(key);
      return value;
    } catch (err) {
      this.failedAt.set(key, Date.now());
      if (hit) return hit.value;
      throw err;
    }
  }
}

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`${BASE}/${path}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`ESPN ${path} returned ${res.status}`);
  return res.json();
}

// Minimal shapes of the parts of ESPN's responses we read
interface EspnTeam {
  id: string;
  displayName: string;
  shortDisplayName?: string;
}
interface EspnTeamsResponse {
  sports?: { leagues?: { teams?: { team: EspnTeam }[] }[] }[];
}
interface EspnCompetitor {
  homeAway: 'home' | 'away';
  winner?: boolean;
  team: EspnTeam;
  score?: { value?: number } | string;
}
interface EspnEvent {
  id: string;
  date: string;
  league?: { slug?: string; abbreviation?: string; name?: string };
  seasonType?: { name?: string };
  competitions?: {
    competitors?: EspnCompetitor[];
    status?: {
      displayClock?: string;
      type?: { state?: string; completed?: boolean; shortDetail?: string; description?: string };
    };
  }[];
}
interface EspnScheduleResponse {
  events?: EspnEvent[];
}

const catalogCache = new Cache<Club[]>(CATALOG_TTL_MS);
const scheduleCache = new Cache<Match[]>(SCHEDULE_TTL_MS, (matches) => {
  const now = Date.now();
  // In progress, or kicking off before the normal cache would expire
  const busy = matches.some(
    (m) => m.state === 'in' || (m.state === 'pre' && Date.parse(m.date) - now < SCHEDULE_TTL_MS && Date.parse(m.date) > now - MAX_GAME_LENGTH_MS),
  );
  return busy ? LIVE_TTL_MS : SCHEDULE_TTL_MS;
});

/** Every club in the supported leagues, by league then name. */
export function clubCatalog(): Promise<Club[]> {
  return catalogCache.get('all', async () => {
    const perLeague = await Promise.all(
      LEAGUES.map(async (league) => {
        const data = (await getJson(`${league.slug}/teams`)) as EspnTeamsResponse;
        return (data.sports?.[0]?.leagues?.[0]?.teams ?? []).map(({ team }) => ({
          id: team.id,
          name: team.displayName,
          shortName: team.shortDisplayName ?? team.displayName,
          league: league.name,
        }));
      }),
    );
    const clubs = perLeague.flat().sort((a, b) => a.name.localeCompare(b.name));
    if (clubs.length === 0) throw new Error('ESPN returned no clubs');
    return clubs;
  });
}

function scoreOf(c: EspnCompetitor): number | null {
  const raw = typeof c.score === 'string' ? Number(c.score) : c.score?.value;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

type EspnStatus = NonNullable<NonNullable<EspnEvent['competitions']>[number]['status']>;

/** Live minute, "FT"/"AET"/"Pens", or "Postponed" etc.; empty for normally scheduled games (the app shows the time). */
function statusOf(state: Match['state'], status: EspnStatus | undefined): string {
  if (state === 'in') return status?.displayClock ?? 'Live';
  if (state === 'post') return status?.type?.shortDetail ?? 'FT';
  const description = status?.type?.description;
  return description && description !== 'Scheduled' ? description : '';
}

function toMatch(e: EspnEvent): Match | null {
  const slug = e.league?.slug ?? '';
  const comp = e.competitions?.[0];
  const home = comp?.competitors?.find((c) => c.homeAway === 'home');
  const away = comp?.competitors?.find((c) => c.homeAway === 'away');
  if (!isCompetitive(slug) || !comp || !home || !away) return null;
  const rawState = comp.status?.type?.state;
  const state = rawState === 'in' || rawState === 'post' ? rawState : 'pre';
  const side = (c: EspnCompetitor): Side => ({
    id: c.team.id,
    name: c.team.displayName,
    shortName: c.team.shortDisplayName ?? c.team.displayName,
    // Postponed and abandoned games end up "post" without being completed; their 0–0 isn't a result
    score: state === 'in' || (state === 'post' && comp.status?.type?.completed !== false) ? scoreOf(c) : null,
    winner: c.winner ?? false,
  });
  const round = e.seasonType?.name ?? null;
  return {
    id: e.id,
    date: e.date,
    competition: e.league?.abbreviation ?? e.league?.name ?? slug,
    // League games' "season type" is just the season name, so only cups and Europe get a round
    round: round && !/\d{4}/.test(round) ? round : null,
    home: side(home),
    away: side(away),
    state,
    status: statusOf(state, comp.status),
  };
}

/** A club's competitive games this season: results and upcoming fixtures, oldest first. */
export function clubSchedule(clubId: string): Promise<Match[]> {
  return scheduleCache.get(clubId, async () => {
    const id = encodeURIComponent(clubId);
    const [results, fixtures] = (await Promise.all([
      getJson(`all/teams/${id}/schedule`),
      getJson(`all/teams/${id}/schedule?fixture=true`),
    ])) as EspnScheduleResponse[];
    const byId = new Map<string, Match>();
    for (const e of [...(results.events ?? []), ...(fixtures.events ?? [])]) {
      const m = toMatch(e);
      if (m) byId.set(m.id, m);
    }
    return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  });
}
