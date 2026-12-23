import { hz, random, RATE } from "./sound.js";

const BEAT = 0.5;
const STEP = BEAT / 4;

const PROGRESSIONS = [
  [0, 9, 2, 7], [0, 5, 0, 7], [0, 10, 5, 0], [0, 5, 10, 5], [2, 7, 0, 9], [5, 7, 4, 9], [0, 4, 5, 7],
];
const CHORD = { 0: [0, 4, 7, 9], 2: [0, 3, 7, 10], 4: [0, 3, 7, 10], 5: [0, 4, 7, 9], 7: [0, 4, 7, 10], 8: [0, 4, 7, 12], 9: [0, 3, 7, 10], 10: [0, 4, 7, 9] };
// Each bass line lists [step, interval].
const BASSES = [
  [[0, 0], [2, 12], [3, 0], [6, 7], [8, 0], [10, 12], [11, 10], [14, 7]],
  [[0, 0], [3, 0], [4, 12], [7, 0], [8, 0], [11, 7], [12, 12], [14, 10]],
  [[0, 0], [2, 0], [3, 12], [6, 0], [7, 12], [10, 7], [12, 0], [14, 12], [15, 7]],
  [[0, 0], [4, 12], [6, 0], [7, 0], [10, 12], [12, 7], [13, 7], [15, 12]],
];
const KICKS = [[0, 6, 10], [0, 3, 8, 10], [0, 7, 10], [0, 2, 8, 11]];
const STABS = [[2, 6, 10, 14], [3, 6, 11, 14], [2, 5, 10, 13], [4, 7, 12, 15]];
const HOOKS = [[0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 10, 12], [0, 3, 4, 7, 10, 12, 14], [2, 3, 6, 8, 10, 11, 14], [0, 1, 4, 6, 9, 12]];
const SCALE = [0, 2, 4, 7, 9];

const PARTS = {
  start: "intro", journey: "verse", tokens: "verse", models: "chorus", guests: "chorus", "biggest-day": "break", rhythm: "verse",
  tools: "chorus", skills: "chorus", mcp: "verse", shipped: "chorus", personality: "break", card: "end",
};

function choose(song) {
  const next = random(song), pick = (list) => list[Math.floor(next() * list.length)];
  return {
    tonic: 36 + Math.floor(next() * 8), chords: pick(PROGRESSIONS), verseChords: pick(PROGRESSIONS), bass: pick(BASSES), chorusBass: pick(BASSES),
    kick: pick(KICKS), stab: pick(STABS), hook: pick(HOOKS), answer: pick(HOOKS), duty: pick([0.125, 0.25, 0.5]), swing: pick([0.1, 0.2, 0.3]),
    steps: Array.from({ length: 16 }, () => pick([-2, -1, -1, 0, 1, 1, 2])), top: pick([5, 6, 7]),
  };
}

export function compose(schedule, song) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds, size = Math.round(seconds * RATE);
  const track = () => new Float32Array(size);
  const s = choose(song), chance = random(song ^ 0x5bd1e995), noise = () => chance() * 2 - 1;
  const lead = track(), second = track(), chords = track(), low = track(), drums = track(), hats = track();

  const play = (bus, at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = 0; i < count && from + i < size; i++) {
      const t = i / RATE;
      bus[from + i] += volume * wave(t) * Math.min(1, t / 0.0015, (length - t) / 0.004);
    }
  };

  // Rounding the corners of the square wave stops high notes from whistling out of tune.
  const corner = (p, d) => (p < d ? 2 * (p / d) - (p / d) ** 2 - 1 : p > 1 - d ? ((p - 1) / d) ** 2 + 2 * ((p - 1) / d) + 1 : 0);
  const saw = (p, d) => 2 * p - 1 - corner(p, d);
  const square = (bus, at, length, midi, volume, { duty = 0.5, fade = 3, wobble = 0, slide = 0, spin = [0] } = {}) => {
    let p = 0;
    play(bus, at, length, volume, (t) => {
      const bend = slide * Math.exp(-t * 40) + (t > 0.14 ? wobble * Math.sin(2 * Math.PI * 5.5 * t) : 0);
      const d = hz(midi + spin[Math.floor(t * 30) % spin.length] + bend) / RATE;
      p = (p + d) % 1;
      return 0.5 * (saw(p, d) - saw((p + duty) % 1, d)) * Math.exp(-t * fade);
    });
  };
  // Old consoles drew this wave in 16 levels, which gives the bass its buzz.
  const triangle = (at, length, midi) => {
    let p = 0;
    play(low, at, length, 1, (t) => {
      p = (p + hz(midi) / RATE) % 1;
      return Math.round((4 * Math.abs(p - 0.5) - 1) * 7.5) / 7.5 * Math.exp(-t * 2);
    });
  };
  // Holding each random value for a few samples lowers the pitch of the noise.
  const crunch = (bus, at, length, volume, hold, fade) => {
    let i = 0, now = 0;
    play(bus, at, length, volume, (t) => { if (i++ % hold === 0) now = noise() > 0 ? 1 : -1; return now * Math.exp(-t * fade); });
  };
  const kick = (at, v = 1) => { play(drums, at, 0.16, 0.95 * v, (t) => Math.sin(2 * Math.PI * (52 * t + 3.6 * (1 - Math.exp(-t * 45)))) * Math.exp(-t * 16)); crunch(drums, at, 0.012, 0.25 * v, 6, 100); };
  const snare = (at, v = 1) => { crunch(drums, at, 0.16, 0.42 * v, 4, 24); play(drums, at, 0.08, 0.4 * v, (t) => Math.sin(2 * Math.PI * 210 * t) * Math.exp(-t * 40)); };
  const hat = (at, v) => crunch(hats, at, 0.05, 0.13 * v, 1, 75);
  const burst = (at) => crunch(hats, at, 0.5, 0.3, 2, 9);

  const root = (degree) => { const midi = s.tonic + degree; return midi > 45 ? midi - 12 : midi; };
  const middle = (degree) => { const midi = s.tonic + 24 + degree; return midi > 67 ? midi - 12 : midi; };
  const when = (start, step) => start + (step + (step % 2 ? s.swing : 0)) * STEP;
  const chop = (at, length, degree, v = 1) => square(chords, at, length, middle(degree), 0.5 * v, { duty: 0.25, fade: 9, spin: CHORD[degree] });
  const jump = (at, degree) => [0, 1, 2, 3].forEach((n) => square(second, at + n * STEP / 2, STEP / 2, middle(degree) + 12 + [...CHORD[degree].slice(0, 3), 12][n], 0.55, { duty: 0.5, fade: 4 }));
  const fill = (start, from, to) => { for (let step = from; step < to; step++) { snare(when(start, step), 0.5 + 0.5 * (step - from) / (to - from)); if (step % 2 === 0) kick(when(start, step), 0.8); } };

  const scale = (place) => SCALE[((place % 5) + 5) % 5];
  const note = (place) => s.tonic + 36 + 12 * Math.floor(place / 5) + scale(place);
  const inChord = (place, degree) => CHORD[degree].some((n) => (degree + n) % 12 === scale(place));
  const sing = (at, length, midi) => {
    square(lead, at, length, midi, 0.6, { duty: s.duty, fade: 2.2, wobble: 0.18, slide: -0.7 });
    square(second, at + 1.5 * BEAT, length, midi, 0.14, { duty: s.duty, fade: 3 });
  };
  const hook = (start, bar, degree, count, harmony) => {
    const half = bar % 2, rhythm = (half ? s.answer : s.hook).filter((step) => step < count);
    let place = [2, 4, 3, s.top - 1][bar % 4];
    rhythm.forEach((step, i) => {
      place = Math.max(0, Math.min(s.top + 1, place + s.steps[half * 8 + i]));
      if (step % 4 === 0 || i === rhythm.length - 1) for (const near of [0, 1, -1, 2, -2]) if (inChord(place + near, degree)) { place += near; break; }
      const at = when(start, step), length = Math.min(0.42, when(start, rhythm[i + 1] ?? count) - at) * 0.88;
      sing(at, length, note(place));
      if (harmony) square(second, at, length, note(place - 2), 0.3, { duty: 0.25, fade: 3 });
    });
  };

  const opening = schedule[1].start, ending = schedule.at(-1).start;
  const partAt = (at) => PARTS[schedule.findLast((scene) => scene.start <= at + 0.001).id];
  const chordAt = (at) => at >= ending ? 0 : (partAt(at) === "verse" ? s.verseChords : s.chords)[Math.floor((at - opening) / (4 * BEAT) + 0.01) % 4];
  const groove = (start, line, degree, count) => line.forEach(([step, up], i) => {
    if (step >= count) return;
    const at = when(start, step), until = when(start, Math.min(line[i + 1]?.[0] ?? 16, count));
    triangle(at, Math.min(0.3, (until - at) * 0.85), root(degree) + (up === 10 && CHORD[degree][3] !== 10 ? 9 : up));
  });

  const total = Math.round(opening / STEP);
  for (let step = 0; step < total; step++) {
    const at = when(0, step), climb = CHORD[s.chords[0]];
    if (step < total - 4) square(lead, at, STEP * 0.8, middle(s.chords[0]) + climb[step % 4] + 12 * (Math.floor(step / 4) % 2), 0.45, { duty: s.duty, fade: 6 });
    if (step >= 8 && step < total - 4) hat(at, step % 2 ? 0.6 : 1);
  }
  groove(opening - 2, s.bass, s.chords[0], 12);
  fill(opening - 0.5, 0, 4);

  const bars = Math.ceil((ending - opening) / (4 * BEAT) - 0.01);
  for (let bar = 0; bar < bars; bar++) {
    const start = opening + bar * 4 * BEAT, count = Math.min(16, Math.round((ending - start) / STEP));
    const part = partAt(Math.min(start + BEAT, ending - 0.01)), next = bar + 1 === bars ? "end" : partAt(start + 5 * BEAT);
    const degree = (part === "verse" ? s.verseChords : s.chords)[bar % 4];
    const beats = next !== part || bar % 4 === 3 ? count - 4 : count;

    groove(start, part === "chorus" ? s.chorusBass : s.bass, degree, count);
    for (let step = 0; step < beats; step++) {
      const at = when(start, step);
      if (s.kick.includes(step)) kick(at);
      if (step % 8 === 4) snare(at);
      if (part === "break") { if (step % 4 === 2) hat(at, 1.3); } else hat(at, [1, 0.45, 1.2, 0.6][step % 4]);
    }
    if (beats < count) fill(start, beats, count);
    for (const step of s.stab) if (step < count) chop(when(start, step), 0.11, degree, part === "verse" ? 1 : 0.7);
    if (part === "chorus" || (part === "verse" && bar % 2 === 1) || part === "break") hook(start, bar, degree, count, part === "chorus");
  }

  for (const { start } of schedule.slice(1)) { kick(start); snare(start, 0.8); burst(start); jump(start, chordAt(start)); }

  [[0, 0], [1, 8], [2, 10], [3, 0]].forEach(([beat, degree], i) => {
    const at = ending + beat * BEAT, length = i === 3 ? seconds - at - 0.15 : BEAT * 0.9, fade = i === 3 ? 0.9 : 2;
    kick(at); snare(at); if (i === 3) burst(at);
    triangle(at, length, root(degree));
    square(chords, at, length, middle(degree), 0.5, { duty: 0.25, fade, spin: CHORD[degree] });
    square(lead, at, length, s.tonic + 36 + [7, 8, 10, 12][i], 0.6, { duty: s.duty, fade, wobble: 0.18 });
    square(second, at, length, s.tonic + 36 + [4, 3, 5, 7][i], 0.35, { duty: 0.25, fade });
  });

  const out = [track(), track()];
  let power = 0;
  for (let i = 0; i < size; i++) {
    const both = { lead: lead[i] * 0.95, bass: low[i] * 0.33, drums: drums[i] * 0.75 }, sum = both.lead + both.bass + both.drums;
    const fade = Math.min(1, (size - i) / RATE / 0.9) ** 1.5, c = chords[i] * 1.5, h = second[i] * 0.9, y = hats[i] * 1.5;
    out[0][i] = (sum + c + h * 0.45 + y * 0.7) * fade;
    out[1][i] = (sum + c * 0.45 + h + y) * fade;
    power += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
  }
  const gain = 0.18 / Math.sqrt(power / size);
  return out.map((side) => side.map((x) => Math.tanh(x * gain) * 0.8));
}
