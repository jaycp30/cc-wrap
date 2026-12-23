import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "../video/shared/content.js";
import { compose, toWav } from "../video/shared/score.js";

const { SCENES, buildContent } = (globalThis as any).CCWrap;
const demo = JSON.parse(readFileSync(new URL("../fixtures/demo.json", import.meta.url), "utf8"));
const RATE = 44100;
const loudness = (samples: Float32Array, from: number, to: number) => {
  const part = samples.subarray(from * RATE, to * RATE);
  return Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length);
};

test("the soundtrack lasts as long as the video, never clips, and is the same every time", () => {
  const { schedule } = buildContent(demo), samples = compose(schedule);
  assert.equal(samples.length, 60 * RATE);
  assert.ok(samples.every((s) => Math.abs(s) <= 0.81));
  assert.deepEqual(samples, compose(schedule));
  for (const { id, start, seconds } of schedule) assert.ok(loudness(samples, start, start + seconds) > 0.01, `${id} is silent`);
  assert.ok(loudness(samples, 59.9, 60) < 0.01, "it fades out before the end");
});

test("a stamp lands on every cut, also when scenes are skipped", () => {
  const short = structuredClone(demo);
  Object.assign(short, { skills: [], mcpServers: [], guests: [] });
  const { schedule } = buildContent(short), samples = compose(schedule);
  assert.ok(schedule.length < SCENES.length);
  assert.equal(samples.length, 60 * RATE);
  for (const { id, start } of schedule.slice(1)) assert.ok(loudness(samples, start, start + 0.08) > 0.15, `no stamp at ${id}`);
});

test("the WAV header says what the file holds", () => {
  const wav = toWav(new Float32Array([0, 1, -1]));
  assert.equal(wav.length, 44 + 6);
  assert.deepEqual([wav.toString("ascii", 0, 4), wav.readUInt32LE(24), wav.readUInt32LE(40), wav.readInt16LE(46)], ["RIFF", RATE, 6, 32767]);
});
