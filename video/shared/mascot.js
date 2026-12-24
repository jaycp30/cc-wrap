// A small boxy terracotta creature with a sprout and a scarf.
// look: 0 is its back, 1 its face. left and right: how far each arm is up. hop: how high it is off the ground.
(() => {
  const { mix } = window.Paint;
  const INK = "#3d2b3f", W = 520;
  window.drawMascot = (pen, t, { dusk = 0, look = 1, left = 0, right = 0, hop = 0, squash = Math.sin(t * 2.6) * 2, happy = false, wink = false, wind = 1, hat = false } = {}) => {
    const day = (a, b) => { const x = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))); return `rgb(${x[0].map((v, i) => Math.round(mix(v, x[1][i], dusk))).join(" ")})`; };
    const skin = day("#e08562", "#d9704f"), shade = day("#b95f48", "#8a4257"), rim = day("#ffbf98", "#ffc48a"), cream = day("#fff3dc", "#ffe3c0"), creamDark = day("#dcc7b4", "#a98299"), green = day("#7cc458", "#6a9c6a");
    pen.save(); pen.clearRect(0, 0, W, W); pen.translate(200, 330 - hop);
    pen.lineJoin = pen.lineCap = "round"; pen.lineWidth = 6; pen.strokeStyle = INK;
    const shape = (fill, draw) => { pen.beginPath(); draw(); pen.fillStyle = fill; pen.fill(); pen.stroke(); };
    const wide = 122 + squash, top = -92 + squash, foot = 74;

    for (const [drop, long, tone] of [[14, 172, creamDark], [0, 196, cream]]) shape(tone, () => {
      const wave = (x) => Math.sin(x * 0.024 - t * 9 * wind + drop) * x * 0.1 * wind - x * (0.24 * wind - 0.12);
      pen.moveTo(84, 14 + drop);
      for (let x = 0; x <= long; x += 14) pen.lineTo(90 + x, 8 + drop + wave(x));
      for (let x = long; x >= 0; x -= 14) pen.lineTo(90 + x - (x > long - 14 ? 16 : 0), 40 + drop + wave(x) + x * 0.03);
      pen.closePath();
    });
    for (const [i, x] of [-84, -34, 34, 84].entries()) { const kick = hop ? Math.sin(t * 20 + i * 1.6) * 7 : 0; shape(i % 3 ? shade : skin, () => pen.roundRect(x - 17 + kick, foot - 16, 34, 48 + hop * 0.15, 9)); }
    // A raised arm is drawn behind the body, so it seems to come from the side.
    for (const side of [-1, 1]) {
      const up = side < 0 ? left : right;
      pen.save(); pen.translate(side * (wide - 14 + up * 8), 4 - up * 30); pen.rotate(-side * up * 0.95); shape(side < 0 ? shade : skin, () => pen.roundRect(side < 0 ? -58 - up * 14 : 0, -21, 58 + up * 14, 42, 12)); pen.restore();
    }
    const body = () => pen.roundRect(-wide, top, wide * 2, foot - top, 26);
    shape(skin, body);
    pen.save(); pen.beginPath(); body(); pen.clip();
    const lit = mix(-1, 1, dusk);
    pen.fillStyle = shade; pen.beginPath(); pen.rect(-200, -200, 400, 400); pen.roundRect(-wide + (lit > 0 ? 20 * lit : -20), top - 20, wide * 2, foot - top + 4, 30); pen.fill("evenodd");
    pen.strokeStyle = rim; pen.lineWidth = 8; pen.beginPath(); pen.moveTo(mix(-60, 60, dusk), top + 9); pen.lineTo(lit * (wide - 28), top + 9); pen.quadraticCurveTo(lit * (wide - 9), top + 9, lit * (wide - 9), top + 30); pen.lineTo(lit * (wide - 9), top + 62); pen.stroke();
    if (look > 0.02) {
      const x = mix(-128, 4, look), squeeze = mix(0.35, 1, look), shut = t % 2.9 > 2.78;
      for (const side of [-1, 1]) {
        const at = x + side * 52 * squeeze;
        if (happy || (wink && side > 0)) { pen.strokeStyle = INK; pen.lineWidth = 9; pen.beginPath(); pen.moveTo(at - 15, -26); pen.lineTo(at, -43); pen.lineTo(at + 15, -26); pen.stroke(); }
        else {
          pen.fillStyle = INK; pen.beginPath(); pen.roundRect(at - 11 * squeeze, shut ? -40 : -58, 22 * squeeze, shut ? 7 : 42, 5); pen.fill();
          if (!shut) { pen.fillStyle = "#fff"; pen.beginPath(); pen.roundRect(at - 7 * squeeze, -53, 8 * squeeze, 11, 2); pen.fill(); }
        }
        pen.fillStyle = "rgb(255 150 120 / 0.55)"; pen.beginPath(); pen.ellipse(x + side * 88 * squeeze, -12, 17 * squeeze, 9, 0, 0, 7); pen.fill();
      }
    }
    pen.restore();
    pen.strokeStyle = INK; pen.lineWidth = 6;
    shape(cream, () => { pen.moveTo(-wide - 5, 10); pen.quadraticCurveTo(0, 36, wide + 5, 6); pen.quadraticCurveTo(wide + 13, 22, wide + 4, 38); pen.quadraticCurveTo(0, 70, -wide - 2, 42); pen.quadraticCurveTo(-wide - 13, 26, -wide - 5, 10); });
    if (hat) {
      shape(day("#f6dc93", "#e0ae74"), () => pen.ellipse(0, top + 4, wide + 48, 25, 0, 0, 7));
      shape(day("#fbe7ad", "#eec184"), () => { pen.moveTo(-84, top); pen.quadraticCurveTo(-78, top - 76, 0, top - 78); pen.quadraticCurveTo(78, top - 76, 84, top); pen.quadraticCurveTo(0, top + 22, -84, top); });
      shape(day("#e8604c", "#b8434f"), () => { pen.moveTo(-85, top - 4); pen.quadraticCurveTo(0, top + 18, 85, top - 4); pen.lineTo(83, top - 24); pen.quadraticCurveTo(0, top - 2, -83, top - 24); pen.closePath(); });
      pen.restore();
      return;
    }
    pen.save(); pen.translate(0, top + 2); pen.rotate(Math.sin(t * 3.1) * 0.16 + 0.2); pen.beginPath(); pen.moveTo(0, 0); pen.quadraticCurveTo(-3, -20, 2, -36); pen.stroke(); pen.translate(2, -36);
    for (const side of [-1, 1]) { pen.save(); pen.rotate(side * 0.95 + Math.sin(t * 5 + side) * 0.08); shape(green, () => { pen.moveTo(0, 0); pen.quadraticCurveTo(-24, -24, 0, -56); pen.quadraticCurveTo(24, -24, 0, 0); }); pen.restore(); }
    pen.restore(); pen.restore();
  };
})();
