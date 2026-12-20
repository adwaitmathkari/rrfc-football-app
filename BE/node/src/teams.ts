import { DEFAULT_RATING, type PlayerRating } from './ratings.js';
import { type Game, hasScore } from './repositories/games.js';
import type { Position, User } from './repositories/users.js';

/** What a suggestion weighs up. */
export const TEAM_ELEMENTS = ['skill', 'position', 'stamina', 'form', 'cohesion'] as const;
export type TeamElement = (typeof TEAM_ELEMENTS)[number];

export interface TeamSettings {
  /** How much an uneven split counts against a suggestion; always adds up to 100 */
  weights: Record<TeamElement, number>;
  /** Breaks ties between splits that are about equally fair, most important first */
  priority: TeamElement[];
  /** Games two players need together before their record counts (3–10) */
  cohesionMin: number;
}

export const DEFAULT_TEAM_SETTINGS: TeamSettings = {
  weights: { skill: 40, position: 25, stamina: 15, form: 10, cohesion: 10 },
  priority: ['skill', 'position', 'stamina', 'form', 'cohesion'],
  cohesionMin: 3,
};

export interface Teams {
  blue: string[];
  white: string[];
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * How well each pair does on the same team: win rate (draws count half) minus 50%, so −0.5 to +0.5.
 * Only pairs with at least `min` scored games together are in it. Two who swapped in a game were never
 * on the pitch together, so that game doesn't count for them. Same counting as Teammates & rivals.
 */
export function pairCohesion(games: Game[], min: number): Map<string, number> {
  const records = new Map<string, { games: number; points: number }>();
  for (const g of games) {
    if (!hasScore(g)) continue;
    const swaps = new Set((g.half ?? []).filter((s) => s.length === 2).map(([a, b]) => pairKey(a, b)));
    const blue = g.scoreTeam1 === g.scoreTeam2 ? 0.5 : g.scoreTeam1 > g.scoreTeam2 ? 1 : 0;
    for (const [team, points] of [[g.team1, blue], [g.team2, 1 - blue]] as const) {
      for (let i = 0; i < team.length; i++) {
        for (let j = i + 1; j < team.length; j++) {
          const key = pairKey(team[i], team[j]);
          if (swaps.has(key)) continue;
          const r = records.get(key) ?? { games: 0, points: 0 };
          r.games++;
          r.points += points;
          records.set(key, r);
        }
      }
    }
  }
  return new Map([...records].filter(([, r]) => r.games >= min).map(([key, r]) => [key, r.points / r.games - 0.5]));
}

/** One place on a team: a player, or two who swap and so always stay together. */
interface Spot {
  ids: string[];
  /** Added up over the players, each counted for the part of the game they play */
  skill: number;
  stamina: number;
  form: number;
  /** Main positions, in POSITIONS order */
  positions: number[];
}

const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'ATT'];

/** Every split is tried up to this many spots; beyond it, a large random sample. */
const TRY_ALL = 16;
const SAMPLE = 6000;
/** Splits this close to the fairest count as about equally fair (an ordinary random split scores about 100) */
const FAIR_MARGIN = 8;
/** Suggest teams, then Shuffle, goes through this many */
const OPTIONS = 6;
/** Two keepers in one team when each could have one: never worth it */
const NO_KEEPER = 10_000;
/**
 * An element's gap counts in full only once it's at least this big, so a squad that's already nearly
 * equal on something doesn't have the rest decided by tiny differences in it.
 */
const SMALLEST_GAP: Record<TeamElement, number> = { skill: 1, position: 1, stamina: 1.5, form: 0.15, cohesion: 0.03 };

/** Repeatable random numbers, so the same game gives the same suggestions to everyone. */
function seeded(text: string): () => number {
  let h = 1779033703;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 3432918353);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Input {
  game: Pick<Game, 'id' | 'players' | 'half'>;
  users: User[];
  ratings: Map<string, PlayerRating>;
  games: Game[];
  settings: TeamSettings;
}

/** Scores splits of one game's squad. */
function scorer({ game, users, ratings, games, settings }: Input) {
  const byId = new Map(users.map((u) => [u.id, u]));
  const set = game.players.flatMap((id) => byId.get(id)?.stamina ?? []);
  // Not set: the squad's average, so it neither helps nor hurts
  const averageStamina = set.length > 0 ? set.reduce((a, b) => a + b, 0) / set.length : 0;
  const halves = new Set((game.half ?? []).flat());
  const toSpot = (ids: string[]): Spot => {
    const total = (value: (id: string) => number) => ids.reduce((s, id) => s + value(id) * (halves.has(id) ? 0.5 : 1), 0);
    return {
      ids,
      skill: total((id) => ratings.get(id)?.base ?? DEFAULT_RATING),
      stamina: total((id) => byId.get(id)?.stamina ?? averageStamina),
      form: total((id) => ratings.get(id)?.form ?? 0),
      positions: POSITIONS.map((p) => total((id) => (byId.get(id)?.positions?.[0] === p ? 1 : 0))),
    };
  };
  const pairs = pairCohesion(games, settings.cohesionMin);
  const swapped = new Set((game.half ?? []).filter((s) => s.length === 2).map(([a, b]) => pairKey(a, b)));

  /** Average over every pair in the team; pairs without enough games count as neutral (0). */
  const cohesion = (team: Spot[]): number => {
    const ids = team.flatMap((s) => s.ids);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = pairKey(ids[i], ids[j]);
        if (swapped.has(key)) continue;
        count++;
        sum += pairs.get(key) ?? 0;
      }
    }
    return count > 0 ? sum / count : 0;
  };

  /**
   * How uneven a split is on each element. Skill, stamina and form compare totals, not averages, on
   * purpose: with an odd squad the extra player is an advantage, so the bigger side should be weaker.
   */
  const gaps = (blue: Spot[], white: Spot[]) => {
    const diff = (value: (s: Spot) => number) =>
      Math.abs(blue.reduce((sum, s) => sum + value(s), 0) - white.reduce((sum, s) => sum + value(s), 0));
    return {
      skill: diff((s) => s.skill),
      stamina: diff((s) => s.stamina),
      form: diff((s) => s.form),
      position: POSITIONS.reduce((sum, _, i) => sum + diff((s) => s.positions[i]), 0),
      cohesion: pairs.size > 0 ? Math.abs(cohesion(blue) - cohesion(white)) : 0,
    } satisfies Record<TeamElement, number>;
  };

  const missingKeeper = (blue: Spot[], white: Spot[]): boolean => {
    const keepers = (team: Spot[]) => team.filter((s) => s.positions[0] > 0).length;
    const [b, w] = [keepers(blue), keepers(white)];
    return b + w >= 2 && (b === 0 || w === 0);
  };

  return { toSpot, gaps, missingKeeper };
}

type Split = [Spot[], Spot[]];

const shuffle = <T>(list: T[], random: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** Splits with team sizes as even as they can be: all of them for a normal squad, else a random sample. */
function evenSplits(spots: Spot[], random: () => number): Split[] {
  const n = spots.length;
  const small = Math.floor(n / 2);
  // Which side is Blue, and which gets an extra player, is a coin toss
  const toss = ([a, b]: Split): Split => (random() < 0.5 ? [a, b] : [b, a]);
  const splits: Split[] = [];
  if (n <= TRY_ALL) {
    // The last spot is always in the second team, so each split comes up once and not again mirrored
    for (let mask = 0; mask < 1 << (n - 1); mask++) {
      const a = spots.filter((_, i) => mask & (1 << i));
      if (a.length === small || a.length === n - small) splits.push(toss([a, spots.filter((_, i) => !(mask & (1 << i)))]));
    }
    return splits;
  }
  const seen = new Set<string>();
  for (let t = 0; t < SAMPLE; t++) {
    const order = shuffle(spots.map((_, i) => i), random);
    const [a, b] = [order.slice(0, small), order.slice(small)].map((side) => side.sort((x, y) => x - y));
    const key = [a.join(), b.join()].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    splits.push(toss([a.map((i) => spots[i]), b.map((i) => spots[i])]));
  }
  return splits;
}

/**
 * Each element's gap divided by the squad's usual gap (what random teams would have), which puts all
 * five on one scale: a weight of 40 then counts four times as much as a weight of 10.
 */
function usualGaps(all: Record<TeamElement, number>[]): Record<TeamElement, number> {
  return Object.fromEntries(
    TEAM_ELEMENTS.map((e) => [e, Math.max(SMALLEST_GAP[e], all.reduce((s, g) => s + g[e], 0) / Math.max(1, all.length))]),
  ) as Record<TeamElement, number>;
}

const toIds = ([blue, white]: Split): Teams => ({ blue: blue.flatMap((s) => s.ids), white: white.flatMap((s) => s.ids) });

/** Same key for a split and its mirror image (Blue and White swapped). */
const splitKey = ({ blue, white }: Teams) => [[...blue].sort().join(), [...white].sort().join()].sort().join('|');

/**
 * Suggests fair teams. Finds the fairest splits by the group's weights, then orders the ones that are
 * about equally fair by the group's priority. Asking with a suggestion already on screen (`current`)
 * gives the next one, and after the last it starts over.
 */
export function suggestTeams(input: Input, current: Teams): Teams {
  const { weights, priority } = input.settings;
  const { toSpot, gaps, missingKeeper } = scorer(input);
  const random = seeded(input.game.id);
  const measured = evenSplits(spotsOf(input.game).map(toSpot), random).map((split) => ({ split, gaps: gaps(...split) }));
  const usual = usualGaps(measured.map((m) => m.gaps));
  const scored = measured.map(({ split, gaps: g }) => ({
    teams: split,
    gaps: g,
    score: TEAM_ELEMENTS.reduce((s, e) => s + (weights[e] * g[e]) / usual[e], 0) + (missingKeeper(...split) ? NO_KEEPER : 0),
  }));
  const best = scored.reduce((min, s) => Math.min(min, s.score), Infinity);
  // Priority compares in steps of a tenth of the usual gap; smaller differences pass to the next element
  const step = (s: (typeof scored)[number], e: TeamElement) => Math.round((s.gaps[e] / usual[e]) * 10);
  const options = scored
    .filter((s) => s.score <= best + FAIR_MARGIN)
    .sort((a, b) => {
      for (const e of priority) {
        if (weights[e] === 0) continue;
        const diff = step(a, e) - step(b, e);
        if (diff !== 0) return diff;
      }
      return a.score - b.score;
    })
    .slice(0, OPTIONS)
    .map((s) => toIds(s.teams));
  const at = options.findIndex((o) => splitKey(o) === splitKey(current));
  return options[(at + 1) % options.length] ?? { blue: [], white: [] };
}

/**
 * Keeps teams that are already set (a rematch) and adds whoever isn't on one, trying every way to place
 * them and keeping the fairest. Meant for a handful of players.
 */
export function placeNewcomers(input: Input, keep: Teams): Teams {
  const { weights } = input.settings;
  const { toSpot, gaps, missingKeeper } = scorer(input);
  const spots = spotsOf(input.game);
  // Two who swap but were kept on different sides are placed again, together
  const side = (s: string[]) => {
    const [b, w] = [keep.blue, keep.white].map((team) => s.some((id) => team.includes(id)));
    return b === w ? 'new' : b ? 'blue' : 'white';
  };
  const [blue, white, fresh] = ['blue', 'white', 'new'].map((where) => spots.filter((s) => side(s) === where).map(toSpot));
  const usual = usualGaps(evenSplits(spots.map(toSpot), seeded(input.game.id)).map((s) => gaps(...s)));
  let best = { score: Infinity, split: [blue, white] as Split };
  for (let mask = 0; mask < 1 << fresh.length; mask++) {
    const split: Split = [
      [...blue, ...fresh.filter((_, i) => mask & (1 << i))],
      [...white, ...fresh.filter((_, i) => !(mask & (1 << i)))],
    ];
    const g = gaps(...split);
    const uneven = Math.max(0, Math.abs(split[0].length - split[1].length) - 1);
    const score =
      TEAM_ELEMENTS.reduce((s, e) => s + (weights[e] * g[e]) / usual[e], 0) + (missingKeeper(...split) ? NO_KEEPER : 0) + uneven * NO_KEEPER;
    if (score < best.score) best = { score, split };
  }
  return toIds(best.split);
}

/** The squad as places on a team: two who swap come together. */
function spotsOf({ players, half = [] }: Input['game']): string[][] {
  const swaps = half.filter((s) => s.length === 2);
  const inSwap = new Set(swaps.flat());
  return [...swaps, ...players.filter((id) => !inSwap.has(id)).map((id) => [id])];
}
