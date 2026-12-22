// Draws the still share card as SVG, then as PNG. Fonts are bundled, so it works with no network.

import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import type { Stats } from "./types.ts";

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 72;
const INNER = WIDTH - MARGIN * 2;

const SURFACE = "#101820";
const INK = "#F4F1E8";
const MUTED = "#A3AFB8";
const RULE = "#2B3945";
// Checked for colour blindness in this order on SURFACE. Models take them in order of appearance.
const MODEL_COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500"];
const EXTRA_COLOR = "#7B8791";

const require = createRequire(import.meta.url);
const fontFiles = [
  "@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf",
  "@expo-google-fonts/bricolage-grotesque/500Medium/BricolageGrotesque_500Medium.ttf",
].map((f) => require.resolve(f));
const FONT = "Bricolage Grotesque";
const font = { fontFiles, loadSystemFonts: false, defaultFontFamily: FONT };

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface TextStyle {
  size: number;
  bold?: boolean;
  fill?: string;
  anchor?: "start" | "end";
}

function text(x: number, y: number, content: string, { size, bold = false, fill = INK, anchor = "start" }: TextStyle): string {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${bold ? 800 : 500}" fill="${fill}" text-anchor="${anchor}">${escapeXml(content)}</text>`;
}

/** Real rendered width, measured with the bundled font. */
export function textWidth(content: string, size: number, bold = false): number {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="400">${text(0, 200, content, { size, bold })}</svg>`;
  return new Resvg(svg, { font }).getBBox()?.width ?? 0;
}

/** The largest size, up to max, at which the text fits. */
function fitSize(content: string, max: number, width: number, bold = false): number {
  const actual = textWidth(content, max, bold);
  return actual <= width ? max : Math.floor((max * width) / actual);
}

export function compact(n: number): string {
  for (const [unit, suffix] of [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) {
    // 999,950 rounds up to 1000.0K, so move to the next unit slightly early.
    if (n >= unit * 0.99995 && n >= 10_000) {
      const v = n / unit;
      return `${v >= 99.95 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")}${suffix}`;
    }
  }
  return n.toLocaleString("en-US");
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const format = (day: string, options: Intl.DateTimeFormatOptions) => utc(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const plural = (n: number, one: string) => (n === 1 ? one : `${one}s`);

export function renderCardSvg(stats: Stats): string {
  const { totals } = stats;
  const parts: string[] = [];
  const add = (...items: string[]) => parts.push(...items);

  add(text(MARGIN, 108, `My ${stats.year} in Claude Code`, { size: 30, bold: true }));
  const [from, to] = [stats.period.from, stats.period.to].map((day) => format(day, { day: "numeric", month: "short" }));
  add(text(WIDTH - MARGIN, 108, from === to ? from : `${from} to ${to}`, { size: 26, fill: MUTED, anchor: "end" }));

  // Activity in January may simply continue from last year, so don't call it the start.
  const opening = stats.period.from.slice(5, 7) === "01" ? `This was my ${stats.year}.` : `It started in ${format(stats.period.from, { month: "long" })}.`;
  add(text(MARGIN, 226, opening, { size: fitSize(opening, 84, INNER - 10, true), bold: true }));

  // Hero number. Days that survive only in the summary file have no token counts, so say so.
  const hero = totals.outputTokens > 0 ? compact(totals.outputTokens) : compact(totals.activeDays);
  const since = stats.detailSince ? ` since ${format(stats.detailSince, { day: "numeric", month: "long" })}` : "";
  const heroLabel = totals.outputTokens > 0 ? `tokens written by Claude${since}` : `active ${plural(totals.activeDays, "day")}`;
  add(text(MARGIN - 6, 424, hero, { size: 190, bold: true }));
  add(text(MARGIN, 474, heroLabel, { size: 32, fill: MUTED }));

  const tiles: [string, string][] = [[compact(totals.activeDays), `active ${plural(totals.activeDays, "day")}`], [compact(totals.sessions), plural(totals.sessions, "session")]];
  if (totals.commitsWithClaude) tiles.push([compact(totals.commitsWithClaude), `Claude ${plural(totals.commitsWithClaude, "commit")}`]);
  if (totals.pullRequests > 0) tiles.push([compact(totals.pullRequests), plural(totals.pullRequests, "pull request")]);
  const tileWidth = INNER / tiles.length;
  add(`<rect x="${MARGIN}" y="522" width="${INNER}" height="2" fill="${RULE}"/>`);
  tiles.forEach(([value, label], i) => {
    const x = MARGIN + i * tileWidth;
    add(text(x, 596, value, { size: fitSize(value, 60, tileWidth - 20, true), bold: true }));
    add(text(x, 634, label, { size: fitSize(label, 25, tileWidth - 20), fill: MUTED }));
  });

  add(...modelChart(stats, 712));

  const facts: [string, string][] = [];
  if (stats.busiestDay) facts.push(["Busiest day", format(stats.busiestDay.date, { day: "numeric", month: "long" })]);
  const peak = stats.hours.indexOf(Math.max(...stats.hours));
  if (stats.hours[peak] > 0) facts.push(["Peak hour", `${String(peak).padStart(2, "0")}:00`]);
  facts.push(["Longest streak", `${totals.longestStreak} ${plural(totals.longestStreak, "day")}`]);
  add(`<rect x="${MARGIN}" y="1150" width="${INNER}" height="2" fill="${RULE}"/>`);
  facts.forEach(([label, value], i) => {
    const x = MARGIN + (i * INNER) / facts.length;
    add(text(x, 1196, label, { size: 25, fill: MUTED }));
    add(text(x, 1240, value, { size: fitSize(value, 38, INNER / facts.length - 20, true), bold: true }));
  });

  add(text(MARGIN, 1300, "Unofficial. Not affiliated with Anthropic.", { size: 20, fill: MUTED }));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="${WIDTH}" height="${HEIGHT}" fill="${SURFACE}"/>${parts.join("")}</svg>`;
}

/** Columns show active days per month, coloured by the model used on the most days. */
function modelChart(stats: Stats, top: number): string[] {
  const { months } = stats;
  const out = [text(MARGIN, top, "Days active each month, by most-used model", { size: 27, bold: true })];
  const barTop = top + 62;
  const barHeight = 180;
  const base = barTop + barHeight;
  const slot = INNER / months.length;
  const width = Math.min(slot - 8, 96);

  const leaders = months.map((m) => m.models[0]?.name ?? null);
  const order = [...new Set(leaders.filter((n) => n !== null))];
  const colorOf = (name: string | null) => (name === null ? RULE : MODEL_COLORS[order.indexOf(name)] ?? EXTRA_COLOR);
  const most = Math.max(...months.map((m) => m.activeDays), 1);

  months.forEach((m, i) => {
    const x = MARGIN + i * slot;
    const h = Math.max(4, (m.activeDays / most) * barHeight);
    const r = Math.min(4, h / 2);
    // Rounded at the data end only, square on the baseline.
    out.push(`<path d="M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="${colorOf(leaders[i])}"/>`);
    out.push(text(x, base - h - 10, String(m.activeDays), { size: 22, fill: MUTED }));
    out.push(text(x, base + 30, format(`${m.month}-01`, { month: "short" }), { size: 23, fill: MUTED }));
  });

  const labels = runLabels(leaders, slot) ?? legendLabels(order);
  for (const { name, x, row } of labels) {
    const y = base + 68 + row * 32;
    out.push(`<rect x="${x}" y="${y - 15}" width="14" height="14" rx="3" fill="${name === OTHERS ? EXTRA_COLOR : colorOf(name)}"/>`);
    out.push(text(x + 22, y, name, { size: 25, bold: true }));
  }

  const guests = topGuests(stats, 4);
  if (guests.length > 0) {
    const line = `Beyond Claude: ${guests.join(", ")}`;
    const rows = Math.max(0, ...labels.map((l) => l.row + 1));
    out.push(text(MARGIN, base + 68 + rows * 32 + 8, line, { size: fitSize(line, 25, INNER), fill: MUTED }));
  }
  return out;
}

interface ModelLabel {
  name: string;
  x: number;
  row: number;
}

const OTHERS = "Other models";
const MAX_ROWS = 3;
const labelWidth = (name: string) => textWidth(name, 25, true) + 22;

/** Names each run of months under its first column. Returns null if the names would not all fit. */
function runLabels(leaders: (string | null)[], slot: number): ModelLabel[] | null {
  if (new Set(leaders.filter((n) => n !== null)).size > MODEL_COLORS.length) return null;
  const rowEnds = Array<number>(MAX_ROWS).fill(0);
  const labels: ModelLabel[] = [];
  for (const [i, name] of leaders.entries()) {
    if (name === null || name === leaders[i - 1]) continue;
    const width = labelWidth(name);
    const x = Math.min(MARGIN + i * slot, WIDTH - MARGIN - width - 4);
    const row = rowEnds.findIndex((end) => x >= end);
    if (row === -1) return null;
    rowEnds[row] = x + width + 14;
    labels.push({ name, x, row });
  }
  return labels;
}

/** A plain legend: each coloured model once, and one shared entry for the rest. */
function legendLabels(order: string[]): ModelLabel[] {
  const names = order.slice(0, MODEL_COLORS.length);
  if (order.length > names.length) names.push(OTHERS);
  let x = MARGIN;
  let row = 0;
  return names.map((name) => {
    const width = labelWidth(name);
    if (x + width > WIDTH - MARGIN) {
      x = MARGIN;
      row++;
    }
    const label = { name, x, row };
    x += width + 28;
    return label;
  });
}

const CLAUDE_MODEL = /^(Opus|Sonnet|Haiku|Fable|Mythos) /;

/** Models from other companies, most days used first. Claude used in another tool is left out. */
export function topGuests(stats: Stats, count: number): string[] {
  const days = new Map<string, number>();
  for (const g of stats.months.flatMap((m) => m.guests)) if (!CLAUDE_MODEL.test(g.name)) days.set(g.name, (days.get(g.name) ?? 0) + g.days);
  return [...days].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, count).map(([name]) => name);
}

export function svgToPng(svg: string): Buffer {
  return new Resvg(svg, { font }).render().asPng();
}
