import { hz, random, RATE } from "./sound.js";

// Scenes last whole seconds, so 180 beats a minute puts every cut on a beat.
const BEAT = 1 / 3;
const STEP = BEAT / 2;

const PROGRESSIONS = [
  [0, 7, 9, 5], [0, 5, 7, 5], [9, 5, 0, 7], [0, 9, 5, 7], [5, 0, 7, 9], [0, 4, 5, 7], [5, 7, 0, 9],
];
const KICKS = [[0, 3, 4], [0, 4, 5], [0, 3, 5], [0, 1, 4, 5]];
const STRUMS = [[0, 1, 2, 3, 4, 5, 6, 7], [0, 3, 4, 6, 7], [0, 2, 3, 5, 6, 7], [0, 3, 6, 7]];
const ACCENTS = [[0, 3, 6], [0, 4], [0, 3], [0, 6]];
const HOOKS = [[0, 2, 3, 5, 6], [0, 3, 4, 6], [0, 1, 2, 4, 6], [0, 3, 6, 7], [2, 3, 4, 6, 7]];
const SCALE = [0, 2, 4, 7, 9];

const PARTS = {
  start: "intro", journey: "verse", tokens: "verse", models: "chorus", guests: "chorus", "biggest-day": "half", rhythm: "verse",
  tools: "chorus", skills: "chorus", mcp: "verse", shipped: "chorus", personality: "half", card: "end",
};

function filter(type, frequency, q = 0.707, gain = 0, rate = RATE) {
  const w = (2 * Math.PI * frequency) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === "low") { b1 = 1 - c; b0 = b2 = b1 / 2; }
  if (type === "high") { b1 = -(1 + c); b0 = b2 = -b1 / 2; }
  if (type === "peak") { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

function choose(song) {
  const next = random(song), pick = (list) => list[Math.floor(next() * list.length)];
  return {
    tonic: 38 + Math.floor(next() * 8), chords: pick(PROGRESSIONS), verseChords: pick(PROGRESSIONS), kick: pick(KICKS), verseKick: pick(KICKS),
    strum: pick(STRUMS), accent: pick(ACCENTS), hook: pick(HOOKS), answer: pick(HOOKS), fill: Math.floor(next() * 3),
    steps: Array.from({ length: 16 }, () => pick([-1, -1, 0, 1, 1, 2])), top: pick([5, 6, 7]),
  };
}

export function compose(schedule, song) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds, size = Math.round(seconds * RATE);
  const track = () => new Float32Array(size);
  const s = choose(song), chance = random(song ^ 0x5bd1e995), noise = () => chance() * 2 - 1;
  const guitars = [track(), track()], lead = track(), low = track(), drums = track(), cymbals = [track(), track()], bells = track();

  const play = (bus, at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = Math.max(0, -from); i < count && from + i < size; i++) {
      const t = i / RATE;
      bus[from + i] += volume * wave(t) * Math.min(1, t / 0.001, (length - t) / 0.004);
    }
  };

  // A plucked string: a burst of noise going round a loop one wave long, losing a little each time.
  const pluck = (bus, at, length, midi, volume, { keep = 0.998, bright = 0.6, cents = 0 } = {}) => {
    const wave = RATE / (hz(midi) * 2 ** (cents / 1200)) - 0.5, whole = Math.floor(wave - 0.2), part = wave - whole, c = (1 - part) / (1 + part);
    const loop = new Float32Array(whole);
    let smooth = 0, mean = 0;
    for (let i = 0; i < whole; i++) { smooth += bright * (noise() - smooth); loop[i] = smooth; mean += smooth / whole; }
    for (let i = 0; i < whole; i++) loop[i] -= mean;
    let at0 = 0, before = 0, x1 = 0, y1 = 0;
    play(bus, at, length, volume, () => {
      const now = loop[at0], average = keep * 0.5 * (now + before), tuned = c * average + x1 - c * y1;
      before = now; x1 = average; y1 = tuned; loop[at0] = tuned; at0 = (at0 + 1) % whole;
      return now;
    });
  };

  const kick = (at, v = 1) => {
    play(drums, at, 0.28, 0.95 * v, (t) => Math.sin(2 * Math.PI * (50 * t + 4.2 * (1 - Math.exp(-t * 38)))) * Math.exp(-t * 13));
    play(drums, at, 0.02, 0.35 * v, (t) => noise() * Math.exp(-t * 260));
  };
  const snare = (at, v = 1) => {
    const crisp = filter("high", 900), body = filter("peak", 2600, 0.8, 6);
    play(drums, at, 0.24, v, (t) => 0.5 * Math.sin(2 * Math.PI * (188 * t + 0.9 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 24) + 0.42 * body(crisp(noise())) * Math.exp(-t * 17));
  };
  const tom = (at, pitch, v = 0.8) => play(drums, at, 0.3, v, (t) => Math.sin(2 * Math.PI * (pitch * t + 1.6 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 11) + 0.1 * noise() * Math.exp(-t * 60));
  const METAL = [2.1, 3.17, 4.23, 5.41, 6.79, 8.21].map((n) => n * 1000);
  const cymbal = (at, length, fade, volume, pan) => cymbals.forEach((bus, side) => {
    const thin = filter("high", 5200), air = filter("high", 3000);
    play(bus, at, length, volume * (side ? pan : 1 - pan) * 2, (t) => {
      let ring = 0;
      for (const f of METAL) ring += Math.sin(2 * Math.PI * f * (side ? 1.004 : 1) * t + 3 * Math.sin(2 * Math.PI * f * 1.41 * t));
      return (0.75 * thin(noise()) + 0.09 * air(ring)) * Math.exp(-t * fade);
    });
  });
  const hat = (at, v) => cymbal(at, 0.07, 65, 0.24 * v, 0.62);
  const crash = (at, v = 1) => cymbal(at, 1.5, 3.2, 0.3 * v, 0.4);
  const ride = (at, v = 1) => cymbal(at, 0.4, 9, 0.17 * v, 0.6);

  const root = (degree) => { const midi = s.tonic + degree; return midi > 48 ? midi - 12 : midi; };
  const strum = (at, length, midi, muted, v = 1) => guitars.forEach((bus, side) => {
    const late = side ? 0.004 + 0.006 * chance() : 0.004 * chance(), cents = side ? 5 : -4;
    const how = muted ? { keep: 0.955, bright: 0.35, cents } : { keep: 0.9985, bright: 0.62, cents };
    [0, 7, 12].forEach((up, i) => pluck(bus, at + late + i * 0.0025, length - 0.012, midi + up, [0.5, 0.42, 0.34][i] * v, how));
  });
  const pickBass = (at, length, midi) => pluck(low, at, length - 0.006, midi - 12 < 28 ? midi : midi - 12, 0.9, { keep: 0.995, bright: 0.4 });
  const sing = (at, length, midi) => {
    pluck(lead, at, length, midi, 0.5, { keep: 0.9995, bright: 0.7 });
    pluck(lead, at, length, midi - 12, 0.4, { keep: 0.9995, bright: 0.6 });
    play(bells, at, 0.6, 0.11, (t) => Math.sin(2 * Math.PI * hz(midi + 12) * t) * Math.exp(-t * 7) + 0.3 * Math.sin(2 * Math.PI * hz(midi + 24) * t) * Math.exp(-t * 20));
  };

  const fill = (at, count) => {
    const hits = [[0, 0, 1, 1, 2, 2, 0, 0], [0, 1, 0, 1, 0, 1, 2, 2], [0, 0, 0, 0, 0, 0, 0, 0]][s.fill];
    for (let i = 0; i < count; i++) {
      const when = at + i * (STEP / 2), v = 0.55 + 0.4 * (i / count), hit = hits[i % 8];
      if (hit) tom(when, hit === 1 ? 150 : 100, v); else snare(when, v);
      if (i % 4 === 0) kick(when, 0.8);
    }
  };

  // The hook climbs and falls in small steps, and lands on a note of the chord on strong beats.
  const note = (place) => s.tonic + 24 + 12 * Math.floor(place / 5) + SCALE[((place % 5) + 5) % 5];
  const inChord = (place, degree) => [0, 7, ...([2, 4, 9].includes(degree) ? [3] : [4])].some((n) => (degree + n) % 12 === SCALE[((place % 5) + 5) % 5]);
  const hook = (at, bar, degree, count, long) => {
    const phrase = bar % 4, rhythm = (phrase === 1 || phrase === 3 ? s.answer : s.hook).filter((step) => step < count);
    let place = [2, 3, 4, s.top - 1][phrase];
    rhythm.forEach((step, i) => {
      place = Math.max(0, Math.min(s.top + 1, place + s.steps[(phrase % 2) * 8 + i]));
      if (step % 4 === 0 || i === rhythm.length - 1) for (const near of [0, 1, -1, 2]) if (inChord(place + near, degree)) { place += near; break; }
      const until = rhythm[i + 1] ?? count;
      sing(at + step * STEP, (until - step) * STEP * (long ? 1 : 0.95), note(place));
    });
  };

  const opening = schedule[1].start, ending = schedule.at(-1).start;
  const partAt = (at) => PARTS[schedule.findLast((scene) => scene.start <= at + 0.001).id];

  for (let step = 0; step < opening / STEP - 0.01; step++) {
    const at = step * STEP, left = Math.round(opening / STEP) - step;
    const degree = left > 10 ? s.chords[0] : s.chords[3];
    if (left > 2) strum(at, STEP, root(degree), step % 8 !== 0 && left !== 10, step % 2 ? 0.8 : 1);
    if (step % 2 === 0 && left > 6) hat(at, 0.9);
    if (left === 6) fill(at, 12);
  }

  const bars = Math.ceil((ending - opening) / (4 * BEAT) - 0.01);
  for (let bar = 0; bar < bars; bar++) {
    const start = opening + bar * 4 * BEAT, count = Math.min(8, Math.round((ending - start) / STEP));
    const part = partAt(Math.min(start + BEAT, ending - 0.01)), next = bar + 1 === bars ? "end" : partAt(start + 5 * BEAT);
    const degree = (part === "verse" ? s.verseChords : s.chords)[bar % 4], midi = root(degree);
    const filling = (next !== part || bar % 8 === 7) && count >= 4;
    const beats = filling ? count - 4 : count, kicks = part === "verse" ? s.verseKick : s.kick;

    for (let step = 0; step < count; step++) {
      const at = start + step * STEP;
      if (part === "verse") strum(at, STEP, midi, !s.accent.includes(step), step % 2 ? 0.8 : 1);
      if (part !== "half" || step % 2 === 0) pickBass(at, part === "half" ? 2 * STEP : STEP, midi);
      if (step >= beats) continue;
      if (part === "half") {
        if (step === 0 || step === 3) kick(at);
        if (step === 4) snare(at, 1.1);
        if (step % 2 === 0) ride(at, 1.5);
      } else {
        if (kicks.includes(step)) kick(at);
        if (step % 4 === 2) snare(at);
        if (part === "verse") hat(at, step % 2 ? 0.6 : 1); else if (step % 2 === 0) ride(at, 1.7);
      }
    }
    if (part !== "verse") {
      const hits = (part === "half" ? [0, 3] : s.strum).filter((step) => step < count);
      hits.forEach((step, i) => strum(start + step * STEP, ((hits[i + 1] ?? count) - step) * STEP, midi, false));
      hook(start, bar, degree, count, part === "half");
    }
    if (filling) fill(start + beats * STEP, 8);
  }

  for (const { start } of schedule.slice(1)) { crash(start); kick(start, 0.9); snare(start, 0.6); }

  for (const [step, length] of [[0, 3], [3, 3], [6, 0]]) {
    const at = ending + step * STEP, ring = length ? length * STEP : seconds - at - 0.15, degree = step === 3 ? 5 : 0;
    strum(at, ring, root(degree), false, 1.1); pickBass(at, ring, root(degree));
    kick(at); snare(at, 0.8); crash(at, 1.1);
    sing(at, ring, s.tonic + 24 + [7, 9, 12][step / 3]);
  }
  fill(ending + 4 * STEP, 4);

  const amp = (dry, drive, top) => {
    const tight = filter("high", 110), dull = filter("low", 5000), mid = filter("peak", 900, 0.8, 4);
    const clean = filter("low", 9000, 0.7, 0, RATE * 2), cab1 = filter("low", top), cab2 = filter("low", top, 0.9), rumble = filter("high", 85), bite = filter("peak", 2300, 1, 4);
    let last = 0;
    return dry.map((x) => {
      const now = mid(dull(tight(x))) * drive, middle = (now + last) / 2;
      last = now;
      clean(Math.tanh(middle + 0.12));
      return bite(rumble(cab2(cab1(clean(Math.tanh(now + 0.12))))));
    });
  };
  const [left, right] = guitars.map((bus) => amp(bus, 9, 4600)), solo = amp(lead, 7, 5200);
  const warm = filter("low", 1400), out = [track(), track()];
  const echo = Math.round(BEAT * 1.5 * RATE), rooms = [1423, 1777, 2131, 2503].map((n) => new Float32Array(n));
  let power = 0;
  for (let i = 0; i < size; i++) {
    const bassline = warm(Math.tanh(low[i] * 2.2)) * 0.62, tune = solo[i] * 0.3 + bells[i] * 1.6, late = i > echo ? solo[i - echo] * 0.09 : 0;
    let room = 0;
    rooms.forEach((loop, n) => { const p = i % loop.length, old = loop[p]; loop[p] = drums[i] * 0.22 + tune * 0.25 + old * 0.66; room += n % 2 ? -old : old; });
    const middle = drums[i] * 0.78 + bassline + tune;
    const fade = Math.min(1, (size - i) / RATE / 0.9) ** 1.5;
    out[0][i] = (middle + left[i] * 0.29 + right[i] * 0.06 + cymbals[0][i] * 2 + room * 0.14 + late) * fade;
    out[1][i] = (middle + right[i] * 0.29 + left[i] * 0.06 + cymbals[1][i] * 2 - room * 0.14 + late * 0.6) * fade;
    power += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
  }
  const gain = 0.18 / Math.sqrt(power / size);
  return out.map((side) => side.map((x) => Math.tanh(x * gain) * 0.8));
}
