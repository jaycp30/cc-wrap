import { filter, hz, random, RATE } from "./sound.js";

// Scenes last whole seconds, so 120 beats a minute puts every cut on a beat.
const BEAT = 0.5;
const STEP = BEAT / 4;

// Japanese five-note scales: in, hirajoshi, insen and yo.
const SCALES = [[0, 1, 5, 7, 8], [0, 2, 3, 7, 8], [0, 1, 5, 7, 10], [0, 2, 5, 7, 9]];
// Each number is a place in the scale, held for one bar.
const ROOTS = [[0, 0, 4, 3], [0, 0, 0, 1], [0, 4, 0, 3], [0, 0, 2, 1]];
// The bass leaves room for the kick on every fourth step.
const BASSES = [
  [0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 0, 12, 0, 7],
  [0, 0, 0, 12, 0, 12, 0, 0, 0, 0, 0, 12, 0, 7, 12, 0],
  [0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 12],
];
const HOOKS = [[0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 10, 12, 14], [0, 3, 4, 7, 10, 12], [0, 4, 6, 7, 10, 13, 14], [0, 1, 3, 6, 8, 9, 11, 14]];
const PLUCKS = [[0, 3, 6, 8, 11, 14], [0, 2, 5, 8, 10, 13], [0, 3, 5, 8, 11, 13, 14], [2, 4, 7, 10, 12, 15]];
const SHIMES = [[2, 3, 6, 10, 11, 14], [3, 6, 7, 11, 14, 15], [2, 5, 6, 10, 13, 14]];

const PARTS = {
  start: "intro", journey: "verse", tokens: "verse", models: "chorus", guests: "chorus", "biggest-day": "break", rhythm: "verse",
  tools: "chorus", skills: "chorus", mcp: "verse", shipped: "chorus", personality: "break", card: "end",
};

const KICK = 0.6, BASS = 0.34, TAIKO = 0.6, DRUMS = 1.3, FLUTE = 0.6, KOTO = 2.1, LEAD = 1.5, PAD = 0.9, HATS = 1.9;

function choose(song) {
  const next = random(song), pick = (list) => list[Math.floor(next() * list.length)];
  return {
    tonic: 33 + Math.floor(next() * 7), scale: pick(SCALES), roots: pick(ROOTS), chorusRoots: pick(ROOTS), bass: pick(BASSES), chorusBass: pick(BASSES),
    hook: pick(HOOKS), answer: pick(HOOKS), pluck: pick(PLUCKS), shime: pick(SHIMES), squelch: 5 + next() * 5,
    steps: Array.from({ length: 16 }, () => pick([-2, -1, -1, 1, 1, 2])), wander: Array.from({ length: 16 }, () => pick([-1, 0, 1, 1, 2, 3])), top: pick([5, 6, 7]),
  };
}

export function compose(schedule, song) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds, size = Math.round(seconds * RATE);
  const track = () => new Float32Array(size), pair = () => [track(), track()];
  const s = choose(song), chance = random(song ^ 0x5bd1e995), noise = () => chance() * 2 - 1;
  const kicks = track(), low = track(), drums = track(), taiko = track(), flute = track(), koto = pair(), lead = pair(), pad = pair(), hats = pair();
  const kickTimes = [];

  const play = (bus, at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = Math.max(0, -from); i < count && from + i < size; i++) {
      const t = i / RATE;
      bus[from + i] += volume * wave(t) * Math.min(1, t / 0.001, (length - t) / 0.005);
    }
  };
  const both = (buses, pan, draw) => buses.forEach((bus, side) => draw(bus, side ? pan : 1 - pan, side));

  const kick = (at, v = 1) => {
    kickTimes.push(at);
    play(kicks, at, 0.34, v, (t) => Math.tanh(1.6 * Math.sin(2 * Math.PI * (46 * t + 5.2 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 8.5)));
    play(kicks, at, 0.012, 0.3 * v, (t) => noise() * Math.exp(-t * 350));
  };
  const clap = (at, v = 1) => {
    const narrow = filter("peak", 1500, 0.9, 9), thin = filter("high", 700);
    play(drums, at, 0.26, 0.4 * v, (t) => {
      const hands = t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 19);
      return 0.55 * narrow(thin(noise())) * hands;
    });
  };
  const hat = (at, length, fade, v, pan) => both(hats, pan, (bus, share) => { const thin = filter("high", 7200); play(bus, at, length, v * share * 2, (t) => thin(noise()) * Math.exp(-t * fade)); });
  const closed = (at, v) => hat(at, 0.05, 90, 0.3 * v, 0.42);
  const open = (at, v = 1) => hat(at, 0.2, 17, 0.36 * v, 0.56);
  const wash = (at, v = 1) => hat(at, 1.6, 3, 0.42 * v, 0.5);

  // A big skin drum: the pitch drops as the skin relaxes, and a stick clicks on top.
  const odaiko = (at, v = 1, pitch = 62) => {
    play(taiko, at, 0.9, v, (t) => (Math.sin(2 * Math.PI * (pitch * t + 1.5 * (1 - Math.exp(-t * 24)))) + 0.4 * Math.sin(2 * Math.PI * pitch * 1.59 * t) * Math.exp(-t * 9)) * Math.exp(-t * 5.5));
    const dull = filter("low", 1800); play(taiko, at, 0.05, 0.8 * v, (t) => dull(noise()) * Math.exp(-t * 90));
  };
  const shime = (at, v = 1) => {
    const skin = filter("peak", 1100, 2, 10);
    play(taiko, at, 0.11, 0.42 * v, (t) => (Math.sin(2 * Math.PI * (395 * t + 0.7 * (1 - Math.exp(-t * 80)))) + 0.35 * skin(noise())) * Math.exp(-t * 42));
  };
  const clapper = (at, v = 1) => play(drums, at, 0.14, 0.55 * v, (t) => (Math.sin(2 * Math.PI * 1290 * t) + 0.6 * Math.sin(2 * Math.PI * 2130 * t) + 0.3 * Math.sin(2 * Math.PI * 3370 * t)) * Math.exp(-t * 48));
  const bell = (at, v = 1) => play(drums, at, 0.9, 0.1 * v, (t) => [1, 1.51, 2.27, 2.94, 4.1].reduce((sum, n, i) => sum + Math.sin(2 * Math.PI * 1480 * n * t) * Math.exp(-t * (5 + i * 4)), 0));

  // A plucked string: a burst of noise going round a loop one wave long, losing a little each time.
  const string = (bus, at, length, midi, volume, keep) => {
    const wave = RATE / hz(midi) - 0.5, whole = Math.floor(wave - 0.2), part = wave - whole, c = (1 - part) / (1 + part);
    const loop = new Float32Array(whole), nail = Math.max(2, Math.floor(whole * 0.13));
    let mean = 0, spot = 0, before = 0, x1 = 0, y1 = 0;
    for (let i = 0; i < whole; i++) loop[i] = noise();
    for (let i = whole - 1; i >= nail; i--) loop[i] -= 0.85 * loop[i - nail];
    for (let i = 0; i < whole; i++) mean += loop[i] / whole;
    for (let i = 0; i < whole; i++) loop[i] -= mean;
    play(bus, at, length, volume, () => {
      const now = loop[spot], average = keep * 0.5 * (now + before), tuned = c * average + x1 - c * y1;
      before = now; x1 = average; y1 = tuned; loop[spot] = tuned; spot = (spot + 1) % whole;
      return now;
    });
  };
  const pluckKoto = (at, length, midi, v = 1, pan = 0.5) => both(koto, pan, (bus, share) => string(bus, at, length, midi, 0.8 * v * share, 0.997));

  const corner = (p, d) => (p < d ? 2 * (p / d) - (p / d) ** 2 - 1 : p > 1 - d ? ((p - 1) / d) ** 2 + 2 * ((p - 1) / d) + 1 : 0);
  const acid = (at, length, midi, accent, open) => {
    const d = hz(midi) / RATE, top = (accent ? 1.5 : 1) * open;
    let p = 0, l = 0, b = 0;
    play(low, at, length, accent ? 1 : 0.8, (t) => {
      p = (p + d) % 1;
      const f = 2 * Math.sin((Math.PI * Math.min(6500, 130 + 2600 * top * Math.exp(-t * 17))) / RATE);
      l += f * b; b += f * (2 * p - 1 - corner(p, d) - l - b / s.squelch * 2.2);
      return Math.tanh(l * 1.5) * Math.exp(-t * 3);
    });
  };
  const sing = (at, length, midi, v = 1) => lead.forEach((bus, side) => {
    const waves = [-13, -5, 4, 12].map((cents, i) => ({ d: hz(midi + (side ? cents : -cents) / 100) / RATE, p: (i * 0.29 + side * 0.13) % 1 })), dull = filter("low", 5200);
    play(bus, at, length, 0.2 * v, (t) => {
      let sum = 0;
      for (const w of waves) { w.p = (w.p + w.d) % 1; sum += 2 * w.p - 1 - corner(w.p, w.d); }
      return dull(sum) * (0.45 + 0.55 * Math.exp(-t * 9)) * Math.min(1, (length - t) / 0.03);
    });
  });
  // The flute slides up into each note, and its vibrato grows.
  const blow = (at, length, midi, v = 1) => {
    let p = 0;
    const breath = filter("peak", hz(midi) * 2, 3, 14), thin = filter("high", 500);
    play(flute, at, length, 0.5 * v, (t) => {
      p += hz(midi - 1.1 * Math.exp(-t * 16) + 0.28 * Math.min(1, t / 0.7) * Math.sin(2 * Math.PI * 4.7 * t)) / RATE;
      const w = 2 * Math.PI * p, body = Math.sin(w) + 0.32 * Math.sin(2 * w) + 0.11 * Math.sin(3 * w);
      return (body + breath(thin(noise())) * (0.07 + 0.35 * Math.exp(-t * 22))) * Math.min(1, t / 0.06, (length - t) / 0.14);
    });
  };

  const five = (place) => s.scale[((place % 5) + 5) % 5] + 12 * Math.floor(place / 5);
  const root = (place) => { const midi = s.tonic + five(place); return midi > 41 ? midi - 12 : midi; };
  const note = (place, octave) => s.tonic + 12 * octave + five(place);
  // Stacked scale notes, like the mouth organ of court music.
  const cluster = (at, length, place, v = 1) => [0, 2, 3, 5, 7].forEach((up, i) => pad.forEach((bus, side) => {
    const f = hz(note(place + up, 3) + (side ? 0.05 : -0.05));
    play(bus, at, length, 0.085 * v, (t) => (Math.sin(2 * Math.PI * f * t + i) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.22 * Math.sin(6 * Math.PI * f * t)) * Math.min(1, t / 0.35, (length - t) / 0.3));
  }));

  const roll = (from, to, v = 1) => { const count = Math.round((to - from) / (STEP / 2)); for (let i = 0; i < count; i++) { const up = i / count; shime(from + i * (STEP / 2), (0.35 + 0.75 * up) * v); if (i % 4 === 0) odaiko(from + i * (STEP / 2), (0.4 + 0.4 * up) * v, 78); } };
  const sweep = (from, to) => pad.forEach((bus) => { let l = 0, b = 0; const length = to - from; play(bus, from, length, 0.32, (t) => { const f = 2 * Math.sin((Math.PI * (300 + 5200 * (t / length) ** 2)) / RATE); l += f * b; b += f * (noise() - l - b * 0.35); return b * (t / length) ** 1.6; }); });

  const hook = (start, bar, count, v) => {
    const half = bar % 2, rhythm = (bar % 4 === 3 ? s.answer : s.hook).filter((step) => step < count);
    let place = [2, 2, 4, s.top - 1][bar % 4];
    rhythm.forEach((step, i) => {
      place = Math.max(0, Math.min(s.top + 1, place + s.steps[half * 8 + i]));
      if (i === rhythm.length - 1) place = half ? 5 : 3;
      const at = start + step * STEP, length = Math.min(0.4, ((rhythm[i + 1] ?? count) - step) * STEP) * 0.92;
      sing(at, length, note(place, 2), v);
      pluckKoto(at, 0.7, note(place, 3), 0.6 * v, 0.62);
    });
  };
  const arpeggio = (start, bar, count, degree, v) => {
    let place = degree;
    s.pluck.forEach((step, i) => {
      if (step >= count) return;
      place = Math.max(0, Math.min(9, place + s.wander[(bar % 2) * 8 + i] * (i % 3 === 2 ? -1 : 1)));
      const at = start + step * STEP, pan = i % 2 ? 0.7 : 0.3;
      if (step % 8 === 0) pluckKoto(at - 0.045, 0.06, note(place + 1, 3), 0.4 * v, pan);
      pluckKoto(at, 0.9, note(place, 3), v, pan);
    });
  };

  const opening = schedule[1].start, ending = schedule.at(-1).start;
  const partAt = (at) => PARTS[schedule.findLast((scene) => scene.start <= at + 0.001).id];

  // Wooden clappers speed up, as they do before the curtain opens on a kabuki play.
  for (let at = 0.02, gap = 0.52; at < opening - 0.55; at += gap, gap = Math.max(0.055, gap * 0.8)) clapper(at, 0.6 + 0.4 * (at / opening));
  odaiko(0.02, 0.9); cluster(0, opening, 0, 1.1); sweep(opening - 1.5, opening); roll(opening - 0.5, opening);

  const bars = Math.ceil((ending - opening) / (4 * BEAT) - 0.01);
  for (let bar = 0; bar < bars; bar++) {
    const start = opening + bar * 4 * BEAT, count = Math.min(16, Math.round((ending - start) / STEP));
    const part = partAt(Math.min(start + 0.01, ending - 0.01)), next = bar + 1 === bars ? "end" : partAt(start + 4 * BEAT + 0.01);
    const degree = (part === "chorus" ? s.chorusRoots : s.roots)[bar % 4], building = next !== part && count >= 8;
    const beats = building ? count - 4 : count, openness = part === "chorus" ? 1 : 0.45 + 0.4 * ((bar % 4) / 3);

    for (let step = 0; step < count; step++) {
      const at = start + step * STEP;
      if (part === "break") {
        if (step === 0 || step === 6 || step === 10) odaiko(at, step ? 0.6 : 0.9);
        if (step < beats && step % 4 === 2) closed(at, 0.7);
        continue;
      }
      if (step % 4 === 0 && step < beats) kick(at);
      if (step % 4) acid(at, STEP * 0.92, root(degree) + (part === "chorus" ? s.chorusBass : s.bass)[step], step % 4 === 2, openness);
      if (step >= beats) continue;
      closed(at, [0.5, 0.75, 0.3, 0.75][step % 4]);
      if (step % 4 === 2) open(at, part === "chorus" ? 1 : 0.7);
      if (step % 8 === 4 && part === "chorus") clap(at);
      if (s.shime.includes(step)) shime(at, part === "chorus" ? 0.55 : 0.7);
    }
    if (part === "chorus") hook(start, bar, count, 1);
    if (part === "verse") arpeggio(start, bar, count, degree, 1);
    if (part === "break") {
      cluster(start, count * STEP, degree, 1.2);
      const place = [4, 6, 5, 3][bar % 4];
      blow(start + 0.02, 5 * STEP, note(place, 3)); blow(start + 6 * STEP, 2 * STEP, note(place + 1, 3), 0.8);
      if (count > 9) blow(start + 8 * STEP, (count - 8) * STEP, note(place - 1, 3));
      arpeggio(start, bar, count, degree, 0.5);
    }
    if (building) { roll(start + beats * STEP, start + count * STEP, 0.9); sweep(start + Math.max(0, count - 8) * STEP, start + count * STEP); }
  }

  for (const { start } of schedule.slice(1)) { odaiko(start, 1); kick(start); bell(start); wash(start, 0.8); }

  [0, 1, 2].forEach((beat) => { const at = ending + beat * BEAT; kick(at); odaiko(at, 1); clap(at); acid(at, STEP * 2, root(0), true, 1); sing(at, BEAT * 0.8, note([3, 4, 5][beat], 2)); });
  for (let i = 0; i < 12; i++) pluckKoto(ending + 2.5 * BEAT + i * 0.035, 2, note(i, 3), 0.7, 0.25 + i * 0.045);
  const last = ending + 3 * BEAT + 0.1, ring = seconds - last - 0.1;
  odaiko(last, 1.1); bell(last, 1.3); wash(last); cluster(last, ring, 0, 1.4); blow(last, Math.min(ring, 1.8), note(5, 3));

  const pump = new Float32Array(size).fill(1);
  for (const at of kickTimes) for (let i = 0, from = Math.round(at * RATE); i < BEAT * RATE && from + i < size; i++) pump[from + i] = Math.min(pump[from + i], 1 - 0.8 * Math.exp(-((i / RATE) ** 2) / 0.016));

  const out = pair(), echo = Math.round(BEAT * 0.75 * RATE), delays = [new Float32Array(echo), new Float32Array(echo)];
  const rooms = [[1557, 1.0], [1933, -1], [2251, 1], [2707, -1], [3109, 1], [3571, -1]].map(([n, way]) => ({ loop: new Float32Array(n), way, soft: 0 }));
  let power = 0;
  for (let i = 0; i < size; i++) {
    const duck = pump[i], spot = i % echo, back = [delays[0][spot], delays[1][spot]];
    const tune = [0, 1].map((side) => koto[side][i] * KOTO + lead[side][i] * LEAD * duck);
    delays[0][spot] = tune[1] * 0.4 + flute[i] * 0.2 + back[1] * 0.42; delays[1][spot] = tune[0] * 0.4 + flute[i] * 0.2 + back[0] * 0.42;
    const send = taiko[i] * 0.16 + drums[i] * 0.3 + flute[i] * 0.3 + (tune[0] + tune[1]) * 0.12;
    let left = 0, right = 0;
    for (const room of rooms) { const p = i % room.loop.length, old = room.loop[p]; room.soft += 0.45 * (old - room.soft); room.loop[p] = send + room.soft * 0.8; left += old; right += old * room.way; }
    const middle = kicks[i] * KICK + low[i] * BASS * duck + taiko[i] * TAIKO + drums[i] * DRUMS + flute[i] * FLUTE;
    const fade = Math.min(1, (size - i) / RATE / 0.9) ** 1.5;
    [left, right].forEach((room, side) => { out[side][i] = (middle + tune[side] + back[side] * 0.5 * duck + pad[side][i] * PAD * duck + hats[side][i] * HATS + room * 0.09) * fade; });
    power += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
  }
  const gain = 0.18 / Math.sqrt(power / size);
  return out.map((side) => side.map((x) => Math.tanh(x * gain) * 0.8));
}
