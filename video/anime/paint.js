// Paints clouds, trees and hills once, as brightness only. Colours are added while drawing, so the light can change.
(() => {
  const T = window.THREE;
  if (T.ColorManagement) T.ColorManagement.enabled = false;
  const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
  const mix = (a, b, p) => a + (b - a) * p;
  const ease = (x) => { const p = clamp(x); return p * p * (3 - 2 * p); };
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const grid = Float32Array.from({ length: 65536 }, random(3));
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), f = ease(x - i), g = ease(y - j), at = (a, b) => grid[((b & 255) << 8) | (a & 255)];
    return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g);
  }
  const rough = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

  const LIGHT = (() => { const l = [-0.55, -0.72, 0.42], n = Math.hypot(...l); return l.map((v) => v / n); })();

  /** Lumps on lumps on lumps, like a cauliflower. */
  function lumps(next, x, y, r, depth, out, z = 0) {
    out.push([x, y, z, r]);
    if (!depth) return;
    const count = 7 + Math.floor(next() * 4);
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * (1.12 + (i / (count - 1)) * 0.86 + (next() - 0.5) * 0.25) + (next() < 0.25 ? Math.PI * (next() - 0.5) : 0), size = r * (0.3 + next() * 0.3);
      lumps(next, x + Math.cos(angle) * r * 0.82, y + Math.sin(angle) * r * 0.78, size, depth - 1, out, z + r * (0.15 + next() * 0.55));
    }
  }

  /** Finds the front surface of many balls and how much light it gets. */
  function surface(w, h, balls) {
    const deep = new Float32Array(w * h).fill(-1e9), shade = new Float32Array(w * h), cover = new Float32Array(w * h);
    for (const [cx, cy, cz, r] of balls) {
      for (let y = Math.max(0, Math.floor(cy - r - 1)); y < Math.min(h, cy + r + 1); y++) for (let x = Math.max(0, Math.floor(cx - r - 1)); x < Math.min(w, cx + r + 1); x++) {
        const dx = (x - cx) / r, dy = (y - cy) / r, far = dx * dx + dy * dy, i = y * w + x;
        const edge = clamp((1 - Math.sqrt(far)) * r + 0.5);
        if (edge > cover[i]) cover[i] = edge;
        if (far >= 1) continue;
        const up = Math.sqrt(1 - far), z = cz + up * r;
        if (z > deep[i]) { deep[i] = z; shade[i] = dx * LIGHT[0] + dy * LIGHT[1] + up * LIGHT[2]; }
      }
    }
    return { shade, cover, deep };
  }

  function blur(from, w, h, r) {
    let a = from, b = new Float32Array(w * h);
    for (let pass = 0; pass < 2; pass++) for (const [count, length, along, across] of [[h, w, 1, w], [w, h, w, 1]]) {
      for (let line = 0; line < count; line++) {
        const at = (i) => line * across + clamp(i, 0, length - 1) * along;
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += a[at(i)];
        for (let i = 0; i < length; i++) { b[at(i)] = sum / (2 * r + 1); sum += a[at(i + r + 1)] - a[at(i - r)]; }
      }
      [a, b] = [b, a === from ? new Float32Array(w * h) : a];
    }
    return a;
  }

  /** Light on a surface after smoothing it, so lumps melt together the way painted clouds do. */
  function smoothLight(deep, w, h, r, steep) {
    const soft = blur(deep, w, h, r), out = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, dx = (soft[i - 1] - soft[i + 1]) * steep, dy = (soft[i - w] - soft[i + w]) * steep, n = Math.hypot(dx, dy, 1);
      out[i] = (dx * LIGHT[0] + dy * LIGHT[1] + LIGHT[2]) / n;
    }
    return out;
  }

  // Clouds and trees come back in several scenes, so each is painted once.
  const kept = new Map(), once = (name, make) => kept.get(name) ?? kept.set(name, make()).get(name);

  const letter = (char) => window.GLYPHS[char] ?? window.GLYPHS["?"], outlines = new Map();
  const textWidth = (text, size) => [...text].reduce((sum, char) => sum + letter(char).width * size, 0);
  const COMMANDS = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" };
  const outline = (char) => outlines.get(char) ?? outlines.set(char, new Path2D(letter(char).path.map(([name, ...at]) => COMMANDS[name] + at.join(" ")).join(""))).get(char);

  /** Writes with the font's own outlines, so nothing waits for a font to load. x, y is the start of the baseline. */
  function write(pen, text, { x, y, size, width = Infinity, align = "left", fill = "#3d2b3f", edge, thick = 0.16 }) {
    const fitted = Math.min(size, width / textWidth(text, 1)), long = textWidth(text, fitted);
    let left = align === "right" ? x - long : align === "middle" ? x - long / 2 : x;
    // A smaller word keeps the same middle line.
    const base = y - (size - fitted) * 0.36, spots = [...text].map((char) => { const at = left; left += letter(char).width * fitted; return [char, at]; });
    pen.save(); pen.lineJoin = "round";
    for (const pass of edge ? ["stroke", "fill"] : ["fill"]) for (const [char, at] of spots) {
      pen.save(); pen.translate(at, base); pen.scale(fitted, -fitted);
      if (pass === "stroke") { pen.strokeStyle = edge; pen.lineWidth = thick; pen.stroke(outline(char)); } else { pen.fillStyle = fill; pen.fill(outline(char)); }
      pen.restore();
    }
    pen.restore();
    return long;
  }

  function texture(canvas, ready = false) {
    const map = new T.CanvasTexture(canvas);
    map.premultiplyAlpha = ready;
    map.flipY = false; map.generateMipmaps = false; map.minFilter = map.magFilter = T.LinearFilter; map.colorSpace = T.NoColorSpace;
    return map;
  }
  const board = (w, h) => { const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; return [canvas, canvas.getContext("2d")]; };

  function cloud(w, h, balls, { base, soft = 160, seed = 0 }) {
    const { cover, deep } = surface(w, h, balls), [canvas, pen] = board(w, h), image = pen.createImageData(w, h);
    for (let i = 0; i < deep.length; i++) deep[i] = Math.max(deep[i], -40);
    const broad = smoothLight(deep, w, h, 26, 1.5), puffs = smoothLight(deep, w, h, 9, 0.9), fine = smoothLight(deep, w, h, 3, 0.6), edge = blur(cover, w, h, 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // Reading a little to the side of each point makes the edges of the tones wander like a brush.
      const sway = (rough(x / 22 + seed, y / 22) - 0.5) * 22, tilt = (rough(x / 22, y / 22 + seed + 40) - 0.5) * 22;
      const i = clamp(Math.round(y + tilt), 0, h - 1) * w + clamp(Math.round(x + sway), 0, w - 1), here = y * w + x;
      if (edge[here] < 0.02) continue;
      const wisp = rough(x / 46 + seed, y / 30), low = clamp((base - y) / soft + (wisp - 0.5) * 1.5), height = clamp((base - y) / (base * 0.9));
      const light = 0.2 + broad[i] * 0.3 + puffs[i] * 0.23 + fine[i] * 0.09 + height * 0.2 + (rough(x / 90, y / 60 + seed) - 0.5) * 0.22;
      image.data.set([clamp(light) * 255, 0, 0, ease(edge[here] * 1.5 - 0.25) * ease(low) * 255], here * 4);
    }
    pen.putImageData(image, 0, 0);
    return canvas;
  }

  /** Leaves: short strokes laid over the lit surface, dark ones first. */
  function leaves(w, h, balls, { strokes, size, seed }) {
    const next = random(seed), { shade, cover } = surface(w, h, balls), [canvas, pen] = board(w, h), spots = [];
    while (spots.length < strokes) {
      const x = Math.floor(next() * w), y = Math.floor(next() * h), i = y * w + x;
      if (cover[i] > 0.9) spots.push([x, y, clamp(0.36 + shade[i] * 0.55 + (next() - 0.5) * 0.3 + (rough(x / 40, y / 40) - 0.5) * 0.4)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    for (const [x, y, light] of spots) {
      pen.fillStyle = `rgb(${Math.round(light * 255)} 0 0)`;
      pen.beginPath(); pen.ellipse(x, y, size * (0.6 + next() * 0.8), size * (0.3 + next() * 0.35), next() * 3.14, 0, 6.3); pen.fill();
    }
    return canvas;
  }

  /** A hillside of flat strokes that follow the slope. */
  function hill(w, h, crest, { seed, strokes, size, from = 0.75, to = 0.25 }) {
    const next = random(seed), [canvas, pen] = board(w, h);
    pen.beginPath(); pen.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) pen.lineTo(x, crest(x));
    pen.lineTo(w, h); pen.closePath(); pen.save(); pen.clip();
    const down = pen.createLinearGradient(0, 0, 0, h);
    down.addColorStop(0, `rgb(${from * 255} 0 0)`); down.addColorStop(1, `rgb(${to * 255} 0 0)`);
    pen.fillStyle = down; pen.fillRect(0, 0, w, h);
    for (let i = 0; i < strokes; i++) {
      const x = next() * w, y = crest(x) + next() ** 1.4 * (h - crest(x)), light = clamp(mix(from, to, y / h) + (rough(x / 130, y / 45) - 0.5) * 0.9 + (next() - 0.5) * 0.12);
      pen.globalAlpha = 0.5; pen.fillStyle = `rgb(${Math.round(light * 255)} 0 0)`;
      pen.beginPath(); pen.ellipse(x, y, size * (1 + next() * 2.5), size * (0.25 + next() * 0.3), Math.atan2(crest(x + 8) - crest(x - 8), 16), 0, 6.3); pen.fill();
    }
    pen.restore(); pen.globalAlpha = 1;
    return canvas;
  }

  window.Paint = { T, clamp, mix, ease, random, noise, rough, lumps, cloud, leaves, hill, texture, board, once, write, textWidth };
})();
