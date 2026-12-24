import { filter, hz, random, RATE } from "./sound.js";

// 120 beats a minute, a walking march: every whole second lands on the first or third beat.
const BEAT = 0.5;
const BAR = 4 * BEAT;

const SCALE = [0, 2, 4, 5, 7, 9, 11];
// The chords with a flat come from the minor key. They give a bright tune its old, heroic colour.
const CHORDS = { I: [0, 4, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 12], V: [7, 11, 14], vi: [9, 12, 16], bVI: [8, 12, 15], bVII: [10, 14, 17] };
const FLATS = { bVI: { 5: -1, 2: -1 }, bVII: { 6: -1 } };

// A tune is a list of place:length for each bar. Places are steps of the scale, and r is a rest.
// A bar has 16 parts for a straight march, or 12 for a skipping one.
const read = (parts, chords, bars) => ({ parts, chords: chords.split(" "), bars: bars.map((bar) => { let at = 0; return bar.split(" ").map((word) => { const [place, long] = word.split(":"), note = { at, long: Number(long), place: place === "r" ? null : Number(place) }; at += note.long; return note; }); }) });
const HOOKS = [
  read(16, "I IV bVII I vi IV V I", ["0:3 0:1 4:4 4:3 5:1 4:2 2:2", "5:6 4:2 3:4 5:4", "6:3 5:1 3:4 6:4 8:4", "7:8 4:4 2:2 4:2", "7:3 7:1 9:4 7:4 5:4", "7:3 5:1 3:4 5:4 7:4", "8:6 7:2 6:4 8:4", "7:12 4:2 5:2"]),
  read(12, "I V vi IV I V IV I", ["4:2 5:1 4:2 2:1 4:3 7:3", "8:2 7:1 6:2 4:1 6:3 8:3", "9:2 8:1 7:2 5:1 7:3 5:3", "5:2 6:1 7:2 5:1 3:3 5:3", "4:2 5:1 4:2 2:1 4:3 7:3", "8:2 9:1 8:2 6:1 8:3 11:3", "10:2 9:1 7:2 5:1 10:3 9:3", "7:6 4:3 2:2 3:1"]),
  read(16, "I iii IV V vi IV bVI bVII", ["7:4 4:2 7:2 9:6 8:2", "6:6 4:2 2:4 4:4", "5:4 3:2 5:2 7:6 5:2", "6:6 7:2 8:8", "9:4 7:2 9:2 11:6 9:2", "10:6 9:2 7:4 5:4", "7:6 5:2 7:4 9:4", "8:6 6:2 8:4 10:4"]),
  read(12, "I IV I V vi IV V I", ["2:1 3:1 4:1 7:3 4:2 2:1 4:3", "5:1 6:1 7:1 10:3 7:2 5:1 7:3", "9:2 8:1 7:2 9:1 4:3 7:3", "8:2 7:1 6:2 5:1 4:6", "5:1 6:1 7:1 9:3 7:2 5:1 9:3", "10:2 9:1 7:2 5:1 7:3 10:3", "11:2 10:1 8:2 6:1 8:3 11:3", "11:3 9:3 7:6"]),
];
const VERSES = {
  16: [
    read(16, "I bVII IV V", ["4:2 2:2 0:2 2:2 4:4 r:4", "3:2 1:2 -1:2 1:2 3:4 r:4", "5:2 3:2 5:2 7:2 9:4 7:4", "8:6 7:2 6:4 r:4"]),
    read(16, "vi IV I V", ["9:3 8:1 7:4 r:2 5:2 7:4", "7:3 5:1 3:4 r:2 3:2 5:4", "4:3 5:1 4:4 r:2 2:2 4:4", "6:3 5:1 4:4 6:4 8:4"]),
  ],
  12: [
    read(12, "I ii IV V", ["4:2 2:1 4:3 r:3 2:2 4:1", "5:2 3:1 5:3 r:3 3:2 5:1", "7:2 5:1 7:3 r:3 5:2 7:1", "8:2 7:1 6:3 4:6"]),
    read(12, "vi V IV V", ["7:1 8:1 9:1 7:3 5:6", "6:1 7:1 8:1 6:3 4:6", "5:1 6:1 7:1 5:3 3:6", "4:1 5:1 6:1 8:3 6:6"]),
  ],
};
// How hard the snare drum is hit in each part of a bar. 0 is a rest.
const SNARES = {
  16: [[9, 0, 2, 3, 7, 0, 3, 0, 9, 0, 2, 3, 7, 3, 5, 3], [9, 0, 0, 3, 6, 3, 3, 3, 9, 0, 0, 3, 7, 0, 5, 0], [8, 0, 4, 0, 8, 2, 3, 4, 8, 0, 4, 0, 8, 4, 4, 5]],
  12: [[9, 0, 3, 7, 0, 3, 9, 0, 3, 7, 4, 5], [9, 0, 3, 6, 3, 3, 9, 0, 3, 7, 0, 4], [8, 2, 3, 7, 0, 3, 8, 2, 3, 7, 4, 4]],
};
const PARTS = {
  start: "intro", journey: "verse", tokens: "verse", models: "chorus", guests: "chorus", "biggest-day": "verse", rhythm: "soft",
  tools: "chorus", skills: "verse", mcp: "soft", shipped: "chorus", personality: "chorus", card: "end",
};

function choose(song) {
  const next = random(song * 6007), pick = (list) => list[Math.floor(next() * list.length)];
  const hook = pick(HOOKS);
  return { tonic: 48 + pick([0, 2, 3, 5, -2]), hook, verse: pick(VERSES[hook.parts]), snare: pick(SNARES[hook.parts]), figure: pick([[0, 1, 2, 3, 2, 1], [0, 2, 1, 2, 3, 2], [2, 1, 0, 1, 2, 3]]), reed: next() < 0.5, horns: next() < 0.5 };
}

export function compose(schedule, song) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds, size = Math.round(seconds * RATE);
  const track = () => new Float32Array(size), pair = () => [track(), track()];
  const s = choose(song), chance = random(song ^ 0x2f6e2b1), noise = () => chance() * 2 - 1;
  const wet = pair(), drums = pair(), low = track();
  const opening = schedule[1].start, ending = schedule.at(-1).start;
  // The last two scenes before the card go up a whole step.
  const lift = schedule.find(({ id }) => id === "shipped")?.start ?? Infinity;

  const play = (bus, at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = Math.max(0, -from); i < count && from + i < size; i++) { const t = i / RATE; bus[from + i] += volume * wave(t) * Math.min(1, t / 0.0015, (length - t) / 0.006); }
  };
  // Every player has a seat: from 0, far left, to 1, far right.
  const seat = (buses, pan, draw) => buses.forEach((bus, side) => draw(bus, Math.sqrt((side ? pan : 1 - pan) * 2)));
  const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
  const corner = (p, d) => (p < d ? 2 * (p / d) - (p / d) ** 2 - 1 : p > 1 - d ? ((p - 1) / d) ** 2 + 2 * ((p - 1) / d) + 1 : 0);

  // Strings: three slightly different players on each side.
  const strings = (at, length, midi, v = 1, short = false) => wet.forEach((bus, side) => {
    const players = [-11, 3, 13].map((cents, i) => ({ d: hz(midi + (side ? cents : -cents) / 100) / RATE, p: (i * 0.37 + side * 0.21) % 1 })), dull = filter("low", short ? 3400 : 4300), thin = filter("high", 190), wood = filter("peak", 1150, 1.1, 3), rise = short ? 0.014 : 0.1, fall = short ? 0.07 : 0.16;
    play(bus, at, length, (short ? 0.085 : 0.052) * v, (t) => { let sum = 0; for (const w of players) { w.p = (w.p + w.d) % 1; sum += 2 * w.p - 1 - corner(w.p, w.d); } return wood(thin(dull(sum))) * Math.min(1, t / rise, (length - t) / fall) * (short ? 0.35 + 0.65 * Math.exp(-t * 9) : 1); });
  });
  // Brass gets brighter as it gets louder, which is what makes it sound blown.
  const brass = (at, length, midi, v, { bright, pan, rise = 0.045 }) => seat(wet, pan, (bus, share) => {
    const f = hz(midi) * (share > 1 ? 1.0009 : 0.9992), most = Math.min(14, Math.floor(9000 / f));
    play(bus, at, length, 0.15 * v * share, (t) => {
      const blow = Math.min(1, t / rise) * (0.78 + 0.22 * Math.exp(-t * 5)) * Math.min(1, (length - t) / 0.09), phase = 2 * Math.PI * f * t + 0.05 * Math.min(1, t / 0.4) * Math.sin(2 * Math.PI * 4.8 * t), edge = blow * bright;
      let sum = 0, loud = 1;
      for (let k = 1; k <= most && loud > 0.004; k++) { sum += loud * Math.sin(k * phase) / Math.sqrt(k); loud *= edge; }
      return sum * blow;
    });
  });
  const horn = (at, length, midi, v = 1) => brass(at, length, midi, v, { bright: 0.62, pan: 0.36, rise: 0.055 });
  const trumpet = (at, length, midi, v = 1) => brass(at, length, midi, v * 0.62, { bright: 0.84, pan: 0.6, rise: 0.028 });
  const flute = (at, length, midi, v = 1, pan = 0.44) => seat(wet, pan, (bus, share) => {
    const f = hz(midi), breath = filter("peak", Math.min(9000, f * 2), 2.5, 14);
    let p = 0;
    play(bus, at, length, 0.15 * v * share, (t) => {
      p += (f / RATE) * (1 + 0.0055 * Math.min(1, Math.max(0, t - 0.12) / 0.2) * Math.sin(2 * Math.PI * 5.3 * t)); const a = 2 * Math.PI * p;
      return (Math.sin(a) + 0.24 * Math.sin(2 * a) + 0.09 * Math.sin(3 * a) + breath(noise()) * (0.012 + 0.05 * Math.exp(-t * 40))) * Math.min(1, t / 0.03, (length - t) / 0.05);
    });
  });
  // An oboe: a narrow, nasal reed.
  const reed = (at, length, midi, v = 1) => seat(wet, 0.57, (bus, share) => {
    const f = hz(midi) / RATE, nose = filter("peak", 1250, 2, 9), dull = filter("low", 5200);
    let p = 0;
    play(bus, at, length, 0.062 * v * share, (t) => { const d = f * (1 + 0.005 * Math.min(1, Math.max(0, t - 0.15) / 0.2) * Math.sin(2 * Math.PI * 5.6 * t)); p = (p + d) % 1; const q = (p + 0.24) % 1; return dull(nose(2 * p - 1 - corner(p, d) - (2 * q - 1 - corner(q, d)))) * Math.min(1, t / 0.025, (length - t) / 0.05); });
  });
  // Harp and plucked strings: a burst of noise going round a loop one wave long, losing a little each time.
  const pluck = (at, length, midi, v, pan, keep, soft) => seat(wet, pan, (bus, share) => {
    const wave = RATE / hz(midi) - 0.5, whole = Math.floor(wave - 0.2), part = wave - whole, c = (1 - part) / (1 + part), loop = new Float32Array(whole);
    let tone = 0, mean = 0, spot = 0, before = 0, x1 = 0, y1 = 0;
    for (let i = 0; i < whole; i++) { tone += soft * (noise() - tone); loop[i] = tone; mean += tone / whole; }
    play(bus, at, length, 0.42 * v * share, () => { const now = loop[spot] - mean, average = keep * 0.5 * (now + before), tuned = c * average + x1 - c * y1; before = now; x1 = average; y1 = tuned; loop[spot] = tuned + mean; spot = (spot + 1) % whole; return now; });
  });
  const harp = (at, midi, v = 1) => pluck(at, 1.5, midi, v * 0.8, Math.max(0.2, Math.min(0.8, 0.5 + (midi - 66) / 60)), 0.997, 0.42);
  const pizz = (at, midi, v = 1, pan = 0.55) => pluck(at, 0.3, midi, v * 1.15, pan, 0.965, 0.6);
  // The original song's mallet, so the two sound related.
  const mallet = (at, midi, v = 1, pan = 0.62) => seat(wet, pan, (bus, share) => play(bus, at, 0.9, 0.11 * v * share, (t) => sine(hz(midi), t) * Math.exp(-t * 5.5) + 0.3 * sine(hz(midi) * 4, t) * Math.exp(-t * 28)));
  const basses = (at, length, midi, v = 1) => {
    const d = hz(midi) / RATE, dull = filter("low", 700);
    let p = 0;
    play(low, at, length, 0.34 * v, (t) => { p = (p + d) % 1; return (0.7 * Math.sin(2 * Math.PI * p) + 0.6 * dull(2 * p - 1 - corner(p, d))) * Math.min(1, t / 0.012, (length - t) / 0.05) * (0.45 + 0.55 * Math.exp(-t * 5)); });
  };

  const timpani = (at, midi, v = 1) => { const f = hz(midi), skin = filter("low", 900); seat(drums, 0.42, (bus, share) => play(bus, at, 0.95, 0.34 * v * share, (t) => (Math.sin(2 * Math.PI * (f * t + 0.35 * (1 - Math.exp(-t * 40)))) * Math.exp(-t * 4.6) + 0.42 * sine(f * 1.5, t) * Math.exp(-t * 7) + 0.25 * sine(f * 1.99, t) * Math.exp(-t * 9) + 0.8 * skin(noise()) * Math.exp(-t * 70)))); };
  const big = (at, v = 1) => { const skin = filter("low", 500); drums.forEach((bus) => play(bus, at, 0.5, 0.55 * v, (t) => Math.sin(2 * Math.PI * (52 * t + 1.6 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 7.5) + 0.8 * skin(noise()) * Math.exp(-t * 45))); };
  const snare = (at, v = 1) => { seat(drums, 0.55, (bus, share) => { const crisp = filter("high", 1500), wires = filter("peak", 4200, 0.7, 6); play(bus, at, 0.17, 0.2 * v * share, (t) => 0.55 * Math.sin(2 * Math.PI * (205 * t + 0.4 * (1 - Math.exp(-t * 70)))) * Math.exp(-t * 34) + 0.42 * wires(crisp(noise())) * Math.exp(-t * (24 - 5 * v))); }); };
  const roll = (from, to, low_ = 0.15, high = 0.9) => { const count = Math.round((to - from) / 0.0417); for (let i = 0; i < count; i++) snare(from + i * 0.0417 + noise() * 0.002, low_ + (high - low_) * (i / count) ** 1.6); };
  const cymbal = (at, v = 1, fade = 1.7) => drums.forEach((bus) => { const thin = filter("high", 4800), ring = filter("peak", 7600, 1.5, 5); play(bus, at, 2.4, 0.085 * v, (t) => ring(thin(noise())) * Math.exp(-t * fade) * Math.min(1, t / 0.004)); });
  const swell = (from, to) => drums.forEach((bus) => { const thin = filter("high", 5200); play(bus, from, to - from, 0.07, (t) => thin(noise()) * (t / (to - from)) ** 2.5); });
  const triangle = (at, v = 1) => seat(drums, 0.7, (bus, share) => play(bus, at, 0.8, 0.012 * v * share, (t) => (sine(5230, t) + 0.7 * sine(7410, t) + 0.5 * sine(9870, t)) * Math.exp(-t * 6)));
  const tambourine = (at, v = 1) => seat(drums, 0.3, (bus, share) => { const ring = filter("peak", 8600, 4, 15); play(bus, at, 0.1, 0.02 * v * share, (t) => ring(noise()) * Math.exp(-t * 34)); });

  const key = (at) => s.tonic + (at >= lift - 0.01 ? 2 : 0);
  const pitch = (place, chord, at, octave = 1) => { const step = ((place % 7) + 7) % 7; return key(at) + 12 * (octave + Math.floor(place / 7)) + SCALE[step] + (FLATS[chord]?.[step] ?? 0); };
  const root = (chord, at) => { let midi = key(at) - 12 + CHORDS[chord][0]; while (midi > 47) midi -= 12; while (midi < 36) midi += 12; return midi; };
  // Chord notes are moved by octaves into one narrow range, so the players never jump.
  const voicing = (chord, at, from = 8) => CHORDS[chord].map((up) => { let midi = key(at) + up; while (midi > s.tonic + from + 11) midi -= 12; while (midi < s.tonic + from) midi += 12; return midi; }).sort((a, b) => a - b);
  const glide = (at, chord, up = true, v = 0.7) => { const notes = [0, 1, 2, 3].flatMap((octave) => CHORDS[chord].map((n) => key(at) + n + 12 * octave)); notes.forEach((_, i) => harp(at + i * 0.034, notes[up ? i : notes.length - 1 - i], v * (0.55 + 0.04 * i))); };
  const partAt = (at) => PARTS[schedule.findLast((scene) => scene.start <= at + 0.001).id];
  const human = () => noise() * 0.004;

  // Opening: a horn call, answered by the trumpets, over a harp and a drum roll.
  if (opening > 1) {
    const call = s.hook.parts === 16 ? [[0, 0, 0.375], [0.375, 0, 0.125], [0.5, 4, 0.75], [1.25, 7, 0.25]] : [[0, 0, 1 / 3], [1 / 3, 2, 1 / 6], [0.5, 4, 0.75], [1.25, 7, 0.25]];
    glide(0.03, "I", true, 1);
    voicing("I", 0).forEach((midi) => strings(0.03, 1.5, midi, 0.8)); voicing("bVII", 0).forEach((midi) => strings(1.5, opening - 1.5, midi, 1));
    for (const [at, place, long] of call) { horn(0.06 + at, long * 0.95, pitch(place, "I", 0), 1.1); horn(0.06 + at, long * 0.95, pitch(place - 3, "I", 0), 0.5); }
    for (const [at, place, long] of [[1.5, 6, 0.375], [1.875, 6, 0.125], [2, 8, 0.5], [2.5, 10, 0.45]]) if (at < opening - 0.1) { trumpet(at, long * 0.95, pitch(place, "bVII", 0), 1); horn(at, long * 0.95, pitch(place - 7, "bVII", 0), 0.9); }
    timpani(0.03, root("I", 0), 0.9); timpani(1.5, root("bVII", 0), 0.9);
    roll(opening - 1, opening); swell(opening - 1.4, opening);
  }

  const bars = Math.ceil((ending - opening) / BAR - 0.01), parts = s.hook.parts, STEP = BAR / parts, quarter = parts / 4;
  let sung = 0;
  for (let bar = 0; bar < bars; bar++) {
    const start = opening + bar * BAR, count = Math.min(parts, Math.round((ending - start) / STEP));
    if (count < 1) break;
    const middle = Math.min(start + BAR / 2, ending - 0.01), part = partAt(middle), next = bar + 1 === bars ? "end" : partAt(start + BAR * 1.5), full = part === "chorus";
    sung = full ? sung + 1 : 0;
    const tune = full ? s.hook : s.verse, place = (full ? sung - 1 : bar) % tune.bars.length, chord = tune.chords[place], notes = voicing(chord, middle), turning = next !== part && count === parts;

    for (const { at: from, long, place: step } of tune.bars[place]) {
      if (step === null || from >= count) continue;
      const at = start + from * STEP + human(), length = Math.min(long * STEP, ending - at) * (long * STEP > 0.3 ? 0.94 : 0.8), midi = pitch(step, chord, middle), firm = from % quarter === 0 ? 1 : 0.86;
      if (full) {
        const second = sung > 4;
        trumpet(at, length, midi, firm * (second ? 1 : 0.72)); horn(at, length, midi - 12, firm * (second ? 0.8 : 1)); strings(at, length, midi, second ? 1.6 : 1.1); flute(at, length, midi + 12, 0.42, 0.4); mallet(at, midi + 12, 0.5);
        if (second) horn(at, length, pitch(step - 2, chord, middle, 0), 0.5);
      } else if (part === "verse") {
        (s.reed ? reed : flute)(at, length, midi + (s.reed ? 0 : 12), firm); mallet(at, midi + 12, 0.55);
      } else { flute(at, length * 1.02, midi + 12, 0.72 * firm); harp(at, midi, 0.6); }
    }

    for (let step = 0; step < count; step++) {
      const at = start + step * STEP + human(), beat = step / quarter, onBeat = step % quarter === 0, last = turning && beat >= 2;
      if (part !== "soft") { const hit = s.snare[step] / 9; if (hit && !last) snare(at, hit * (full ? 0.95 : 0.55)); }
      if (onBeat) {
        if (full) { if (beat % 2 === 0) big(at, 0.8); timpani(at, root(chord, middle) + (beat % 2 ? 7 : 0) - (beat % 2 && root(chord, middle) > 42 ? 12 : 0), beat % 2 ? 0.5 : 0.75); tambourine(at, beat % 2 ? 1 : 0.6); }
        else if (part === "verse" && beat === 0) { big(at, 0.5); timpani(at, root(chord, middle), 0.45); }
        // The bass marches: root, fifth, root, fifth.
        const under = root(chord, middle) + (beat % 2 ? (root(chord, middle) > 40 ? -5 : 7) : 0);
        if (part === "soft") { if (beat === 0) basses(at, BAR * 0.95, under, 0.7); } else basses(at, BEAT * (full ? 0.8 : 0.5), under, full ? 1.05 : 0.9);
        if (part === "soft" && beat % 2 === 0) triangle(at, 1);
      }
      if (part === "soft") {
        if (parts === 12 || step % 2 === 0) { const i = parts === 12 ? step : step / 2, up = s.figure[i % 6], list = [...notes, notes[0] + 12]; harp(at, list[up] + (i % 12 > 5 ? 12 : 0), 0.9); }
      } else if (full ? step % (quarter / (parts === 12 ? 3 : 2)) === 0 : !onBeat && (parts === 12 ? step % 3 === 2 : step % 4 === 2)) {
        const accent = onBeat ? 1 : 0.62;
        if (full) notes.forEach((midi) => strings(at, STEP * (parts === 12 ? 0.8 : 1.5), midi, 0.62 * accent, true)); else notes.forEach((midi, i) => pizz(at, midi, 0.85, 0.35 + i * 0.14));
      }
    }
    if (full && s.horns) notes.forEach((midi) => horn(start, Math.min(BAR, count * STEP) * 0.96, midi - 12, 0.3));
    if (part !== "verse") notes.forEach((midi) => strings(start, count * STEP, midi + (full ? 0 : 12), full ? 0.75 : 0.62));
    if (turning) { roll(start + BAR / 2, start + BAR, 0.12, next === "chorus" ? 0.95 : 0.6); if (next === "chorus") { swell(start + BAR / 4, start + BAR); glide(start + BAR * 0.72, chord); } }
  }
  for (const { start } of schedule.slice(1)) {
    const strong = ["chorus", "end"].includes(partAt(start));
    cymbal(start, strong ? 1.5 : 0.8); big(start, strong ? 1.1 : 1); timpani(start, root("I", start), strong ? 1 : 0.8); triangle(start, 1.6);
  }

  // Ending: up two steps from the minor side to home, the way old adventures end, then the harp runs up.
  [["bVI", 0, 4], ["bVII", 1.5, 6], ["I", 3, 7]].forEach(([chord, beat, top], i) => {
    const at = ending + beat * BEAT, hold = i === 2 ? seconds - at : BEAT * 1.4;
    if (at >= seconds - 0.2) return;
    big(at, 1.2); timpani(at, root(chord, at), 1.1); cymbal(at, i === 2 ? 1.7 : 1, 1.3); snare(at, 1); basses(at, Math.min(hold, 1.8), root(chord, at), 1.1);
    voicing(chord, at).forEach((midi) => { strings(at, hold, midi, 1.4); horn(at, hold, midi - 12, 0.75); trumpet(at, hold, midi, 0.6); });
    const melody = pitch([7, 8, 9][i] + (i === 2 ? 2 : 0) - (i === 2 ? 4 : 0), chord, at); trumpet(at, hold, i === 2 ? key(at) + 24 : melody, 1); flute(at, hold, (i === 2 ? key(at) + 24 : melody) + 12, 0.5);
  });
  if (ending + 3.4 * BEAT < seconds) { roll(ending + 3 * BEAT, Math.min(seconds - 0.9, ending + 5 * BEAT), 0.5, 0.15); glide(ending + 3.5 * BEAT, "I", true, 1.1); [7, 9, 11, 14].forEach((place, i) => { const at = ending + (4 + i * 0.5) * BEAT; if (at < seconds - 0.4) mallet(at, pitch(place, "I", at), 1.2); }); }

  // The hall.
  const out = pair(), early = [[1163, 0.5], [1787, -0.42], [2473, 0.34], [3301, -0.28]], before = new Float32Array(4096);
  const rooms = [[1987, 1], [2389, -1], [2777, 1], [3251, -1], [3767, 1], [4219, -1], [4801, 1], [5333, -1]].map(([n, way]) => ({ loop: new Float32Array(n), way, soft: 0 }));
  const air = [0, 1].map(() => filter("peak", 5200, 0.6, 3)), clear = [0, 1].map(() => filter("high", 32));
  let power = 0;
  for (let i = 0; i < size; i++) {
    const send = (wet[0][i] + wet[1][i]) * 0.3 + (drums[0][i] + drums[1][i]) * 0.13 + low[i] * 0.05, spot = i & 4095;
    before[spot] = send;
    let left = 0, right = 0;
    for (const [n, v] of early) { const x = before[(spot - n) & 4095] * v; left += x; right -= x * 0.8; }
    const late = before[(spot - 900) & 4095];
    for (const room of rooms) { const p = i % room.loop.length, old = room.loop[p]; room.soft += 0.36 * (old - room.soft); room.loop[p] = late + room.soft * 0.86; left += old * 0.5; right += old * room.way * 0.5; }
    const fade = Math.min(1, (size - i) / RATE / 0.8) ** 1.5;
    [left, right].forEach((room, side) => { out[side][i] = air[side](clear[side](wet[side][i] * 0.9 + drums[side][i] * 0.95 + low[i] * 0.62 + room * 0.34)) * fade; });
    power += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
  }
  const gain = 0.18 / Math.sqrt(power / size);
  return out.map((side) => side.map((x) => Math.tanh(x * gain) * 0.8));
}
