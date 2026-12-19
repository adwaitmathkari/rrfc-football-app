import type { Game, Position } from '../api/types';
import { formatDate } from './format';
import { spotName, spotsOf } from './half';

type Line = 'DEF' | 'MID' | 'ATT';
const LINES: Line[] = ['DEF', 'MID', 'ATT'];

export interface Placed {
  id: string;
  /** Letter shown on the dot */
  role: 'G' | 'D' | 'M' | 'A';
  /** 0 = keeper, 1 = defence, 2 = midfield, 3 = attack */
  row: number;
}

/** Outfield shape (defence, midfield, attack) for each number of outfield players. */
const SHAPES: Record<number, [number, number, number]> = {
  1: [0, 1, 0], 2: [1, 0, 1], 3: [1, 1, 1], 4: [2, 1, 1], 5: [2, 2, 1], 6: [2, 3, 1],
  7: [3, 3, 1], 8: [3, 3, 2], 9: [3, 4, 2], 10: [4, 4, 2],
};
const shapeFor = (n: number): [number, number, number] => SHAPES[Math.min(n, 10)] ?? [0, 0, 0];

/** "6-a-side", "6v6", "7 a side" → 6 or 7. Null if the turf doesn't say. */
export function sideSize(format: string | null | undefined): number | null {
  const n = Number(format?.match(/\d+/)?.[0]);
  return n >= 3 && n <= 11 ? n : null;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Picks who starts when a team has more players than the format: a main keeper always starts (if the
 * team has one), the rest are picked at random. Returns starters and subs.
 */
export function pickStarters(ids: string[], size: number, positionsOf: (id: string) => Position[]) {
  if (ids.length <= size) return { starters: ids, subs: [] as string[] };
  const keepers = shuffle(ids.filter((id) => positionsOf(id)[0] === 'GK'));
  const keeper = keepers[0];
  const rest = shuffle(ids.filter((id) => id !== keeper));
  const starters = keeper ? [keeper, ...rest.slice(0, size - 1)] : rest.slice(0, size);
  return { starters, subs: ids.filter((id) => !starters.includes(id)) };
}

/** Most players in one line, so names still fit across the pitch. */
const MAX_IN_LINE = 4;

/**
 * Lays starters out in a formation that follows the team: one keeper (a main GK, else someone who lists
 * GK), then everyone in the line of their main position, so 2 defenders, 1 midfielder and 2 attackers
 * play 1-2-1-2. Players with no positions fill the line that's shortest against a usual shape, and a
 * line with more than 4 moves its extra players to another position they listed (or the next line).
 */
export function formation(starters: string[], positionsOf: (id: string) => Position[]): Placed[] {
  const keeper =
    starters.find((id) => positionsOf(id)[0] === 'GK') ?? (starters.length > 3 ? starters.find((id) => positionsOf(id).includes('GK')) : undefined);
  const outfield = starters.filter((id) => id !== keeper);
  const lineOf = new Map<string, number>();
  const count = () => [0, 1, 2].map((l) => [...lineOf.values()].filter((v) => v === l).length);

  for (const id of outfield) {
    const line = LINES.indexOf(positionsOf(id).find((p) => p !== 'GK') as Line);
    if (line >= 0) lineOf.set(id, line);
  }
  const usual = shapeFor(outfield.length);
  for (const id of outfield) {
    if (lineOf.has(id)) continue;
    const c = count();
    const gaps = usual.map((u, l) => u - c[l]);
    lineOf.set(id, gaps.indexOf(Math.max(...gaps)));
  }
  for (let guard = 0; guard < 20; guard++) {
    const c = count();
    const full = c.findIndex((n) => n > MAX_IN_LINE);
    if (full < 0) break;
    const inLine = outfield.filter((id) => lineOf.get(id) === full);
    const alt = inLine
      .map((id) => ({ id, to: LINES.indexOf(positionsOf(id).find((p) => p !== 'GK' && LINES.indexOf(p as Line) !== full) as Line) }))
      .find((m) => m.to >= 0 && c[m.to] < MAX_IN_LINE);
    if (alt) lineOf.set(alt.id, alt.to);
    else lineOf.set(inLine[inLine.length - 1], full === 2 ? 1 : full + 1);
  }

  const placed: Placed[] = keeper ? [{ id: keeper, role: 'G', row: 0 }] : [];
  for (const id of outfield) {
    const line = lineOf.get(id)!;
    placed.push({ id, role: (['D', 'M', 'A'] as const)[line], row: line + 1 });
  }
  return placed;
}

/** "1-2-1-2": keeper (if any), then each line that has players. */
export const shapeLabel = (placed: Placed[]) =>
  [0, 1, 2, 3].map((r) => placed.filter((p) => p.row === r).length).filter((n) => n > 0).join('-');

/** First names; a last initial is added where two players share a first name. */
export function shortNames(ids: string[], nameOf: (id: string) => string): Map<string, string> {
  const first = (id: string) => nameOf(id).trim().split(/\s+/)[0] ?? '';
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(first(id), (counts.get(first(id)) ?? 0) + 1);
  return new Map(
    ids.map((id) => {
      const parts = nameOf(id).trim().split(/\s+/);
      const short = (counts.get(parts[0]) ?? 0) > 1 && parts[1] ? `${parts[0]} ${parts[1][0]}.` : parts[0];
      return [id, short];
    }),
  );
}

/** One id per dot: two players who swap appear once, under the first one's id (the label names both). */
export interface LineupSide {
  placed: Placed[];
  subs: string[];
}

const W = 1080;
const H = 1440;
const BLUE = '#1e5bc6';
const FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Cuts text to fit maxWidth, ending with "…". */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/** Draws the match-day lineup: Blue attacking down from the top, White up from the bottom, subs below. */
export async function drawLineup(
  canvas: HTMLCanvasElement,
  game: Game,
  blue: LineupSide,
  white: LineupSide,
  nameOf: (id: string) => string,
  place: string,
  size: number,
): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const short = shortNames([...game.team1, ...game.team2], nameOf);
  const names = new Map(
    [game.team1, game.team2].flatMap((team) =>
      spotsOf(team, game.half).map((s) => [s[0], spotName(s, game.half, (id) => short.get(id) ?? '')] as const),
    ),
  );

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d1b33');
  bg.addColorStop(1, '#081226');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Header: crest, title, date and place, score if there is one
  // Same as the app bar: the whole logo on white with rounded corners, scaled up
  const crest = await loadImage('/logo.jpg');
  let textX = 60;
  if (crest) {
    const scale = 2.75; // app bar logo is 40px tall
    const pad = 2 * scale;
    const boxH = 40 * scale;
    const imgH = boxH - pad * 2;
    const imgW = (imgH * crest.naturalWidth) / crest.naturalHeight;
    const boxW = imgW + pad * 2;
    // CSS shrinks a corner radius that doesn't fit (24px on a 40px box), which gives the soft oval
    const want = 24 * scale;
    const radius = want * Math.min(1, boxW / (2 * want), boxH / (2 * want));
    const bx = 60;
    const by = 92 - boxH / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, radius);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    ctx.drawImage(crest, bx + pad, by + pad, imgW, imgH);
    ctx.restore();
    textX = bx + boxW + 28;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ff8a3d';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(`RRFC · ${size} v ${size}`, textX, 70);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText('Blue vs White', textX, 124);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `500 26px ${FONT}`;
  ctx.fillText(fit(ctx, `${formatDate(game.date)} · ${game.timeFrom} · ${place}`, game.score ? 780 - textX : W - 60 - textX), textX, 160);
  if (game.score) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(`${game.score.team1} – ${game.score.team2}`, W - 60, 124);
    ctx.textAlign = 'left';
  }

  // Pitch
  const px = 60;
  const py = 196;
  const pw = W - 120;
  const ph = 1060;
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#2f8a3e' : '#349543';
    ctx.fillRect(px, py + (ph / stripes) * i, pw, ph / stripes + 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.strokeRect(px, py, pw, ph);
  const mid = py + ph / 2;
  ctx.beginPath();
  ctx.moveTo(px, mid);
  ctx.lineTo(px + pw, mid);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, mid, 90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(W / 2, mid, 6, 0, Math.PI * 2);
  ctx.fill();
  for (const top of [true, false]) {
    const boxW = 460;
    const boxH = 150;
    const smallW = 220;
    const smallH = 56;
    const y = top ? py : py + ph - boxH;
    ctx.strokeRect(W / 2 - boxW / 2, y, boxW, boxH);
    ctx.strokeRect(W / 2 - smallW / 2, top ? py : py + ph - smallH, smallW, smallH);
    ctx.beginPath();
    ctx.arc(W / 2, top ? py + boxH : py + ph - boxH, 60, top ? 0.15 * Math.PI : 1.15 * Math.PI, top ? 0.85 * Math.PI : 1.85 * Math.PI);
    ctx.stroke();
  }

  // Players: rows from own goal towards halfway
  const half = ph / 2;
  const rowY = (row: number, rowsUsed: number[], top: boolean) => {
    const outfieldRows = rowsUsed.filter((r) => r > 0);
    const keeperY = 72;
    let offset = keeperY;
    if (row > 0) {
      const i = outfieldRows.indexOf(row);
      const startY = 200;
      const endY = half - 90;
      offset = outfieldRows.length === 1 ? (startY + endY) / 2 : startY + ((endY - startY) * i) / (outfieldRows.length - 1);
    }
    return top ? py + offset : py + ph - offset;
  };
  const drawSide = (side: LineupSide, top: boolean) => {
    const rowsUsed = [...new Set(side.placed.map((p) => p.row))].sort();
    for (const row of rowsUsed) {
      const inRow = side.placed.filter((p) => p.row === row);
      const gap = pw / inRow.length;
      inRow.forEach((p, i) => {
        // White faces up, so mirror left-right to keep it looking like two teams facing each other
        const x = px + gap * (top ? i + 0.5 : inRow.length - i - 0.5);
        const y = rowY(row, rowsUsed, top);
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(x, y, 34, 0, Math.PI * 2);
        ctx.fillStyle = top ? BLUE : '#ffffff';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 4;
        ctx.strokeStyle = top ? '#ffffff' : '#1d1d1f';
        ctx.stroke();
        ctx.fillStyle = top ? '#ffffff' : '#1d1d1f';
        ctx.font = `800 26px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.role, x, y + 1);
        ctx.textBaseline = 'alphabetic';
        const name = names.get(p.id) ?? '';
        const room = Math.min(gap - 16, 260);
        // Two names need more room: go a little smaller before cutting them short
        let fontSize = 26;
        do ctx.font = `700 ${fontSize}px ${FONT}`;
        while (ctx.measureText(name).width > room && name.includes(' / ') && --fontSize >= 18);
        const label = fit(ctx, name, room);
        const ly = y + 64;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.strokeText(label, x, ly);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, x, ly);
        ctx.shadowColor = 'transparent';
      });
    }
    ctx.textAlign = 'left';
  };
  drawSide(blue, true);
  drawSide(white, false);

  // Subs
  const subsY = py + ph + 50;
  const colW = pw / 2;
  for (const [i, side, team] of [
    [0, blue, 'Blue'],
    [1, white, 'White'],
  ] as const) {
    const label = `${team} · ${shapeLabel(side.placed)}`;
    const x = px + colW * i;
    ctx.fillStyle = i === 0 ? '#6f9cf0' : '#ffffff';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(label, x, subsY);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `500 26px ${FONT}`;
    const list = side.subs.length ? `Subs: ${side.subs.map((id) => names.get(id) ?? '').join(', ')}` : 'No subs';
    ctx.fillText(fit(ctx, list, colW - 30), x, subsY + 40);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = `500 20px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('Rolling subs', W - 60, H - 30);
  ctx.textAlign = 'left';
}

export const lineupPlace = (game: Game, turfName?: string) => turfName ?? game.location;

