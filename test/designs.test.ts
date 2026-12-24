import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_MIX, mixes } from "../src/mixes.ts";
import { DESIGNS, printed } from "../video/shared/designs.js";

const light = (color: string) => [1, 3, 5].reduce((sum, at, i) => {
  const v = parseInt(color.slice(at, at + 2), 16) / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
}, 0);
const contrast = (a: string, b: string) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

test("text is readable in every design", () => {
  for (const [id, design] of Object.entries<any>(DESIGNS)) {
    const { paper, blue, red, overlap } = printed(design);
    assert.ok(contrast(blue, paper) >= 7, `${id}: text on paper ${contrast(blue, paper)}`);
    assert.ok(contrast(overlap, red) >= 4.5, `${id}: text on the bright ink ${contrast(overlap, red)}`);
    assert.ok(existsSync(new URL(`../video/stills/${id}.jpg`, import.meta.url)), `${id} has no still. Run video/scripts/stills.mjs`);
  }
});

test("the pink design keeps the colours it always had", () => {
  assert.deepEqual(printed(DESIGNS.pink), { paper: "#f9d5df", blue: "#1e2ca1", red: "#f94b34", overlap: "#1a1440" });
});

test("unknown names are refused, and random becomes a song with a number", async () => {
  const { pick } = await mixes();
  assert.deepEqual(pick(DEFAULT_MIX), DEFAULT_MIX);
  assert.match(pick({ design: "arcade", music: "random" }).music, /^(punk|8bit|techno|pop|march)-\d+$/);
  for (const mix of [{ design: "constructor", music: "original" }, { design: "pink", music: "jazz" }]) assert.throws(() => pick(mix), /is not a/);
});
