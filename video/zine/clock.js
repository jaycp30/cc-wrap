// The clock of the rhythm scene. The biggest-day scene hands over its red dot, and the tools scene
// takes the bars and lays them flat, so all three must use the same places.
(() => {
  const DOT = { x: 450, y: 710, r: 235 };     // the red dot as the biggest-day scene leaves it
  const FACE = { x: 450, y: 870, r: 176 };    // the same dot as a clock face
  const INNER = 186, LONGEST = 144, SHORTEST = 8; // quiet hours keep a stub, so the ring stays whole

  /** One bar per hour (or month), starting at the top and going clockwise. */
  function bars({ bars: values, marked }) {
    const most = Math.max(...values);
    return values.map((value, i) => ({
      angle: (i / values.length) * Math.PI * 2 - Math.PI / 2,
      length: Math.max(SHORTEST, (LONGEST * value) / most),
      width: values.length > 12 ? 30 : 58,
      isMarked: marked.includes(i),
    }));
  }

  /** The two ends of a bar, with `grow` from 0 (nothing) to 1 (full length). */
  function ends({ angle, length }, grow) {
    const cos = Math.cos(angle), sin = Math.sin(angle), outer = INNER + length * grow;
    return { x1: FACE.x + cos * INNER, y1: FACE.y + sin * INNER, x2: FACE.x + cos * outer, y2: FACE.y + sin * outer };
  }

  function line(ctx, { x1, y1, x2, y2 }, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  window.clock = { DOT, FACE, bars, ends, line };
})();
