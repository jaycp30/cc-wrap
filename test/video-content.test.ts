import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Stats } from "../src/types.ts";
import "../video/shared/content.js";

const { SCENES, buildContent, shortNumber } = (globalThis as any).CCWrap;
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const demo: Stats = JSON.parse(read("fixtures/demo.json"));
const change = (edit: (stats: Stats) => void) => { const copy = structuredClone(demo); edit(copy); return buildContent(copy); };

test("the scene list matches the storyboard and adds up to 60 seconds", () => {
  const planned = [...read("video/STORYBOARD.md").matchAll(/^- duration: (\d+)s$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(SCENES.map((s: any) => s.seconds), planned);
  assert.equal(planned.reduce((a, b) => a + b, 0), 60);
});

test("every slot in the video starts where the one before it ends", () => {
  const html = read("video/index.html");
  const slots = [...html.matchAll(/data-composition-id="([\w-]+)" data-composition-src="[^"]+" data-start="(\d+)" data-duration="(\d+)"/g)];
  assert.ok(slots.length > 0);
  let at = 0;
  slots.forEach(([, id, start, seconds], i) => {
    assert.deepEqual({ id, seconds: Number(seconds) }, SCENES[i]);
    assert.equal(Number(start), at);
    at += Number(seconds);
  });
  assert.match(html, new RegExp(`data-composition-id="main"[^>]*data-duration="${at}"`));
});

test("big numbers are cut to three figures and never read as 1000 of a unit", () => {
  assert.deepEqual(shortNumber(23_322_000), { digits: "23.3", unit: "million" });
  assert.deepEqual(shortNumber(999_950), { digits: "1.0", unit: "million" });
  assert.deepEqual(shortNumber(99_960_000), { digits: "100", unit: "million" });
  assert.deepEqual(shortNumber(4_200_000_000), { digits: "4.2", unit: "billion" });
  assert.deepEqual(shortNumber(640), { digits: "640", unit: "" });
});

test("the opening names the first month, except in January", () => {
  assert.equal(buildContent(demo).start.headline, "It started in\u00a0April");
  assert.equal(change((s) => { s.period.from = "2026-01-02"; }).start.headline, "This was your 2026");
});

test("the journey leaves out idle months and finds the biggest", () => {
  const { journey } = change((s) => { s.months[1].activeDays = 0; });
  assert.equal(journey.months.length, demo.months.length - 1);
  assert.equal(journey.months[journey.biggest].label, "Sep");
  assert.equal(journey.headlineFor(1), "1 active day");
  assert.equal(change((s) => { s.months = [s.months[8]]; }).journey.caption, "All of it in December.");
});

test("the semicolon joke is only for big totals", () => {
  assert.equal(change((s) => { s.totals.outputTokens = 640; }).tokens.caption, "tokens. Every one counts.");
});

test("without token counts the third scene shows active days", () => {
  const { tokens } = change((s) => { s.totals.outputTokens = 0; });
  assert.deepEqual([tokens.headline, tokens.digits, tokens.unit], ["You showed up on", "138", "days"]);
});

const guest = (name: string, days: number) => ({ name, days, sources: ["Codex" as const] });
const at = (content: any, id: string) => content.schedule.find((s: any) => s.id === id);

test("a model that leads twice gets one block, and small ones are grouped", () => {
  const lead = (names: string[]) => change((s) => {
    s.months = names.map((name, i) => ({ ...demo.months[0], month: `2026-${String(i + 1).padStart(2, "0")}`, models: [{ name, days: 10 + i, replies: 1 }] }));
  }).models;
  assert.deepEqual(lead(["A", "B", "A", "A", "A"]).blocks.map((b: any) => b.label), ["Jan, Mar to May: 49 days", "Feb: 11 days"]);
  assert.equal(lead(["A"]).headline, "A led your year");
  const many = lead(["A", "B", "C", "D", "E", "F", "G", "H"]);
  assert.deepEqual([many.headline, many.blocks.length, many.blocks[0]], ["Eight models led your year", 6, { name: "3 other models", days: 33, label: "33 days" }]);
});

test("Claude used in another tool is not a guest", () => {
  const guests = (list: any[]) => change((s) => { s.months.forEach((m) => { m.guests = []; }); s.months[0].guests = list; }).guests;
  assert.equal(guests([guest("Opus 5", 9)]), null);
  assert.equal(guests([guest("Opus 5", 9), guest("Kimi K2.5", 1)]).caption, "Your only visitor all year.");
  assert.equal(guests([guest("Kimi K2.5", 2), guest("Nova Pro", 2)]).caption, "They all signed the guest book.");
  const crowd = guests("ABCDEFGH".split("").map((name, i) => guest(name, 20 - i)));
  assert.deepEqual([crowd.badges.length, crowd.caption], [6, "A came back most. And 2 more dropped by."]);
});

test("the biggest day sits on the right weekday, or the streak takes its place", () => {
  const day = buildContent(demo)["biggest-day"];
  assert.deepEqual([day.squares.before, day.squares.days, day.squares.isMarked(14)], [1, 30, true]); // September 2026 starts on a Tuesday
  assert.match(day.caption, /On a Monday, no less\.$/);
  const streak = change((s) => { s.busiestDay = null; })["biggest-day"];
  assert.deepEqual([streak.headline, streak.digits, streak.squares.days], ["Your longest streak", "14", 14]);
});

test("the red hours always include the peak, also across midnight", () => {
  const rhythm = (set: Record<number, number>) => change((s) => { s.hours = s.hours.map((_, h) => set[h] ?? 0); }).rhythm;
  assert.deepEqual(rhythm({ 9: 50, 14: 40, 15: 40, 16: 40 }).marked.includes(9), true);
  const night = rhythm({ 23: 5, 0: 9, 1: 4 });
  assert.deepEqual([night.headline, night.caption, night.marked], ["You peak at 12 am", "11 pm to 2 am is your power slot.", [23, 0, 1]]);
  assert.equal(rhythm({ 11: 5, 10: 4, 9: 4 }).caption, "9 am to 12 pm is your power slot.");
  assert.equal(rhythm({}).headline, "You peaked in September");
});

test("what you shipped falls back from commits to pull requests to projects to sessions", () => {
  const units = [{}, { commitsWithClaude: null }, { pullRequests: 0 }, { projects: 0 }];
  const seen: string[] = [];
  let totals = { ...demo.totals };
  for (const u of units) { totals = { ...totals, ...u }; seen.push(change((s) => { s.totals = totals; }).shipped.unit); }
  assert.deepEqual(seen, ["commits", "pull requests", "projects", "sessions"]);
});

test("the personality follows the storyboard rules in order", () => {
  const name = (totals: object) => change((s) => { Object.assign(s.totals, totals); }).personality.name;
  assert.equal(name({}), "The Afternoon Builder");
  assert.equal(name({ commitsWithClaude: 137 }), "The Afternoon Marathoner");
  assert.equal(name({ commitsWithClaude: null, longestStreak: 13 }), "The Afternoon Explorer");
  assert.equal(name({ commitsWithClaude: 0, longestStreak: 13, projects: 9 }), "The Afternoon Tinkerer");
  assert.equal(name({ activeDays: 4 }), "The Fresh Start");
});

test("the video is always 60 seconds, whatever is missing", () => {
  const drop = [
    (s: Stats) => { s.months.forEach((m) => { m.guests = []; }); },
    (s: Stats) => { s.skills = []; },
    (s: Stats) => { s.mcpServers = []; },
    (s: Stats) => { s.tools = []; },
  ];
  for (let mask = 0; mask < 1 << drop.length; mask++) {
    const content = change((s) => drop.forEach((edit, i) => { if (mask & (1 << i)) edit(s); }));
    const last = content.schedule.at(-1);
    assert.equal(last.start + last.seconds, 60);
    content.schedule.slice(1).forEach((s: any, i: number) => assert.equal(s.start, content.schedule[i].start + content.schedule[i].seconds));
    // The first three scenes are timed to the frame and never stretch.
    assert.deepEqual(["start", "journey", "tokens"].map((id) => at(content, id).seconds), [3, 4, 5]);
  }
  const without = change((s) => { s.skills = []; });
  assert.equal(without.skills, null);
  assert.equal(at(without, "skills"), undefined);
});

test("long names and large counts are cut to fit", () => {
  const { skills } = change((s) => { s.skills = [{ name: "a-skill-name-that-goes-on-and-on", uses: 21_840 }]; });
  assert.deepEqual(skills, { headline: "Your top skill", note: "Top slash command. Pure skill.", strips: [{ rank: 1, name: "a-skill-name-that-goes-o...", uses: 21_840, label: "21.8K" }] });
});

test("replaced lines land in their scene, and the rest stay as they were", () => {
  const plain = buildContent(demo), changed = buildContent(demo, { tokens: "Not bad.", personality: "It shows.", nonsense: "x" });
  assert.equal(changed.tokens.caption, "tokens. Not bad.");
  assert.equal(changed.personality.reason, "It shows.");
  assert.equal(changed.tools.caption, plain.tools.caption);
  assert.deepEqual(changed.schedule, plain.schedule);
});

test("the skills and MCP scenes still say what they list when Claude replaces the headline", () => {
  const { skills, mcp } = buildContent(demo, { skills: "Mostly pdf.", mcp: "GitHub never left." });
  assert.deepEqual([skills.headline, skills.note], ["Mostly pdf.", "Top slash commands. Pure skill."]);
  assert.deepEqual([mcp.headline, mcp.note], ["GitHub never left.", "Top MCP servers. No tip needed."]);
});

test("a line that finishes its headline's sentence, or has no scene, is not offered", () => {
  const { slots } = (globalThis as any).CCWrap;
  const offered = (edit: (s: Stats) => void) => { const copy = structuredClone(demo); edit(copy); return slots(copy).map((s: any) => s.scene); };
  assert.equal(offered(() => {}).length, 10);
  assert.ok(!offered((s) => { s.totals.outputTokens = 0; }).includes("tokens"));
  assert.ok(!offered((s) => { s.skills = []; }).includes("skills"));
  assert.ok(!offered((s) => { Object.assign(s.totals, { commitsWithClaude: null, pullRequests: 0, projects: 0 }); }).includes("shipped"));
  for (const s of slots(demo)) assert.ok(s.line.length <= s.most, `${s.scene} must fit its own limit`);
});

test("facts leave out what is missing and never use a hidden name", () => {
  const { facts } = (globalThis as any).CCWrap;
  const stats = structuredClone(demo);
  stats.skills = [{ name: "Private skill 1", uses: 9 }, { name: "pdf", uses: 2 }];
  Object.assign(stats.totals, { commitsWithClaude: null, sessions: 1 });
  stats.busiestDay = null;
  const known = facts(stats);
  assert.deepEqual([known.top_mcp_server, known.sessions, known.first_month], ["GitHub", "1 session", "April"]);
  // The most used skill is hidden here, so "pdf" must not be passed off as the top one.
  for (const gone of ["top_skill", "commits", "busiest_date", "busiest_date_replies"]) assert.ok(!(gone in known));
});
