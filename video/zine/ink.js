// Frames are drawn in any order, so nothing may depend on the previous one.
(() => {
  const { dark: BLUE, bright: RED, dots } = window.DESIGN;
  const W = 1080, H = 1920;
  const font = window.HEADING_FONT;

  const clamp = (t) => Math.max(0, Math.min(1, t));
  const during = (t, from, seconds) => clamp((t - from) / seconds);
  const easeOut = (p) => 1 - (1 - p) ** 3;
  const easeInOut = (p) => p * p * p * (p * (p * 6 - 15) + 10);
  const pop = (p) => (p <= 0 ? 0 : 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2);

  const mix = (a, b, p) => a + (b - a) * p;
  function fall(t, lands, from, to, seconds = 0.3) {
    if (t < lands) return mix(from, to, during(t, lands - seconds, seconds) ** 2);
    return to - 16 * Math.sin(Math.PI * during(t, lands, 0.16));
  }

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

  function halftone(color, pitch, angle) {
    if (dots === "square") angle = 0;
    const sin = Math.sin(angle), cos = Math.cos(angle), grid = [];
    for (let u = -2200; u < 2200; u += pitch) {
      for (let v = -2200; v < 2200; v += pitch) {
        const x = W / 2 + u * cos - v * sin, y = H / 2 + u * sin + v * cos;
        if (x > -30 && x < W + 30 && y > -30 && y < H + 30) grid.push([x, y, u, v]);
      }
    }
    return (ctx, tone) => {
      ctx.save();
      ctx.fillStyle = color;
      if (dots !== "round") {
        ctx.translate(W / 2, H / 2);
        ctx.rotate(angle);
      }
      for (const [x, y, u, v] of grid) {
        const t = clamp(tone(x, y)), side = pitch * Math.sqrt(t);
        if (t <= 0.02) continue;
        if (dots === "round") dot(ctx, x, y, pitch * 0.72 * Math.sqrt(t), color);
        else if (dots === "square") ctx.fillRect(u - side / 2, v - side / 2, side, side);
        else ctx.fillRect(u - pitch / 2, v - (pitch * t) / 2, pitch + 1, pitch * t);
      }
      ctx.restore();
    };
  }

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

  const tide = (top, rise, strength, t) => (x, y) =>
    ((y - (H - (H - top) * rise) + 14 * Math.sin(x / 170 + t * 1.6)) / (H - top)) * strength;

  function headingWidth(text, size, spacing = -0.02) {
    return [...text].reduce((sum, char) => sum + (font.widths[char] ?? 0.75) + spacing, 0) * size;
  }
  function fitWords(text, max, width) {
    const widest = Math.max(...text.split(" ").map((word) => headingWidth(word, 1)));
    return Math.min(max, Math.floor(width / widest));
  }

  const fitLine = (text, max, width) => Math.min(max, Math.floor(width / headingWidth(text, 1)));
  // Courier Prime letters are 0.6 em wide.
  const fitMono = (text, max, width) => Math.min(max, Math.floor(width / (text.length * 0.6)));

  function scene(id) {
    const { schedule } = window.CONTENT, i = schedule.findIndex((s) => s.id === id);
    if (i < 0) return null;
    const { start, seconds } = schedule[i], waveStart = schedule.find((s) => s.id === "tokens").start;
    return { ...window.CONTENT[id], seconds, prev: schedule[i - 1]?.id, next: schedule[i + 1]?.id, sway: (t) => t + start - waveStart };
  }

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

  // Seeking can skip onUpdate callbacks, so GSAP writes to `seconds` instead.
  function onEachFrame(timeline, duration, draw) {
    let now = 0;
    const clock = { get seconds() { return now; }, set seconds(t) { now = t; draw(t); } };
    draw(0);
    timeline.fromTo(clock, { seconds: 0 }, { seconds: duration, duration, ease: "none" }, 0);
  }

  function paint(timeline, duration, canvas, draw) {
    const ctx = canvas.getContext("2d");
    onEachFrame(timeline, duration, (t) => {
      ctx.clearRect(0, 0, W, H);
      draw(ctx, t);
    });
  }

  function stamp(timeline, target, at) {
    timeline.fromTo(target, { opacity: 0, scale: 1.2, rotation: -1 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.17, ease: "power3.in" }, at);
  }

  const wipe = (timeline, targets, at) => timeline.to(targets, { opacity: 0, duration: 0.1, ease: "none" }, at);

  window.Ink = {
    mix, fall, splatter, fitLine, fitMono, scene, add, setText, wipe,
    BLUE, RED, W, H, clamp, during, easeOut, easeInOut, pop, random, dot, halftone, tide, headingWidth, fitWords, onEachFrame, paint, stamp };
})();
