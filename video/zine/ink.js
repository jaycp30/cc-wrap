// Drawing tools shared by the zine scenes.
// Rule: a frame is a pure function of time. Nothing here may remember the previous frame,
// because the renderer asks for frames in any order.
(() => {
  const BLUE = "#1F35B8", RED = "#FF5A3C";
  const W = 1080, H = 1920;
  const font = window.HEADING_FONT;

  const clamp = (t) => Math.max(0, Math.min(1, t));
  /** How far t is through a window, from 0 to 1. */
  const during = (t, from, seconds) => clamp((t - from) / seconds);
  const easeOut = (p) => 1 - (1 - p) ** 3;
  const easeInOut = (p) => p * p * p * (p * (p * 6 - 15) + 10);
  /** Overshoots, then settles. */
  const pop = (p) => (p <= 0 ? 0 : 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2);

  const mix = (a, b, p) => a + (b - a) * p;
  /** Position of something that falls, lands at `lands` seconds and gives one small bounce. */
  function fall(t, lands, from, to, seconds = 0.3) {
    if (t < lands) return mix(from, to, during(t, lands - seconds, seconds) ** 2);
    return to - 16 * Math.sin(Math.PI * during(t, lands, 0.16));
  }

  /** Seeded random numbers, so every render is identical. */
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dot(ctx, x, y, radius, color) {
    if (radius <= 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A rotated grid of dots. Returns a function that prints it with a tone from 0 to 1 per point. */
  function halftone(color, pitch, angle) {
    const sin = Math.sin(angle), cos = Math.cos(angle), grid = [];
    for (let u = -2200; u < 2200; u += pitch) {
      for (let v = -2200; v < 2200; v += pitch) {
        const x = W / 2 + u * cos - v * sin, y = H / 2 + u * sin + v * cos;
        if (x > -30 && x < W + 30 && y > -30 && y < H + 30) grid.push([x, y]);
      }
    }
    return (ctx, tone) => {
      for (const [x, y] of grid) {
        const t = clamp(tone(x, y));
        if (t > 0.02) dot(ctx, x, y, pitch * 0.72 * Math.sqrt(t), color);
      }
    };
  }

  /** Drops of ink thrown out from a circle. p goes from 0 to 1. */
  function splatter(seed, count, reach) {
    const next = random(seed);
    const drops = Array.from({ length: count }, () => ({ angle: next() * Math.PI * 2, reach: reach * (0.25 + next() * 0.75), size: 5 + next() * 11 }));
    return (ctx, x, y, radius, p, color) => {
      if (p <= 0 || p >= 1) return;
      for (const d of drops) {
        const r = radius + d.reach * easeOut(p);
        dot(ctx, x + Math.cos(d.angle) * r, y + Math.sin(d.angle) * r, d.size * (1 - p), color);
      }
    };
  }

  /** Tone for ink that rises from the bottom edge. `rise` goes from 0 (none) to 1 (up to `top`). */
  const tide = (top, rise, strength, t) => (x, y) =>
    ((y - (H - (H - top) * rise) + 14 * Math.sin(x / 170 + t * 1.6)) / (H - top)) * strength;

  /** Width of heading text in px, known before the font has loaded. */
  function headingWidth(text, size, spacing = -0.02) {
    return [...text].reduce((sum, char) => sum + (font.widths[char] ?? 0.75) + spacing, 0) * size;
  }
  /** Largest size, up to `max`, at which the longest word still fits. */
  function fitWords(text, max, width) {
    const widest = Math.max(...text.split(" ").map((word) => headingWidth(word, 1)));
    return Math.min(max, Math.floor(width / widest));
  }

  /** Largest size, up to `max`, at which one line of heading text fits. */
  const fitLine = (text, max, width) => Math.min(max, Math.floor(width / headingWidth(text, 1)));
  /** The same for Courier Prime, where every letter is 0.6 em wide. */
  const fitMono = (text, max, width) => Math.min(max, Math.floor(width / (text.length * 0.6)));

  /**
   * What a scene needs to know: its text, how long it lasts, and its neighbours. Null when it is skipped.
   * `sway` keeps the ink at the bottom moving in one unbroken wave from the tokens scene to the end.
   */
  function scene(id) {
    const { schedule } = window.CONTENT, i = schedule.findIndex((s) => s.id === id);
    if (i < 0) return null;
    const { start, seconds } = schedule[i], waveStart = schedule.find((s) => s.id === "tokens").start;
    return { ...window.CONTENT[id], seconds, prev: schedule[i - 1]?.id, next: schedule[i + 1]?.id, sway: (t) => t + start - waveStart };
  }

  /** Adds an element with text, for lists whose length depends on the stats. */
  function add(parent, tag, className, text, style = {}) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    Object.assign(element.style, style);
    document.getElementById(parent).append(element);
    return element;
  }
  function setText(id, text) {
    const element = document.getElementById(id);
    element.textContent = text;
    return element;
  }

  /**
   * Calls draw(seconds) for every frame the timeline is moved to. GSAP writes to `seconds` on each
   * seek, forwards or backwards. An onUpdate callback would not do: seeking can skip callbacks.
   */
  function onEachFrame(timeline, duration, draw) {
    let now = 0;
    const clock = { get seconds() { return now; }, set seconds(t) { now = t; draw(t); } };
    draw(0);
    timeline.fromTo(clock, { seconds: 0 }, { seconds: duration, duration, ease: "none" }, 0);
  }

  /** The same for a 2D canvas, wiped before each frame. */
  function paint(timeline, duration, canvas, draw) {
    const ctx = canvas.getContext("2d");
    onEachFrame(timeline, duration, (t) => {
      ctx.clearRect(0, 0, W, H);
      draw(ctx, t);
    });
  }

  /** Text lands like a rubber stamp. */
  function stamp(timeline, target, at) {
    timeline.fromTo(target, { opacity: 0, scale: 1.2, rotation: -1 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.17, ease: "power3.in" }, at);
  }

  /** Text is gone within a tenth of a second, just before a scene hands over. */
  const wipe = (timeline, targets, at) => timeline.to(targets, { opacity: 0, duration: 0.1, ease: "none" }, at);

  window.Ink = {
    mix, fall, splatter, fitLine, fitMono, scene, add, setText, wipe,
    BLUE, RED, W, H, clamp, during, easeOut, easeInOut, pop, random, dot, halftone, tide, headingWidth, fitWords, onEachFrame, paint, stamp };
})();
