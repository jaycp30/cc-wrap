import { filter, hz, random, RATE } from "./sound.js";

// 150 beats a minute puts every whole second on a half beat, so every cut still lands in time.
const BEAT = 0.4;
const STEP = BEAT / 4;
const BAR = 4 * BEAT;

const SCALE = [0, 2, 4, 5, 7, 9, 11];
// Chords are places in the scale. 3 4 2 5 is the "royal road" that so many anime openings use.
const CHORUS = [3, 4, 2, 5, 3, 4, 5, 0];
const VERSES = [[5, 3, 4, 0], [0, 4, 5, 2], [3, 4, 5, 5], [0, 2, 3, 4]];
// Each list is one bar of eighth notes, written over the chords above. A dash holds the note before it.
const _ = null;
const HOOKS = [
  [[5, _, 5, 4, 5, _, 7, _], [6, _, 5, 4, _, 1, 4, _], [4, _, 4, 2, 4, _, 6, _], [5, _, 4, 2, _, _, 0, 1], [5, _, 5, 4, 5, _, 7, _], [6, _, 7, 8, _, 6, 4, _], [7, _, 6, 7, _, 9, _, 8], [7, _, _, _, _, _, 4, 4]],
  [[2, 3, 5, _, 7, _, 5, _], [6, _, 4, _, 1, _, 4, 5], [6, _, _, 4, 2, _, 4, _], [5, _, _, _, 7, 6, 5, 4], [2, 3, 5, _, 7, _, 9, _], [8, _, 6, _, 4, _, 6, 8], [9, _, _, 8, 7, _, 5, _], [7, _, _, _, _, _, 0, 1]],
  [[7, _, _, 7, _, _, 8, _], [6, _, _, 6, _, _, 7, _], [4, _, _, 4, _, 5, 6, _], [9, _, 8, 7, _, 5, _, _], [7, _, _, 7, _, _, 8, _], [6, _, _, 8, _, _, 11, _], [9, _, 8, 7, _, 8, 9, _], [7, _, _, _, 4, _, 6, _]],
  [[5, 5, _, 5, 4, _, 3, _], [4, 4, _, 6, 8, _, 6, _], [4, 4, _, 4, 2, _, 6, _], [7, _, 5, _, 4, 5, _, _], [5, 5, _, 7, 9, _, 10, _], [8, 8, _, 6, 8, _, 11, _], [9, _, 7, _, 5, 7, _, 8], [7, _, _, _, _, 2, 3, 4]],
];
const COMPS = [[0, 3, 6, 10, 12], [0, 6, 8, 11, 14], [0, 3, 8, 11, 14], [2, 6, 10, 14]];
const BASSES = [[0, 0, 7, 7, 0, 0, 7, 7], [0, _, 7, 0, _, 7, 0, 7], [0, 7, 0, 7, 0, 7, 0, 7]];

const PARTS = {
  start: "intro", journey: "verse", tokens: "verse", models: "chorus", guests: "chorus", "biggest-day": "soft", rhythm: "verse",
  tools: "chorus", skills: "chorus", mcp: "verse", shipped: "chorus", personality: "chorus", card: "end",
};

function choose(song) {
  const next = random(song * 7919), pick = (list) => list[Math.floor(next() * list.length)];
  return { tonic: 48 + Math.floor(next() * 7) - 1, hook: pick(HOOKS), verse: pick(VERSES), comp: pick(COMPS), verseComp: pick(COMPS), bass: pick(BASSES), figure: pick([[0, 2, 4, 6, 4, 2, 6, 4], [4, 2, 0, 2, 4, 6, 4, 2], [0, 4, 2, 4, 6, 4, 2, 4]]), glide: next() < 0.5 };
}

export function compose(schedule, song) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds, size = Math.round(seconds * RATE);
  const track = () => new Float32Array(size), pair = () => [track(), track()];
  const s = choose(song), chance = random(song ^ 0x5bd1e995), noise = () => chance() * 2 - 1;
  const kicks = track(), drums = track(), low = track(), voice = track(), keys = pair(), guitar = pair(), strings = pair(), bells = pair(), hats = pair();
  const kickTimes = [];
  const opening = schedule[1].start, ending = schedule.at(-1).start;
  // The last chorus goes up a half step, as anime songs love to do.
  const lift = schedule.find(({ id }) => id === "shipped")?.start ?? Infinity;

  const play = (bus, at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = Math.max(0, -from); i < count && from + i < size; i++) { const t = i / RATE; bus[from + i] += volume * wave(t) * Math.min(1, t / 0.0015, (length - t) / 0.006); }
  };
  const both = (buses, pan, draw) => buses.forEach((bus, side) => draw(bus, (side ? pan : 1 - pan) * 2, side));
  const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
  const corner = (p, d) => (p < d ? 2 * (p / d) - (p / d) ** 2 - 1 : p > 1 - d ? ((p - 1) / d) ** 2 + 2 * ((p - 1) / d) + 1 : 0);

  const kick = (at, v = 1) => { kickTimes.push(at); play(kicks, at, 0.26, v, (t) => Math.sin(2 * Math.PI * (50 * t + 4.6 * (1 - Math.exp(-t * 36)))) * Math.exp(-t * 12)); play(kicks, at, 0.012, 0.25 * v, (t) => noise() * Math.exp(-t * 320)); };
  const snare = (at, v = 1) => { const crisp = filter("high", 1100), body = filter("peak", 2300, 0.8, 7); play(drums, at, 0.22, 0.62 * v, (t) => 0.5 * Math.sin(2 * Math.PI * (196 * t + 0.8 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 26) + 0.34 * body(crisp(noise())) * Math.exp(-t * 19)); };
  const clap = (at, v = 1) => { const narrow = filter("peak", 1500, 0.9, 9), thin = filter("high", 800); play(drums, at, 0.24, 0.2 * v, (t) => narrow(thin(noise())) * (t < 0.027 ? Math.exp(-(t % 0.009) * 260) : Math.exp(-(t - 0.027) * 21))); };
  const hat = (at, length, fade, v, pan) => both(hats, pan, (bus, share) => { const thin = filter("high", 7600); play(bus, at, length, 0.17 * v * share, (t) => thin(noise()) * Math.exp(-t * fade)); });
  const crash = (at, v = 1) => hat(at, 1.7, 2.8, 1.5 * v, 0.45);
  const tambourine = (at, v) => both(hats, 0.68, (bus, share) => { const ring = filter("peak", 8800, 4, 16); play(bus, at, 0.09, 0.03 * v * share, (t) => ring(noise()) * Math.exp(-t * 38)); });
  const tom = (at, pitch, v = 1) => play(drums, at, 0.28, 0.5 * v, (t) => Math.sin(2 * Math.PI * (pitch * t + 1.5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 12));

  // The original song's mallet, so the two sound related.
  const mallet = (at, midi, v = 1, pan = 0.5) => both(bells, pan, (bus, share) => play(bus, at, 0.8, 0.13 * v * share, (t) => sine(hz(midi), t) * Math.exp(-t * 6) + 0.3 * sine(hz(midi) * 4, t) * Math.exp(-t * 30)));
  const piano = (at, length, midi, v = 1, pan = 0.5) => both(keys, pan, (bus, share) => {
    const f = hz(midi) * (share > 1 ? 1.0006 : 0.9994);
    play(bus, at, length, 0.085 * v * share, (t) => Math.sin(2 * Math.PI * f * t + 1.1 * Math.exp(-t * 9) * sine(f * 2, t)) * Math.exp(-t * 2.6) + 0.25 * sine(f * 3.002, t) * Math.exp(-t * 7) + 0.1 * sine(f * 6.01, t) * Math.exp(-t * 18));
  });
  // A plucked string: a burst of noise going round a loop one wave long, losing a little each time.
  const pluck = (at, length, midi, v, pan, keep = 0.99) => both(guitar, pan, (bus, share) => {
    const wave = RATE / hz(midi) - 0.5, whole = Math.floor(wave - 0.2), part = wave - whole, c = (1 - part) / (1 + part), loop = new Float32Array(whole);
    let soft = 0, mean = 0, spot = 0, before = 0, x1 = 0, y1 = 0;
    for (let i = 0; i < whole; i++) { soft += 0.75 * (noise() - soft); loop[i] = soft; mean += soft / whole; }
    play(bus, at, length, 0.34 * v * share, () => {
      const now = loop[spot] - mean, average = keep * 0.5 * (now + before), tuned = c * average + x1 - c * y1;
      before = now; x1 = average; y1 = tuned; loop[spot] = tuned + mean; spot = (spot + 1) % whole;
      return now;
    });
  });
  const bass = (at, length, midi, v = 1) => {
    const d = hz(midi) / RATE, dull = filter("low", 900);
    let p = 0;
    play(low, at, length, 0.5 * v, (t) => { p = (p + d) % 1; return (0.75 * Math.sin(2 * Math.PI * p) + 0.5 * dull(2 * p - 1 - corner(p, d))) * Math.exp(-t * 3.2) + 0.3 * sine(hz(midi) * 2, t) * Math.exp(-t * 22); });
  };
  // The singer: soft reeds with a slide into each note and a vibrato that arrives late.
  let sung = 0;
  const sing = (at, length, midi, v = 1) => {
    const from = s.glide && sung ? Math.max(-3, Math.min(3, sung - midi)) : -0.7, dull = filter("low", 6500), chest = filter("peak", 1050, 1.4, 6);
    let p = 0, q = 0;
    sung = midi;
    play(voice, at, length, 0.2 * v, (t) => {
      const f = hz(midi + from * Math.exp(-t * 55) + 0.24 * Math.min(1, Math.max(0, t - 0.16) / 0.25) * Math.sin(2 * Math.PI * 5.6 * t)) / RATE;
      p = (p + f) % 1; q = (q + f * 1.004) % 1;
      const pulse = 2 * p - 1 - corner(p, f) - (2 * ((p + 0.42) % 1) - 1 - corner((p + 0.42) % 1, f));
      return (chest(dull(0.5 * pulse + 0.4 * (2 * q - 1 - corner(q, f)))) + 0.5 * Math.sin(2 * Math.PI * p)) * (0.72 + 0.28 * Math.exp(-t * 7)) * Math.min(1, t / 0.012, (length - t) / 0.05);
    });
  };
  const bow = (at, length, midi, v = 1) => strings.forEach((bus, side) => {
    const waves = [-9, 2, 11].map((cents, i) => ({ d: hz(midi + (side ? cents : -cents) / 100) / RATE, p: (i * 0.37 + side * 0.19) % 1 })), dull = filter("low", 5200), thin = filter("high", 420);
    play(bus, at, length, 0.05 * v, (t) => { let sum = 0; for (const w of waves) { w.p = (w.p + w.d) % 1; sum += 2 * w.p - 1 - corner(w.p, w.d); } return thin(dull(sum)) * Math.min(1, t / 0.12, (length - t) / 0.12); });
  });

  const note = (place, at, octave = 0) => s.tonic + (at >= lift - 0.01 ? 1 : 0) + 12 * (octave + Math.floor(place / 7)) + SCALE[((place % 7) + 7) % 7];
  const root = (degree, at) => { const midi = note(degree, at, -1); return midi > 46 ? midi - 12 : midi; };
  // Chord notes are moved by octaves into one narrow range, so the hands never jump.
  const voicing = (degree, at) => [0, 2, 4, 6].map((up) => { let midi = note(degree + up, at, 1); while (midi > s.tonic + 19) midi -= 12; while (midi < s.tonic + 7) midi += 12; return midi; });
  const sparkle = (at, up = true) => { for (let i = 0; i < 9; i++) mallet(at + i * 0.028, note((up ? i : 8 - i) * 2 - 2 * Math.floor(i / 3), at, 2), 0.35 + 0.04 * i, 0.2 + i * 0.07); };
  const riser = (from, to) => strings.forEach((bus) => { let l = 0, b = 0; const length = to - from; play(bus, from, length, 0.09, (t) => { const f = 2 * Math.sin((Math.PI * (500 + 6000 * (t / length) ** 2)) / RATE); l += f * b; b += f * (noise() - l - b * 0.5); return b * (t / length) ** 2; }); });

  const partAt = (at) => PARTS[schedule.findLast((scene) => scene.start <= at + 0.001).id];

  // Opening: a music box alone, then the drums tumble in.
  for (let i = 0, at = 0.05; at < opening - 0.45; i++, at = 0.05 + i * BEAT * 0.5) {
    const degree = [3, 4][Math.floor((i * BEAT * 0.5) / BAR) % 2];
    mallet(at, note(degree + s.figure[i % 8], at, 1), 1.15, i % 2 ? 0.62 : 0.38);
    if (i % 8 === 0) voicing(degree, at).forEach((midi) => { piano(at, 1.5, midi, 0.8); bow(at, Math.min(BAR, opening - at), midi + 12, 0.7); });
  }
  if (opening > 1) { riser(opening - 1, opening); for (let i = 0; i < 4; i++) { snare(opening - BEAT + i * STEP, 0.5 + 0.15 * i); if (i > 1) tom(opening - BEAT + i * STEP, 190 - i * 30); } }

  const bars = Math.ceil((ending - opening) / BAR - 0.01);
  let sinceChorus = 0;
  for (let bar = 0; bar < bars; bar++) {
    const start = opening + bar * BAR, count = Math.min(16, Math.round((ending - start) / STEP));
    if (count < 1) break;
    const middle = Math.min(start + BAR / 2, ending - 0.01), part = partAt(middle), next = bar + 1 === bars ? "end" : partAt(start + BAR * 1.5);
    sinceChorus = part === "chorus" ? sinceChorus + 1 : 0;
    const place = part === "chorus" ? (sinceChorus - 1) % 8 : bar % 4, degree = part === "chorus" ? CHORUS[place] : s.verse[place], chord = voicing(degree, middle);
    const turning = next !== part && count === 16, full = part === "chorus";

    for (let step = 0; step < count; step++) {
      const at = start + step * STEP + (step % 2 ? 0.006 : 0), last = turning && step >= 12;
      if (part !== "soft") {
        if (step % 4 === 0 && !last) kick(at);
        if (full && step === 14 && !last) kick(at, 0.7);
        if (step % 8 === 4 && !last) { snare(at, full ? 1 : 0.75); clap(at, full ? 1 : 0.5); }
        if (step % 4 === 2) hat(at, 0.16, full ? 17 : 30, full ? 1 : 0.7, 0.58);
        if (step % 2 === 0) hat(at, 0.04, 95, step % 4 ? 0.4 : 0.7, 0.42);
        if (full) tambourine(at, [1, 0.45, 0.8, 0.45][step % 4]);
      } else if (step % 4 === 0) { hat(at, 0.04, 80, 0.45, 0.42); if (step === 0) kick(at, 0.7); }
      if (last) { snare(at, 0.55 + 0.12 * (step - 12)); tom(at, [210, 170, 135, 105][step - 12], 0.8); }

      if (step % 2 === 0) {
        const eighth = step / 2, up = full ? s.bass[eighth] : part === "soft" ? (eighth ? _ : 0) : [0, _, _, 0, _, _, 7, _][eighth];
        if (up !== _) bass(at, full ? STEP * 1.8 : STEP * 5, root(degree, middle) + (up === 7 && full ? 12 : up), full ? 0.9 : 1);
        if (part === "verse") mallet(at, note(degree + s.figure[eighth], middle, 1), 1, eighth % 2 ? 0.64 : 0.36);
        if (part === "soft") piano(at, 1.2, note(degree + s.figure[eighth], middle, 1), 1.3, eighth % 2 ? 0.6 : 0.4);
        if (full && s.hook[place][eighth] !== _) {
          let long = 1;
          while (eighth + long < 8 && s.hook[place][eighth + long] === _) long++;
          const length = Math.min(long * 2 * STEP, ending - at) * 0.94, midi = note(s.hook[place][eighth], middle, 1);
          sing(at, length, midi); mallet(at, midi + 12, 0.6, 0.55);
          if (sinceChorus > 4) sing(at, length, note(s.hook[place][eighth] - 2, middle, 1), 0.32);
        }
      }
      if ((full ? s.comp : s.verseComp).includes(step) && part !== "soft") chord.forEach((midi, i) => { piano(at, full ? 0.42 : 0.6, midi, full ? 0.75 : 0.9, 0.35 + i * 0.1); });
      if (full && step % 4 !== 0) chord.slice(1).forEach((midi, i) => pluck(at + i * 0.004, step % 4 === 2 ? 0.13 : 0.05, midi + 12, step % 4 === 2 ? 0.55 : 0.28, 0.78));
    }
    // A slow answer from the strings.
    if (full || part === "soft") chord.forEach((midi, i) => { if (i !== 1) bow(start, count * STEP, midi + 12, full ? 0.75 : 1); });
    if (part === "soft") [4, 6, 7, 6].slice(0, Math.ceil(count / 4)).forEach((up, i) => { if (i % 2 === 0) sing(start + i * BEAT, BEAT * 1.8, note(degree + up - 2, middle, 1), 0.7); });
    if (turning) { sparkle(start + 12 * STEP); if (next === "chorus") riser(start + 8 * STEP, start + BAR); }
    if (full && sinceChorus === 1) crash(start);
  }
  for (const { start } of schedule.slice(1)) {
    crash(start, 0.6); sparkle(start + 0.02, false);
    if (!kickTimes.some((at) => Math.abs(at - start) < 0.03)) kick(start, 0.9);
  }

  // Ending: three hits, then the music box again over a held chord.
  [[3, 0], [4, 1.5], [0, 3]].forEach(([degree, beat], i) => {
    const at = ending + beat * BEAT, hold = i === 2 ? seconds - at : BEAT * 1.3;
    if (at >= seconds - 0.2) return;
    kick(at); snare(at, 0.9); crash(at, i === 2 ? 1 : 0.5); bass(at, Math.min(hold, 1.6), root(degree, at));
    voicing(degree, at).forEach((midi) => { piano(at, hold, midi, 1.3); bow(at, hold, midi + 12, 1.1); });
    sing(at, Math.min(hold, 1.5) * 0.95, note([5, 6, 7][i], at, 1));
  });
  for (let i = 0; i < 8; i++) { const at = ending + (3.5 + i * 0.25) * BEAT; if (at < seconds - 0.3) mallet(at, note([0, 2, 4, 7, 9, 11, 14, 14][i], at, 1), 0.9, 0.25 + i * 0.07); }

  const pump = new Float32Array(size).fill(1);
  for (const at of kickTimes) for (let i = 0, from = Math.round(at * RATE); i < BEAT * RATE && from + i < size; i++) pump[from + i] = Math.min(pump[from + i], 1 - 0.42 * Math.exp(-((i / RATE) ** 2) / 0.008));
  const air = [0, 1].map(() => filter("peak", 4200, 0.6, 5));
  const out = pair(), echo = Math.round(BEAT * 0.75 * RATE), delays = [new Float32Array(echo), new Float32Array(echo)];
  const rooms = [[1613, 1], [1999, -1], [2311, 1], [2767, -1], [3203, 1], [3673, -1]].map(([n, way]) => ({ loop: new Float32Array(n), way, soft: 0 }));
  let power = 0;
  for (let i = 0; i < size; i++) {
    const duck = pump[i], spot = i % echo, back = [delays[0][spot], delays[1][spot]];
    const tune = [0, 1].map((side) => bells[side][i] * 1.1 + keys[side][i] * duck + guitar[side][i] * 0.9 * duck);
    delays[0][spot] = voice[i] * 0.2 + bells[1][i] * 0.3 + back[1] * 0.35; delays[1][spot] = voice[i] * 0.2 + bells[0][i] * 0.3 + back[0] * 0.35;
    const send = voice[i] * 0.3 + drums[i] * 0.22 + (tune[0] + tune[1]) * 0.12 + (strings[0][i] + strings[1][i]) * 0.2;
    let left = 0, right = 0;
    for (const room of rooms) { const p = i % room.loop.length, old = room.loop[p]; room.soft += 0.4 * (old - room.soft); room.loop[p] = send + room.soft * 0.8; left += old; right += old * room.way; }
    const middle = kicks[i] * 0.52 + low[i] * 0.36 * duck + drums[i] * 0.85 + voice[i] * 0.95, fade = Math.min(1, (size - i) / RATE / 0.7) ** 1.5;
    [left, right].forEach((room, side) => { out[side][i] = air[side](middle + tune[side] + back[side] * 0.45 + strings[side][i] * 0.8 * duck + hats[side][i] * 1.7 + room * 0.1) * fade; });
    power += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
  }
  const gain = 0.18 / Math.sqrt(power / size);
  return out.map((side) => side.map((x) => Math.tanh(x * gain) * 0.8));
}
