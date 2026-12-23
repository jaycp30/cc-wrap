// The soundtrack, written in code: no downloads, no licences, and it always fits the scenes.
// 120 beats a minute puts a beat on every half second. Scenes start on whole seconds, so every cut is on the beat.
// The same schedule always gives the same samples.

const RATE = 44100;
const BEAT = 0.5;
const BAR = 4 * BEAT;

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// One chord per bar, as MIDI notes: C major 7, A minor 7, F major 7, G 6.
const CHORDS = [
  { bass: 36, notes: [60, 64, 67, 71] },
  { bass: 33, notes: [57, 60, 64, 67] },
  { bass: 29, notes: [57, 60, 65, 64] },
  { bass: 31, notes: [59, 62, 67, 64] },
];

// Which parts play in each scene. The story starts sparse, fills up, and takes a breath before the face appears.
const PARTS = {
  start: "", journey: "keys kick", tokens: "keys kick bass", models: "keys kick bass clap hats",
  guests: "keys kick bass clap hats", "biggest-day": "keys kick bass clap", rhythm: "keys bass hats",
  tools: "keys kick bass clap hats", skills: "keys kick bass clap hats", mcp: "keys kick bass clap hats",
  shipped: "keys kick bass clap hats", personality: "keys bass", card: "",
};

/** The soundtrack for one schedule, as samples from -1 to 1. */
export function compose(schedule) {
  const seconds = schedule.at(-1).start + schedule.at(-1).seconds;
  const out = new Float32Array(Math.round(seconds * RATE));

  // Repeatable noise. Math.random would make every render sound slightly different.
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };

  /** Adds one sound. `wave` gets the seconds since it began. A 3 ms fade at both ends prevents clicks. */
  const play = (at, length, volume, wave) => {
    const from = Math.round(at * RATE), count = Math.round(length * RATE);
    for (let i = 0; i < count && from + i < out.length; i++) {
      const t = i / RATE;
      out[from + i] += volume * wave(t) * Math.min(1, t / 0.003, (length - t) / 0.003);
    }
  };
  const sine = (frequency, t) => Math.sin(2 * Math.PI * frequency * t);

  const kick = (at, volume = 0.5) => play(at, 0.3, volume, (t) => Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11));
  const clap = (at) => play(at, 0.18, 0.16, (t) => noise() * Math.exp(-t * 26));
  // Subtracting the sample before keeps only the bright part of the noise, which sounds like a hi-hat.
  const hat = (at, volume) => { let last = 0; play(at, 0.05, volume, (t) => { const now = noise(), bright = now - last; last = now; return bright * Math.exp(-t * 90); }); };
  const bass = (at, midi, length) => play(at, length, 0.24, (t) => (sine(hz(midi), t) + 0.35 * sine(hz(midi) * 2, t)) * Math.exp(-t * 3));
  // A wooden mallet: the note, plus a short knock two octaves up.
  const mallet = (at, midi, volume = 0.12) => play(at, 0.7, volume, (t) => sine(hz(midi), t) * Math.exp(-t * 6) + 0.3 * sine(hz(midi) * 4, t) * Math.exp(-t * 30));
  // The rubber stamp that opens each scene.
  const stamp = (at) => { kick(at, 0.6); play(at, 0.12, 0.2, (t) => noise() * Math.exp(-t * 45)); };
  // Paper sliding in, just before a cut.
  const swish = (at) => { let smooth = 0; play(at, 0.4, 0.3, (t) => { smooth += 0.12 * (noise() - smooth); return smooth * (t / 0.4) ** 2; }); };

  for (const [i, scene] of schedule.entries()) {
    const has = (part) => PARTS[scene.id].split(" ").includes(part);
    if (i > 0) { swish(scene.start - 0.4); stamp(scene.start); }
    for (let step = 0; step < scene.seconds * 4; step++) {
      // A step is half a beat. Position is counted from the start of the film, so the groove runs on through cuts.
      const at = scene.start + step * (BEAT / 2), place = Math.round((at % BAR) / (BEAT / 2));
      const chord = CHORDS[Math.floor(at / BAR) % CHORDS.length];
      if (has("kick") && place % 4 === 0 && step > 0) kick(at);
      if (has("clap") && place % 4 === 2) clap(at);
      if (has("hats")) hat(at, place % 2 ? 0.07 : 0.035);
      if (has("bass") && [0, 3, 6].includes(place)) bass(at, chord.bass + (place === 6 ? 12 : 0), 0.45);
      if (has("keys") && [0, 1, 3, 4, 6].includes(place)) mallet(at, chord.notes[[0, 1, 2, 3, 2, 1, 3, 0][place]] + 12);
    }
  }

  // The opening: two blinks of the prompt, then the headline.
  mallet(0.1, 72); mallet(0.6, 79);
  // The ending: one last chord that rings out.
  const last = schedule.at(-1).start;
  bass(last, 36, 2);
  for (const [i, midi] of [60, 64, 67, 71, 76].entries()) {
    play(last + 0.3 + i * 0.07, 3.2, 0.1, (t) => (sine(hz(midi + 12), t) + 0.2 * sine(hz(midi + 24), t)) * Math.exp(-t * 1.6));
  }

  // Social apps play videos at about -14 LUFS, which these two numbers give once the renderer makes it stereo.
  // tanh rounds off the peaks where sounds pile up.
  let loudest = 0;
  for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * 2.1); loudest = Math.max(loudest, Math.abs(out[i])); }
  return out.map((sample) => (sample / loudest) * 0.8);
}

/** Samples as a WAV file: one channel, 16 bits. */
export function toWav(samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(samples[i] * 32767), 44 + i * 2);
  return data;
}
