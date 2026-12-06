/** Small club crest from ESPN's image resizer (the full-size crest is 500px). */
export const crestUrl = (clubId: string, size = 64): string =>
  `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${encodeURIComponent(clubId)}.png&w=${size}&h=${size}`;
