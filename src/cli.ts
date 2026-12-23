#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { aggregate, hiddenNames, type AggregateInput, type SummaryDay } from "./aggregate.ts";
import { AliasBook, assertNoLeaks, assertStatsSafe, DEFAULT_ALIAS_PATH, loadAliasConfig } from "./aliases.ts";
import { compact, renderCardSvg, svgToPng } from "./card.ts";
import { localClock } from "./clock.ts";
import { countCommits } from "./git.ts";
import { projectFor, type Project } from "./projects.ts";
import { listTranscripts, scanAll } from "./scan.ts";
import { readBedrock } from "./sources/bedrock.ts";
import { readCodex, readKiro, readOpencode } from "./sources/local-tools.ts";
import type { GuestRow, Stats } from "./types.ts";

const HELP = `Your year in Claude Code, from the history on this computer.

  cc-wrap [options]            read history, write stats.json and card.png
  cc-wrap card --stats <file>  draw the card from an existing stats.json

Options
  --year <yyyy>             year to cover (default: this year, or last year in January)
  --out <folder>            where to write files (default: output)
  --aliases <file>          alias list (default: ~/.config/cc-wrap/aliases.json)
  --claude-only             leave out models used in other tools
  --bedrock-region <name>   also count Bedrock calls in this AWS region, using your AWS login
  --time-zone <name>        such as Asia/Tokyo (default: this computer's)
  --help`;

function writeCard(stats: Stats, out: string, book: AliasBook): void {
  const svg = renderCardSvg(stats);
  assertNoLeaks("the card", svg, book.terms);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "card.png"), svgToPng(svg));
}

function readStats(path: string): Stats {
  const stats: Stats = JSON.parse(readFileSync(path, "utf8"));
  if (stats.schemaVersion !== 2) throw new Error("This stats file was made by a different version. Create it again with npm start.");
  return stats;
}

function readSummary(path: string): SummaryDay[] {
  if (!existsSync(path)) return [];
  const cache = JSON.parse(readFileSync(path, "utf8"));
  const models = new Map<string, string[]>((cache.dailyModelTokens ?? []).map((d: any) => [d.date, Object.keys(d.tokensByModel ?? {})]));
  return (cache.dailyActivity ?? []).map((d: any) => ({ day: d.date, sessions: d.sessionCount ?? 0, models: models.get(d.date) ?? [] }));
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      year: { type: "string" },
      out: { type: "string", default: "output" },
      aliases: { type: "string", default: DEFAULT_ALIAS_PATH },
      stats: { type: "string" },
      "claude-only": { type: "boolean", default: false },
      "bedrock-region": { type: "string" },
      "time-zone": { type: "string", default: Intl.DateTimeFormat().resolvedOptions().timeZone },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) return console.log(HELP);
  const out = resolve(values.out);
  const config = loadAliasConfig(resolve(values.aliases));
  const book = new AliasBook(config);

  if (positionals[0] === "card") {
    if (!values.stats) throw new Error("Add --stats <file> to say which stats to draw.");
    const stats = readStats(values.stats);
    writeCard(stats, out, book);
    return console.log(`Card saved to ${join(out, "card.png")}`);
  }
  if (positionals.length > 0) throw new Error(`Unknown command "${positionals[0]}". Try --help.`);

  const clock = localClock(values["time-zone"]);
  const today = clock(Date.now()).day;
  const thisYear = Number(today.slice(0, 4));
  const year = values.year ? Number(values.year) : today.slice(5, 7) === "01" ? thisYear - 1 : thisYear;
  if (!Number.isInteger(year) || year < 2025 || year > thisYear) throw new Error(`"${values.year}" is not a year this tool can cover.`);

  const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
  const projectsDir = join(claudeDir, "projects");
  if (!existsSync(projectsDir)) throw new Error(`No Claude Code history was found in ${claudeDir}.`);

  const files = await listTranscripts(projectsDir);
  console.log(`Reading ${files.length} transcripts...`);
  const scans = await scanAll(files);

  const seen = new Map<string, Project | null>();
  const cachedProjectFor = (cwd: string) => {
    if (!seen.has(cwd)) seen.set(cwd, projectFor(cwd));
    return seen.get(cwd)!;
  };
  for (const scan of scans) for (const reply of scan.replies) cachedProjectFor(reply.cwd);
  const repos = [...new Set([...seen.values()].filter((p) => p?.isRepo).map((p) => p!.path))];
  const commits = await countCommits(repos, config.myEmails ?? [], (at) => clock(at).day.startsWith(`${year}-`));

  const guests: GuestRow[] = [];
  const readers: [string, () => GuestRow[] | Promise<GuestRow[]>][] = values["claude-only"] ? [] : [
    ["Codex", () => readCodex(clock)],
    ["opencode", () => readOpencode(clock)],
    ["Kiro", () => readKiro(clock)],
  ];
  const region = values["bedrock-region"];
  if (region) readers.push(["Bedrock", () => readBedrock(region, `${year}-01-01`, today < `${year}-12-31` ? today : `${year}-12-31`, clock)]);
  for (const [name, read] of readers) {
    try {
      guests.push(...await read());
    } catch (error) {
      // Extras must not stop the main result, but a missing source has to be visible.
      console.warn(`Skipped ${name}: ${(error as Error).message.split("\n")[0]}`);
    }
  }

  const input: AggregateInput = {
    year, today, scans, guests, clock, book,
    summary: readSummary(join(claudeDir, "stats-cache.json")),
    commitsWithClaude: commits.reposRead > 0 ? commits.mine : null,
    projectFor: cachedProjectFor,
  };
  const stats = aggregate(input);
  assertStatsSafe(stats, book);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`);
  writeCard(stats, out, book);

  const t = stats.totals;
  console.log(`${t.activeDays} active days, ${t.sessions} sessions, ${compact(t.outputTokens)} output tokens, ${t.commitsWithClaude ?? "no"} commits, ${t.pullRequests} pull requests, ${t.subagents} sub-agents`);
  if (commits.others > 0) console.log(`Not counted: ${commits.others} Claude co-authored commits under other email addresses. Add your own to "myEmails" in the alias file.`);
  if (commits.reposFailed > 0) console.warn(`Could not read ${commits.reposFailed} git repositories.`);
  const badLines = scans.reduce((n, s) => n + s.badLines, 0);
  if (badLines > 0) console.warn(`Skipped ${badLines} unreadable transcript lines.`);
  if (config.aliases.length === 0) console.log(`No aliases are set, so projects appear as "Project 1", "Project 2" and so on.`);
  const { skills, mcpServers, subagents } = hiddenNames(input);
  if (skills.length > 0) console.log(`Shown as "Private skill": ${skills.join(", ")}`);
  if (mcpServers.length > 0) console.log(`Shown as "Private MCP": ${mcpServers.join(", ")}`);
  if (subagents.length > 0) console.log(`Shown as "Private sub-agent": ${subagents.join(", ")}`);
  if (skills.length + mcpServers.length + subagents.length > 0) console.log(`To show a name, add it to "showNames" in ${resolve(values.aliases)}`);
  console.log(`Saved stats.json and card.png in ${out}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
