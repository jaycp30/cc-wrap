import assert from "node:assert/strict";
import { test } from "node:test";
import { localClock, longestStreak } from "../src/clock.ts";
import { build, reply, scan } from "./helpers.ts";

test("a reply copied into a resumed session counts once, in its first session", () => {
  const original = reply({ key: "same", sessionId: "first", output: 50 });
  const copy = reply({ key: "same", sessionId: "resumed", output: 80, ts: "2026-06-11T10:00:00Z" });
  const stats = build({ scans: [scan({ replies: [copy] }), scan({ replies: [original] })] });
  assert.equal(stats.totals.replies, 1);
  assert.equal(stats.totals.outputTokens, 80);
  assert.equal(stats.totals.sessions, 1);
  assert.deepEqual(stats.busiestDay, { date: "2026-06-10", replies: 1 });
});

test("days and hours follow the user's time zone", () => {
  const scans = [scan({ replies: [reply({ ts: "2026-06-10T20:30:00Z" })] })];
  const stats = build({ scans, clock: localClock("Asia/Tokyo") });
  assert.equal(stats.busiestDay?.date, "2026-06-11");
  assert.equal(stats.hours[5], 1);
});

test("New Year's Eve is judged in local time", () => {
  const replies = [reply({ ts: "2025-12-31T16:00:00Z" }), reply({ ts: "2025-12-31T10:00:00Z" })];
  assert.equal(build({ scans: [scan({ replies })], clock: localClock("Asia/Tokyo") }).totals.replies, 1);
});

test("the summary file fills only days without transcripts", () => {
  const stats = build({ summary: [
    { day: "2026-06-10", sessions: 9, models: ["claude-opus-5-5"] },
    { day: "2026-05-02", sessions: 2, models: ["claude-sonnet-4-6"] },
  ] });
  assert.equal(stats.totals.activeDays, 2);
  assert.equal(stats.totals.sessions, 3);
  assert.equal(stats.detailSince, "2026-06-10");
  assert.equal(stats.months[0].models[0].name, "Sonnet 4.6");
});

test("a summary-only day in the middle does not move the start of the detail", () => {
  const replies = [reply(), reply({ ts: "2026-06-12T10:00:00Z" })];
  const stats = build({ scans: [scan({ replies })], summary: [{ day: "2026-06-11", sessions: 1, models: [] }] });
  assert.equal(stats.totals.activeDays, 3);
  assert.equal(stats.detailSince, null);
});

test("plain folders get a label but are not counted as projects", () => {
  const replies = [reply({ cwd: "/repo" }), reply({ cwd: "/downloads" })];
  const stats = build({ scans: [scan({ replies })], projectFor: (path) => ({ path, isRepo: path === "/repo" }) });
  assert.equal(stats.totals.projects, 1);
  assert.equal(stats.projects.length, 2);
});

test("the model used on the most days leads a month, even with fewer replies", () => {
  const replies = [
    ...Array.from({ length: 9 }, () => reply({ model: "claude-fable-5" })),
    reply({ ts: "2026-06-11T10:00:00Z" }), reply({ ts: "2026-06-12T10:00:00Z" }),
  ];
  assert.equal(build({ scans: [scan({ replies })] }).months[0].models[0].name, "Opus 5.5");
});

test("quiet months stay visible as a gap", () => {
  const stats = build({ scans: [scan({ replies: [reply({ ts: "2026-03-01T10:00:00Z" }), reply({ ts: "2026-06-01T10:00:00Z" })] })] });
  assert.deepEqual(stats.months.map((m) => m.activeDays), [1, 0, 0, 1]);
});

test("guest models: test calls are dropped and one day in two tools counts once", () => {
  const stats = build({ guests: [
    { source: "Bedrock", model: "zai.glm-5", day: "2026-06-01", uses: 2 },
    { source: "Bedrock", model: "global.amazon.ergo-1.0", day: "2026-06-01", uses: 40 },
    { source: "opencode", model: "global.amazon.ergo-1.0", day: "2026-06-01", uses: 6 },
    { source: "Codex", model: "gpt-5.6-sol", day: "2026-06-02", uses: 1 },
    { source: "Codex", model: "codex-auto-review", day: "2026-06-02", uses: 1 },
  ] });
  assert.deepEqual(stats.months[0].guests, [
    { name: "Amazon Ergo", days: 1, sources: ["Bedrock", "opencode"] },
    { name: "GPT-5.6 Sol", days: 1, sources: ["Codex"] },
  ]);
});

test("no activity gives a clear message", () => {
  assert.throws(() => build({ scans: [] }), /No Claude Code activity was found for 2026/);
});

test("streaks cross month ends and ignore repeats", () => {
  assert.equal(longestStreak(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-01", "2026-03-04"]), 3);
  assert.equal(longestStreak([]), 0);
});
