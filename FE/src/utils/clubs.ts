/** Small club crest from ESPN's image resizer (the full-size crest is 500px). */
export const crestUrl = (clubId: string, size = 64): string =>
  `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${encodeURIComponent(clubId)}.png&w=${size}&h=${size}`;

const dayKey = (d: Date) => d.toDateString();

/** "Today", "Tomorrow", "Yesterday", else "Thu 10 Dec" — in the viewer's time zone. */
export function relativeDay(d: Date): string {
  const today = new Date();
  const offset = (days: number) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days));
  if (dayKey(d) === offset(0)) return 'Today';
  if (dayKey(d) === offset(1)) return 'Tomorrow';
  if (dayKey(d) === offset(-1)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Today, 1:30 am" */
export const kickOff = (iso: string): string => {
  const d = new Date(iso);
  return `${relativeDay(d)}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
