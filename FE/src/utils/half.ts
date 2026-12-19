/**
 * Half games. A game's `half` lists players who don't play the full game: [a, b] swap with each other
 * and share one spot on the team, [a] plays half with nobody to swap with. Everyone else plays it all.
 */
export type Half = string[][];

/** `ids` grouped into spots: two players who swap come together, everyone else on their own. */
export function spotsOf(ids: string[], half: Half = []): string[][] {
  const partnerOf = new Map(half.filter((s) => s.length === 2).flatMap(([a, b]) => [[a, b], [b, a]] as const));
  const seen = new Set<string>();
  const spots: string[][] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const partner = partnerOf.get(id);
    const spot = partner && ids.includes(partner) ? [id, partner] : [id];
    spot.forEach((x) => seen.add(x));
    spots.push(spot);
  }
  return spots;
}

/** How much of the game they play: 1 or 0.5. */
export const shareOf = (id: string, half: Half = []): number => (half.some((s) => s.includes(id)) ? 0.5 : 1);

/** Spots a team fills, e.g. "6" or "6½": players who swap fill one between them. */
export function spotCount(ids: string[], half?: Half): string {
  const n = ids.reduce((sum, id) => sum + shareOf(id, half), 0);
  return n % 1 === 0 ? String(n) : `${Math.floor(n) || ''}½`;
}

/** "Rahul / Dev" for a swap, "Rahul ½" for half a game alone, else just the name. */
export const spotName = (spot: string[], half: Half | undefined, nameOf: (id: string) => string): string =>
  spot.length === 2 ? spot.map(nameOf).join(' / ') : `${nameOf(spot[0])}${shareOf(spot[0], half) < 1 ? ' ½' : ''}`;
