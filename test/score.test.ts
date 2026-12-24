import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "../video/shared/content.js";
import { compose, isSong, randomSong, SONGS, songName } from "../video/shared/music/index.js";
import { toWav } from "../video/shared/music/sound.js";

const { SCENES, buildContent } = (globalThis as any).CCWrap;
const demo = JSON.parse(readFileSync(new URL("../fixtures/demo.json", import.meta.url), "utf8"));
const RATE = 44100;
const loudness = (samples: Float32Array, from: number, to: number) => {
  const part = samples.subarray(from * RATE, to * RATE);
  return Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length);
};
const STYLES = ["original", "punk-10", "8bit-8", "techno-7", "pop-2", "march-1"];

for (const song of STYLES) {
  test(`${song} lasts as long as the video, never clips, and is the same every time`, () => {
    const { schedule } = buildContent(demo), sides = compose(song, schedule);
    assert.equal(sides.length, 2);
    for (const samples of sides) {
      assert.equal(samples.length, 60 * RATE);
      assert.ok(samples.every((s: number) => Math.abs(s) <= 0.81));
      for (const { id, start, seconds } of schedule) assert.ok(loudness(samples, start, start + seconds) > 0.01, `${id} is silent`);
      assert.ok(loudness(samples, 59.9, 60) < 0.01, "it fades out before the end");
    }
    assert.ok(toWav(sides).equals(toWav(compose(song, schedule))));
  });

  test(`in ${song} a stamp lands on every cut, also when scenes are skipped`, () => {
    const short = structuredClone(demo);
    Object.assign(short, { skills: [], mcpServers: [], guests: [] });
    const { schedule } = buildContent(short), [samples] = compose(song, schedule);
    assert.ok(schedule.length < SCENES.length);
    assert.equal(samples.length, 60 * RATE);
    for (const { id, start } of schedule.slice(1)) assert.ok(loudness(samples, start, start + 0.08) > 0.15, `no stamp at ${id}`);
  });
}

test("only real songs are accepted, and a random one can be asked for again", () => {
  for (const id of [...SONGS, "punk-9999", "techno-9999", "pop-9999", "march-9999"]) assert.ok(isSong(id), id);
  for (const id of ["", "punk", "punk-0", "punk-10000", "punk-10 x", "jazz-1", "constructor", "../punk-10"]) assert.ok(!isSong(id), id);
  const song = randomSong();
  assert.ok(isSong(song));
  assert.match(songName(song), /^(Pop-punk|8-bit|Tokyo techno|Anime pop|Fantasy march), song \d+$/);
});

test("the WAV header says what the file holds", () => {
  const wav = toWav([new Float32Array([0, 1, -1]), new Float32Array([1, 0, 0])]);
  assert.equal(wav.length, 44 + 12);
  assert.deepEqual([wav.toString("ascii", 0, 4), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(40)], ["RIFF", 2, RATE, 12]);
  assert.deepEqual([wav.readInt16LE(44), wav.readInt16LE(46), wav.readInt16LE(48)], [0, 32767, 32767]);
});
