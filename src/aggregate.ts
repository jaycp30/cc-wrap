// Combines everything into stats.json. Pure: it reads no files, so every rule here is testable.

import type { AliasBook } from "./aliases.ts";
import { longestStreak, type LocalTime } from "./clock.ts";
import { isAppTool, mcpServerId, modelName, publicMcp, publicSkill, publicSubagent, skillId, toolName } from "./names.ts";
import type { Project } from "./projects.ts";
import { mergeReply } from "./scan.ts";
import type { FileScan, GuestRow, GuestSource, GuestUse, ModelUse, MonthStats, Reply, Stats } from "./types.ts";

/** One day from ~/.claude/stats-cache.json, used for days whose transcripts were deleted. */
export interface SummaryDay {
  day: string;
  sessions: number;
  models: string[];
}

export interface AggregateInput {
  year: number;
  today: string;
  scans: FileScan[];
  summary: SummaryDay[];
  guests: GuestRow[];
  commitsWithClaude: number | null;
  clock: (instant: string) => LocalTime;
  projectFor: (cwd: string) => Project | null;
  book: AliasBook;
}

// Fewer calls than this in a month is a test, not use. Codex and Kiro rows are whole
// conversations, so one is enough. The other two count single calls.
const MIN_MONTHLY_USES: Record<GuestSource, number> = { Codex: 1, Kiro: 1, opencode: 5, Bedrock: 5 };

const sum = <T>(items: T[], pick: (item: T) => number) => items.reduce((total, item) => total + pick(item), 0);

function groupBy<T>(items: Iterable<T>, key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

export function mergeScans(scans: FileScan[]): Reply[] {
  const replies = new Map<string, Reply>();
  for (const scan of scans) {
    for (const reply of scan.replies) {
      const earlier = replies.get(reply.key);
      replies.set(reply.key, earlier ? mergeReply(earlier, reply) : reply);
    }
  }
  return [...replies.values()];
}

export function aggregate(input: AggregateInput): Stats {
  const { year, clock } = input;
  const inYear = yearFilter(input);

  const replies = mergeScans(input.scans).map((r) => ({ ...r, ...clock(r.ts) })).filter((r) => inYear(r.day));
  const detailDays = new Set(replies.map((r) => r.day));
  const summary = input.summary.filter((s) => inYear(s.day) && !detailDays.has(s.day));
  const activeDays = new Set([...detailDays, ...summary.map((s) => s.day)]);
  if (activeDays.size === 0) throw new Error(`No Claude Code activity was found for ${year}.`);

  const days = [...activeDays].sort();
  const firstDetail = [...detailDays].sort()[0] ?? null;

  const repliesByDay = groupBy(replies, (r) => r.day);
  const busiest = [...repliesByDay].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0];

  const hours = Array<number>(24).fill(0);
  for (const r of replies) hours[r.hour]++;

  const tools = new Map(input.scans.flatMap((s) => s.tools).map((t) => [t.id, t]));
  const toolGroups = groupBy([...tools.values()].filter((t) => !isAppTool(t.name) && inYear(clock(t.ts).day)), (t) => toolName(t.name));

  const prs = new Set(input.scans.flatMap((s) => s.prs).filter((p) => inYear(clock(p.ts).day)).map((p) => p.url));
  const { projects, count: projectCount } = labelProjects(replies, input);

  return {
    schemaVersion: 2,
    year,
    period: { from: days[0], to: days[days.length - 1] },
    detailSince: summary.some((s) => firstDetail === null || s.day < firstDetail) ? firstDetail : null,
    totals: {
      activeDays: activeDays.size,
      longestStreak: longestStreak(activeDays),
      sessions: new Set(replies.map((r) => r.sessionId)).size + sum(summary, (s) => s.sessions),
      replies: replies.length,
      outputTokens: sum(replies, (r) => r.output),
      inputTokens: sum(replies, (r) => r.input),
      cacheReadTokens: sum(replies, (r) => r.cacheRead),
      cacheWriteTokens: sum(replies, (r) => r.cacheWrite),
      projects: projectCount,
      pullRequests: prs.size,
      subagents: callsInYear(input, input.scans.flatMap((s) => s.subagents)).length,
      commitsWithClaude: input.commitsWithClaude,
    },
    months: monthStats(replies, summary, input.guests.filter((g) => inYear(g.day)), activeDays),
    busiestDay: busiest ? { date: busiest[0], replies: busiest[1].length } : null,
    hours,
    tools: [...toolGroups].map(([name, uses]) => ({ name, uses: uses.length })).sort((a, b) => b.uses - a.uses).slice(0, 8),
    skills: labelled(topSkills(input), "Private skill"),
    mcpServers: labelled(topMcpServers(input), "Private MCP"),
    subagents: labelled(topSubagents(input), "Private sub-agent"),
    projects: projects.slice(0, 5),
  };
}

const yearFilter = ({ year, today }: AggregateInput) => (day: string) => day.startsWith(`${year}-`) && day <= today;

interface Call { id: string; name: string; ts: string }

/** Resumed sessions copy earlier calls, so each call id counts once. */
function callsInYear(input: AggregateInput, calls: Call[]): Call[] {
  const inYear = yearFilter(input);
  return [...new Map(calls.map((c) => [c.id, c])).values()].filter((c) => inYear(input.clock(c.ts).day));
}

interface Ranked { id: string; label: string | null; uses: number }

/** The ten most used. A null label means the name is neither public nor approved by the user. */
function topTen(input: AggregateInput, calls: Call[], idOf: (name: string) => string | null, publicName: (id: string) => string | null): Ranked[] {
  const used = callsInYear(input, calls).map((c) => idOf(c.name)).filter((id) => id !== null)
    .map((id) => ({ id, label: input.book.shownName(id) ?? publicName(id) }));
  // One product can be set up under several names, so names with the same label count together.
  return [...groupBy(used, ({ id, label }) => (label === null ? `hidden:${id}` : `shown:${label}`)).values()]
    .map((group) => ({ ...group[0], uses: group.length }))
    .sort((a, b) => b.uses - a.uses || a.id.localeCompare(b.id))
    .slice(0, 10);
}

const topSkills = (input: AggregateInput) => topTen(input, input.scans.flatMap((s) => s.skills), skillId, publicSkill);
const topMcpServers = (input: AggregateInput) => topTen(input, input.scans.flatMap((s) => s.tools), mcpServerId, publicMcp);
const topSubagents = (input: AggregateInput) => topTen(input, input.scans.flatMap((s) => s.subagents), skillId, publicSubagent);

function labelled(ranked: Ranked[], fallback: string): { name: string; uses: number }[] {
  let hidden = 0;
  return ranked.map(({ label, uses }) => ({ name: label ?? `${fallback} ${++hidden}`, uses }));
}

/** Real names behind the "Private" labels. For the user's own terminal only, never for an export. */
export function hiddenNames(input: AggregateInput): { skills: string[]; mcpServers: string[]; subagents: string[] } {
  const hidden = (ranked: Ranked[]) => ranked.filter((r) => r.label === null).map((r) => r.id);
  return { skills: hidden(topSkills(input)), mcpServers: hidden(topMcpServers(input)), subagents: hidden(topSubagents(input)) };
}

type DatedReply = Reply & LocalTime;

function labelProjects(replies: DatedReply[], input: AggregateInput): { projects: Stats["projects"]; count: number } {
  const pathOf = new Map<string, string | null>();
  const repos = new Set<string>();
  for (const { cwd } of replies) {
    if (pathOf.has(cwd)) continue;
    const project = input.projectFor(cwd);
    pathOf.set(cwd, project?.path ?? null);
    if (project?.isRepo) repos.add(`path:${project.path}`);
  }

  // Several repositories of one client share an alias, so they count as one project.
  const groups = groupBy(replies.filter((r) => pathOf.get(r.cwd)), (r) => {
    const path = pathOf.get(r.cwd)!;
    const alias = input.book.aliasFor(path);
    return alias === null ? `path:${path}` : `alias:${alias}`;
  });
  // Claude Code can run in any folder, so only repositories and aliased clients count as projects.
  const count = [...groups.keys()].filter((key) => key.startsWith("alias:") || repos.has(key)).length;
  let unnamed = 0;
  const projects = [...groups]
    .map(([key, group]) => ({ key, days: new Set(group.map((r) => r.day)).size, replies: group.length }))
    .sort((a, b) => b.replies - a.replies)
    .map(({ key, ...rest }) => ({
      label: key.startsWith("alias:") ? key.slice("alias:".length) : `Project ${++unnamed}`, ...rest,
    }));
  return { projects, count };
}

function monthStats(replies: DatedReply[], summary: SummaryDay[], guests: GuestRow[], activeDays: Set<string>): MonthStats[] {
  const monthOf = (day: string) => day.slice(0, 7);
  const repliesByMonth = groupBy(replies, (r) => monthOf(r.day));
  const summaryByMonth = groupBy(summary, (s) => monthOf(s.day));
  const guestsByMonth = groupBy(guests, (g) => monthOf(g.day));
  const daysByMonth = groupBy(activeDays, monthOf);

  const months: MonthStats[] = [];
  const first = [...daysByMonth.keys()].sort()[0];
  const last = [...daysByMonth.keys()].sort().at(-1)!;
  // Include quiet months in between, so a gap in the year stays visible.
  for (let month = first; month <= last; month = nextMonth(month)) {
    const own = repliesByMonth.get(month) ?? [];
    months.push({
      month,
      activeDays: daysByMonth.get(month)?.length ?? 0,
      replies: own.length,
      outputTokens: sum(own, (r) => r.output),
      models: modelUse(own, summaryByMonth.get(month) ?? []),
      guests: guestUse(guestsByMonth.get(month) ?? []),
    });
  }
  return months;
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

function modelUse(replies: DatedReply[], summary: SummaryDay[]): ModelUse[] {
  const uses = [
    ...replies.map((r) => ({ name: modelName(r.model), day: r.day, replies: 1 })),
    ...summary.flatMap((s) => s.models.map((m) => ({ name: modelName(m), day: s.day, replies: 0 }))),
  ].filter((u) => u.name !== null);
  return [...groupBy(uses, (u) => u.name!)]
    .map(([name, group]) => ({ name, days: new Set(group.map((u) => u.day)).size, replies: sum(group, (u) => u.replies) }))
    .sort((a, b) => b.days - a.days || b.replies - a.replies);
}

function guestUse(rows: GuestRow[]): GuestUse[] {
  const named = rows.map((r) => ({ ...r, name: modelName(r.model) })).filter((r) => r.name !== null);
  const real = [...groupBy(named, (r) => `${r.source}|${r.name}`).values()]
    .filter((group) => sum(group, (r) => r.uses) >= MIN_MONTHLY_USES[group[0].source])
    .flat();
  // opencode can call Bedrock, so one day may appear in both. Counting distinct days avoids doubling it.
  return [...groupBy(real, (r) => r.name!)]
    .map(([name, group]) => ({
      name, days: new Set(group.map((r) => r.day)).size, sources: [...new Set(group.map((r) => r.source))].sort(),
    }))
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}
