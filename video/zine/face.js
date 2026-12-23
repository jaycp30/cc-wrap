// The winking face: the prompt from scene 1 with a red dot behind it and a smile under it.
// The personality scene reveals it at full size, and the share card shrinks it into the corner.
(() => {
  const HOME = { x: 600, y: 1440, r: 500 };   // full size, with the prompt exactly where scene 1 puts it
  const CORNER = { x: 768, y: 420, r: 116 };  // on the share card

  /**
   * `at` is where the dot is. `marks` says where the prompt is, if it is not on the dot.
   * `eye` shows or hides the underscore, and `smile` draws the mouth from left to right.
   */
  function draw(ctx, at, { marks = at, eye = true, smile = 1 } = {}) {
    Ink.dot(ctx, at.x, at.y, at.r, Ink.RED);
    const s = marks.r / HOME.r, x = (v) => marks.x + (v - HOME.x) * s, y = (v) => marks.y + (v - HOME.y) * s;
    ctx.strokeStyle = ctx.fillStyle = Ink.BLUE;
    ctx.lineWidth = 54 * s;
    ctx.beginPath();
    ctx.moveTo(x(350), y(1270));
    ctx.lineTo(x(480), y(1360));
    ctx.lineTo(x(350), y(1450));
    ctx.stroke();
    if (eye) ctx.fillRect(x(640), y(1397), 200 * s, 54 * s);
    if (smile > 0) {
      const from = Math.PI - 0.35, to = 0.35;
      ctx.lineWidth = 40 * s;
      ctx.beginPath();
      ctx.arc(x(590), y(1530), 150 * s, from, from + (to - from) * smile, true);
      ctx.stroke();
    }
  }

  const halftone = Ink.halftone(Ink.BLUE, 28, 0.4);
  /** Shadow on the lower right of the dot. */
  function shade(ctx, at, strength) {
    if (strength <= 0) return;
    halftone(ctx, (x, y) => {
      const dx = x - at.x, dy = y - at.y;
      if (Math.hypot(dx - 14, dy - 10) >= at.r) return 0;
      return Ink.clamp((dx + dy * 1.1 - 0.28 * at.r) / (1.8 * at.r)) * 0.9 * strength;
    });
  }

  window.face = { HOME, CORNER, draw, shade };
})();
