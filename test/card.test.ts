import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { compact, renderCardSvg, svgToPng, topGuests } from "../src/card.ts";
import type { Stats } from "../src/types.ts";
import { build, reply } from "./helpers.ts";

const month = (n: number, activeDays: number, name: string | null, guests: string[] = []) => ({
  month: `2026-${String(n).padStart(2, "0")}`, activeDays, replies: activeDays * 9, outputTokens: 1,
  models: name ? [{ name, days: activeDays, replies: 1 }] : [], guests: guests.map((g) => ({ name: g, days: 3, sources: ["Codex" as const] })),
});
const typical: Stats = { ...build(), period: { from: "2026-04-03", to: "2026-12-20" }, busiestDay: { date: "2026-09-14", replies: 310 } };
Object.assign(typical.totals, { activeDays: 120, longestStreak: 14, sessions: 340, outputTokens: 23_400_000, commitsWithClaude: 212, pullRequests: 18 });
typical.months = [month(4, 9, "Sonnet 4.6"), month(5, 14, "Sonnet 4.6"), month(6, 0, null), month(7, 21, "Opus 5"), month(8, 11, "Opus 5"), month(9, 24, "Opus 5.5", ["GPT-5.6 Sol", "Amazon Ergo"]), month(10, 20, "Opus 5.5"), month(11, 12, "Opus 5.5"), month(12, 9, "Opus 5.6")];

const extreme: Stats = structuredClone(typical);
extreme.period = { from: "2026-01-01", to: "2026-12-31" };
extreme.busiestDay = { date: "2026-09-30", replies: 99_999 };
Object.assign(extreme.totals, { activeDays: 365, longestStreak: 365, sessions: 1_234_567, outputTokens: 987_654_321_000, commitsWithClaude: 1_045_678, pullRequests: 123_456 });
const names = ["GPT-5.1 Codex Max", "Sonnet 4.6", "Opus 4.8", "Fable 5.1", "Haiku 4.5", "Mythos 5.2"];
extreme.months = Array.from({ length: 12 }, (_, i) => month(i + 1, 31, names[i % 6], ["GPT-5.1 Codex Max", "DeepSeek V3.2", "MiniMax M2.5", "Nova 2 Lite"]));

const light = build({ scans: [{ replies: [reply({ output: 420 })], tools: [], skills: [], subagents: [], prs: [], badLines: 0 }] });

mkdirSync("output/test-cards", { recursive: true });
for (const [name, stats] of Object.entries({ light, typical, extreme })) {
  test(`${name} use gives a 1080x1350 image`, () => {
    const png = svgToPng(renderCardSvg(stats));
    writeFileSync(`output/test-cards/${name}.png`, png);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350]);
  });
}

test("a zero is left out instead of shown", () => {
  assert.doesNotMatch(renderCardSvg(light), /Claude commit|pull request/);
});

test("every model colour on the chart has a name beside it", () => {
  const alternating = structuredClone(typical);
  alternating.months = Array.from({ length: 12 }, (_, i) => month(i + 1, 20, i % 2 ? "GPT-5.1 Codex Max" : "MiniMax M2.5"));
  for (const stats of [typical, extreme, alternating]) {
    const svg = renderCardSvg(stats);
    const bars = new Set([...svg.matchAll(/<path [^>]*fill="(#\w+)"/g)].map((m) => m[1]));
    const keys = new Set([...svg.matchAll(/rx="3" fill="(#\w+)"/g)].map((m) => m[1]));
    bars.delete("#2B3945");
    assert.deepEqual([...bars].filter((c) => !keys.has(c)), []);
  }
});

test("models from other companies are named, not Claude used in another tool", () => {
  const stats = structuredClone(typical);
  stats.months[0].guests = [{ name: "Haiku 4.5", days: 30, sources: ["Bedrock"] }];
  assert.deepEqual(topGuests(stats, 4), ["Amazon Ergo", "GPT-5.6 Sol"]);
});

test("history that begins in January is not called a start", () => {
  assert.match(renderCardSvg(extreme), /This was my 2026\./);
  assert.match(renderCardSvg(typical), /It started in April\./);
});

test("text is escaped, never treated as markup", () => {
  const stats = structuredClone(typical);
  stats.months[0].models[0].name = `<script>"&`;
  assert.doesNotMatch(renderCardSvg(stats), /<script>/);
});

test("big numbers are shortened without odd rounding", () => {
  assert.deepEqual([9_999, 10_000, 64_906_315, 999_960, 100_000_000, 1_000_000_000].map(compact), ["9,999", "10K", "64.9M", "1M", "100M", "1B"]);
});

test("a card from a changed stats file can't show a name the app doesn't know", () => {
  const folder = mkdtempSync(join(tmpdir(), "cr-")), root = join(import.meta.dirname, "..");
  const demo = readFileSync(join(root, "fixtures", "demo.json"), "utf8");
  const card = (text: string) => {
    writeFileSync(join(folder, "stats.json"), text);
    return spawnSync(process.execPath, ["src/cli.ts", "card", "--stats", join(folder, "stats.json"), "--out", join(folder, "out"), "--aliases", join(folder, "none")], { cwd: root, encoding: "utf8" });
  };
  const changed = card(demo.replaceAll("Opus 4.8", "Acmebank"));
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /unexpected text/);
  assert.ok(!existsSync(join(folder, "out", "card.png")));
  assert.equal(card(demo).status, 0);
});
