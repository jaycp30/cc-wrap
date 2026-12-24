import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { before, test } from "node:test";
import type { Stats } from "../src/types.ts";
import "../video/shared/content.js";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const demo: Stats = JSON.parse(read("fixtures/demo.json"));
const page = globalThis as any, load = createRequire(new URL("../video/package.json", import.meta.url));
const SAFE = { left: 120, right: 888, top: 288, bottom: 1248 };

// Square letters of a typical width are enough to lay out a scene without the real font.
before(async () => {
  page.window = page;
  page.THREE = load("three");
  const letter = { width: 0.5, path: [["moveTo", 0.05, 0], ["lineTo", 0.45, 0], ["lineTo", 0.45, 0.8], ["lineTo", 0.05, 0.8], ["closePath"]] };
  page.GLYPHS = new Proxy({}, { get: () => letter });
  for (const file of ["kit", "blocks", "scenes"]) await import(new URL(`../video/cinema/${file}.js`, import.meta.url).href);
});

const names = (count: number, word: string) => Array.from({ length: count }, (_, i) => ({ name: `${word} with a long name ${i}`, uses: 90_000 - i }));
const change = (edit: (stats: Stats) => void) => { const copy = structuredClone(demo); edit(copy); return copy; };
const histories: Record<string, Stats> = {
  demo,
  "one quiet month": change((s) => {
    s.months = [{ ...s.months[0], activeDays: 1, guests: [] }];
    Object.assign(s.totals, { outputTokens: 7, activeDays: 1, longestStreak: 1, commitsWithClaude: 0, pullRequests: 0, projects: 1, sessions: 1 });
    s.busiestDay = null;
    [s.tools, s.skills, s.mcpServers] = [s.tools.slice(0, 1), s.skills.slice(0, 1), []];
  }),
  "a full year": change((s) => {
    s.months = Array.from({ length: 12 }, (_, i) => ({ ...s.months[0], month: `2026-${String(i + 1).padStart(2, "0")}`, activeDays: 28, models: [{ name: `Opus ${i}.5`, days: 28, replies: 1 }], guests: names(8, "Guest").map(({ name }) => ({ name, days: 3, replies: 1 })) })) as Stats["months"];
    Object.assign(s.totals, { outputTokens: 888_800_000_000, activeDays: 341, commitsWithClaude: 124_800 });
    s.skills = names(10, "skill") as Stats["skills"];
    s.mcpServers = names(10, "server") as Stats["mcpServers"];
  }),
  "no details": change((s) => {
    s.totals.outputTokens = 0;
    for (const m of s.months) { m.models = []; m.guests = []; }
    [s.tools, s.skills, s.mcpServers, s.busiestDay] = [[], [], [], null];
    s.hours = s.hours.map(() => 0);
  }),
};

for (const [name, stats] of Object.entries(histories)) {
  test(`the cinematic film has room for ${name}`, () => {
    const content = page.CCWrap.buildContent(stats);
    for (const { id, seconds } of content.schedule) {
      const scene = page.SCENE_MAKERS[id](content[id], seconds);
      assert.ok(scene.places.length > 0 && scene.places.length <= page.Blocks.COUNT, `${id}: ${scene.places.length} blocks`);
      assert.ok(scene.places.flat().every(Number.isFinite), `${id}: a block has no place`);
      const times = scene.path.map(([at]: number[]) => at);
      assert.deepEqual(times, [...new Set(times)].sort((a: any, b: any) => a - b), `${id}: camera stops are out of order`);
      assert.ok(times[0] >= 0 && times.at(-1) <= seconds && scene.path.flat().every(Number.isFinite), `${id}: camera path`);
      for (const { text, top, left = SAFE.left, width = 760, at } of scene.words) {
        assert.ok(text && !/undefined|NaN/.test(text), `${id}: "${text}"`);
        assert.ok(left >= SAFE.left && left + width <= SAFE.right && top >= SAFE.top && top < SAFE.bottom, `${id}: "${text}" is outside the safe area`);
        assert.ok(at < seconds - 1, `${id}: "${text}" comes too late to read`);
      }
    }
  });
}
