import { aggregate, type AggregateInput } from "../src/aggregate.ts";
import { AliasBook } from "../src/aliases.ts";
import { localClock } from "../src/clock.ts";
import type { FileScan, Reply } from "../src/types.ts";

export const reply = (over: Partial<Reply> = {}): Reply => ({
  key: `k${Math.random()}`, ts: "2026-06-10T10:00:00Z", model: "claude-opus-5-5", sessionId: "s1",
  cwd: "/work/demo", output: 100, input: 1, cacheRead: 2, cacheWrite: 3, ...over,
});

export const scan = (over: Partial<FileScan> = {}): FileScan => ({ replies: [], tools: [], skills: [], subagents: [], prs: [], commitRuns: [], badLines: 0, ...over });

export const build = (over: Partial<AggregateInput> = {}) => aggregate({
  year: 2026, today: "2026-12-22", scans: [scan({ replies: [reply()] })], summary: [], guests: [], commitsWithClaude: 0,
  clock: localClock("UTC"), projectFor: (path) => ({ path, isRepo: true }), book: new AliasBook({ aliases: [] }), ...over,
});
