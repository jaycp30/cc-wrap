#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { aggregate, hiddenNames, type AggregateInput, type SummaryDay } from "./aggregate.ts";
import { AliasBook, assertNoLeaks, assertStatsSafe, DEFAULT_ALIAS_PATH, loadAliasConfig } from "./aliases.ts";
import { askClaude, checkLines, fingerprint, finishLines, readReply, replySchema, safePrompt, systemPrompt, TONES, type Lines, type Tone } from "./captions.ts";
import { compact, renderCardSvg, svgToPng } from "./card.ts";
import { localClock } from "./clock.ts";
import { countCommits } from "./git.ts";
import { DEFAULT_MIX, mixes, VIDEO_DIR, type Mix } from "./mixes.ts";
import { projectFor, type Project } from "./projects.ts";
import { listTranscripts, scanAll } from "./scan.ts";
import { showResults } from "./show.ts";
import { readBedrock } from "./sources/bedrock.ts";
import { readCodex, readKiro, readOpencode } from "./sources/local-tools.ts";
import type { GuestRow, Stats } from "./types.ts";
import { pictureFor, renderVideo, videoProblem, videoText } from "./video.ts";

const HELP = `Your year in Claude Code, from the history on this computer.

  cc-wrap [options]             read history, write stats.json, card.png and video.mp4
  cc-wrap card --stats <file>   draw the card from an existing stats.json
  cc-wrap video --stats <file>  make the video from an existing stats.json
  cc-wrap show                  show the card and video on a page only this computer can open

Options
  --year <yyyy>             year to cover (default: this year, or last year in January)
  --out <folder>            where to write files (default: output)
  --aliases <file>          alias list (default: ~/.config/cc-wrap/aliases.json)
  --design <name>           how the video looks: pink (default), arcade, flyer, mint, sunny, cinematic, anime or chronicle (the last three take longer)
  --music <name>            original, random, or a style and song number: punk-10 (default), 8bit-8, techno-7
  --ai-captions             let Claude rewrite the video's captions, through your own Claude Code login
  --tone <name>             how those captions sound: warm (default), dry or hype
  --captions <file>         with "video": use the captions in this file, such as a saved captions.json
  --port <number>           with "show": which port the page uses (default: 8080)
  --no-video                skip the video, which takes a minute or more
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

interface CaptionChoice { file?: string; ai: boolean; replyFile?: string; tone: Tone }
interface MixChoice { mix: Mix; pictures?: string }

async function writeCaptionRequest(stats: Stats, folder: string, book: AliasBook, tone: Tone): Promise<void> {
  const { slots, facts } = await videoText(stats);
  let prompt: string;
  try {
    prompt = safePrompt(slots, facts, book.terms);
  } catch (error) {
    console.warn(`Claude won't be asked for captions. ${(error as Error).message}`);
    return;
  }
  writeFileSync(join(folder, "prompt.json"), prompt);
  // Only read by run.sh 0.3.0 and older, which download the latest image.
  writeFileSync(join(folder, "system.txt"), systemPrompt(tone));
  writeFileSync(join(folder, "schema.json"), replySchema(slots));
}

async function captionLines(stats: Stats, out: string, book: AliasBook, choice: CaptionChoice): Promise<Lines> {
  if (!choice.file && !choice.ai && !choice.replyFile) return {};
  const { slots, facts } = await videoText(stats);
  if (choice.file) return checkLines(JSON.parse(readFileSync(choice.file, "utf8")), slots, facts, book.terms);

  let reply: Record<string, unknown>;
  try {
    if (choice.replyFile) {
      reply = readReply(readFileSync(choice.replyFile, "utf8"));
    } else {
      const prompt = safePrompt(slots, facts, book.terms);
      console.log("Asking Claude for captions. Only totals and names the video may show are sent.");
      reply = await askClaude(systemPrompt(choice.tone), prompt, slots);
    }
  } catch (error) {
    console.warn(`Using the built-in captions: ${(error as Error).message}.`);
    return {};
  }
  const { lines, dropped } = finishLines(reply, slots, facts, book.terms);
  for (const reason of dropped) console.warn(`Kept a built-in caption. ${reason}.`);
  const all = { madeFor: fingerprint(slots, facts), ...Object.fromEntries(slots.map((s) => [s.scene, lines[s.scene] ?? s.line])) };
  const path = join(out, "captions.json"), text = `${JSON.stringify(all, null, 2)}\n`;
  if (existsSync(path)) {
    if (readFileSync(path, "utf8") === text) return lines;
    renameSync(path, join(out, "captions.previous.json"));
  }
  writeFileSync(path, text);
  console.log(`Captions saved to ${path}`);
  return lines;
}

async function writeVideo(stats: Stats, out: string, book: AliasBook, choice: CaptionChoice, { mix, pictures }: MixChoice): Promise<void> {
  assertStatsSafe({ ...stats, projects: [] }, book);
  const problem = videoProblem();
  if (problem) throw new Error(problem);
  mkdirSync(out, { recursive: true });
  const { songName, isFilm } = await mixes();
  console.log(`Music: ${songName(mix.music)}. To get it again: --music ${mix.music}`);
  if (pictureFor(pictures, mix)) {
    console.log("Changing the music...");
    await renderVideo(stats, {}, join(out, "video.mp4"), mix, pictures);
  } else {
    const lines = await captionLines(stats, out, book, choice);
    const time = isFilm(mix.design) ? "4 to 8 minutes in Docker" : "about a minute, or a few minutes in Docker";
    console.log(`Making the video. This takes ${time}...`);
    await renderVideo(stats, lines, join(out, "video.mp4"), mix, pictures);
  }
  console.log(`Video saved to ${join(out, "video.mp4")}`);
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
      design: { type: "string", default: DEFAULT_MIX.design },
      music: { type: "string", default: DEFAULT_MIX.music },
      "ai-captions": { type: "boolean", default: false },
      tone: { type: "string", default: "warm" },
      captions: { type: "string" },
      // For run.sh, like the command caption-instructions, so not in --help.
      "caption-request": { type: "string" },
      "caption-reply": { type: "string" },
      pictures: { type: "string" },
      requests: { type: "string" },
      host: { type: "string", default: "127.0.0.1" },
      port: { type: "string", default: "8080" },
      "no-video": { type: "boolean", default: false },
      "claude-only": { type: "boolean", default: false },
      "bedrock-region": { type: "string" },
      "time-zone": { type: "string", default: Intl.DateTimeFormat().resolvedOptions().timeZone },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) return console.log(HELP);
  const out = resolve(values.out);
  const asked: Mix = { design: values.design, music: values.music };
  const mixChoice: MixChoice = { mix: existsSync(VIDEO_DIR) ? (await mixes()).pick(asked) : asked, pictures: values.pictures };
  if (positionals[0] === "show") return showResults(out, values.host, Number(values.port), values.requests ? { requests: values.requests, mix: asked } : undefined);
  const config = loadAliasConfig(resolve(values.aliases));
  const book = new AliasBook(config);
  if (!Object.hasOwn(TONES, values.tone)) throw new Error(`"${values.tone}" is not a tone. Choose ${Object.keys(TONES).join(", ")}.`);
  if (positionals[0] === "caption-instructions") return console.log(systemPrompt(values.tone as Tone));
  if (values.captions && values["ai-captions"]) throw new Error("Use --captions or --ai-captions, not both.");
  if (values.captions && positionals[0] !== "video") throw new Error('--captions only works with "video", because the lines belong to saved stats.');
  if (values["ai-captions"] && (values["no-video"] || positionals[0] === "card")) throw new Error("--ai-captions needs the video, because that is where captions appear.");
  const choice: CaptionChoice = { file: values.captions, ai: values["ai-captions"], replyFile: values["caption-reply"], tone: values.tone as Tone };

  if (positionals[0] === "card" || positionals[0] === "video") {
    if (!values.stats) throw new Error("Add --stats <file> to say which stats to draw.");
    const stats = readStats(values.stats);
    if (positionals[0] === "video") return writeVideo(stats, out, book, choice, mixChoice);
    assertStatsSafe({ ...stats, projects: [] }, book);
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
  const commits = await countCommits(repos, config.myEmails ?? [], (at) => clock(at).day.startsWith(`${year}-`), scans.flatMap((s) => s.commitRuns));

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
  if (commits.others > 0) console.log(`Not counted: ${commits.others} Claude co-authored commits by other people. If one of your own email addresses is missing, add it to "myEmails" in the alias file.`);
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

  if (values["caption-request"]) await writeCaptionRequest(stats, values["caption-request"], book, choice.tone);

  if (values["no-video"]) return;
  const problem = videoProblem();
  if (problem) console.warn(`No video yet. ${problem}`);
  else await writeVideo(stats, out, book, choice, mixChoice);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
