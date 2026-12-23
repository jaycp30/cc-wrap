// Three scenes share these places.
(() => {
  const DOT = { x: 450, y: 710, r: 235 };
  const FACE = { x: 450, y: 870, r: 176 };
  const INNER = 186, LONGEST = 144, SHORTEST = 8;

  function bars({ bars: values, marked }) {
    const most = Math.max(...values);
    return values.map((value, i) => ({
      angle: (i / values.length) * Math.PI * 2 - Math.PI / 2,
      length: Math.max(SHORTEST, (LONGEST * value) / most),
      width: values.length > 12 ? 30 : 58,
      isMarked: marked.includes(i),
    }));
  }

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
