export const RATE = 44100;

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Math.random would make every render differ.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toWav([left, right]) {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write("RIFF", 0); data.writeUInt32LE(36 + left.length * 4, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) { data.writeInt16LE(Math.round(left[i] * 32767), 44 + i * 4); data.writeInt16LE(Math.round(right[i] * 32767), 46 + i * 4); }
  return data;
}
