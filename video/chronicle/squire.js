// Dresses the mascot for a scene, and paints the visitors it meets.
(() => {
  const { mix, board } = window.Paint;
  const INK = "#3a2a1a";

  const PROPS = {
    sword: [["#c8a35c", (p) => p.roundRect(-34, -32, 68, 15, 6)], ["#b9c2c4", (p) => { p.moveTo(-14, -30); p.lineTo(-14, -152); p.lineTo(0, -178); p.lineTo(14, -152); p.lineTo(14, -30); p.closePath(); }], ["#8a4a2e", (p) => p.roundRect(-8, -20, 16, 46, 6)]],
    hammer: [["#a4754b", (p) => p.roundRect(-9, -128, 18, 156, 7)], ["#8f9aa0", (p) => p.roundRect(-56, -168, 112, 54, 9)], ["#c8a35c", (p) => p.rect(-14, -168, 28, 54)]],
    staff: [["#a4754b", (p) => p.roundRect(-8, -150, 16, 184, 7)], ["#c8a35c", (p) => { p.arc(0, -170, 34, 2.2, 7.2); p.arc(0, -170, 20, 7.2, 2.2, true); p.closePath(); }], ["#a9cbd2", (p) => p.arc(0, -170, 15, 0, 7)]],
    flag: [["#b5583a", (p) => { p.moveTo(4, -184); p.quadraticCurveTo(50, -204, 86, -180); p.quadraticCurveTo(110, -164, 134, -176); p.lineTo(130, -104); p.quadraticCurveTo(104, -92, 80, -108); p.quadraticCurveTo(46, -130, 4, -110); p.closePath(); }], ["#a4754b", (p) => p.roundRect(-7, -192, 14, 226, 6)]],
    glass: [["#c8a35c", (p) => p.roundRect(-15, -76, 30, 92, 6)], ["#8a4a2e", (p) => p.roundRect(-20, -132, 40, 62, 6)], ["#e2c070", (p) => p.roundRect(-25, -146, 50, 18, 6)]],
  };

  window.drawSquire = (pen, t, pose) => {
    const { right = 0, hop = 0, prop = "sword", hat = "cap" } = pose;
    window.drawMascot(pen, t, { ...pose, hat: false });
    pen.save(); pen.translate(200, 330 - hop); pen.lineJoin = pen.lineCap = "round"; pen.strokeStyle = INK; pen.lineWidth = 6;
    const shape = (fill, path) => { pen.beginPath(); path(pen); pen.fillStyle = fill; pen.fill(); pen.stroke(); };
    if (prop) {
      pen.save(); pen.globalCompositeOperation = "destination-over"; pen.translate(150 + right * 18, 8 - right * 62); pen.rotate(mix(1.25, 0.32, right) + Math.sin(t * 5) * 0.03);
      // This goes behind everything already drawn, so the front piece comes first and fills come before outlines.
      for (const [fill, path] of [...PROPS[prop]].reverse()) { pen.beginPath(); path(pen); pen.fillStyle = fill; pen.lineWidth = 6; pen.stroke(); pen.fill(); }
      pen.restore();
    }
    if (hat === "cap") {
      shape("#aab4b4", (p) => { p.moveTo(-128, -62); p.quadraticCurveTo(-130, -106, -92, -108); p.lineTo(92, -108); p.quadraticCurveTo(130, -106, 128, -62); p.quadraticCurveTo(0, -74, -128, -62); });
      pen.save(); pen.globalAlpha = 0.6; pen.strokeStyle = "#eef0e6"; pen.lineWidth = 7; pen.beginPath(); pen.moveTo(-96, -98); pen.lineTo(-20, -98); pen.stroke(); pen.restore();
      shape("#c8a35c", (p) => { p.moveTo(-131, -70); p.quadraticCurveTo(0, -83, 131, -70); p.lineTo(130, -54); p.quadraticCurveTo(0, -67, -130, -54); p.closePath(); });
    }
    if (hat === "scholar") {
      shape("#4e6a80", (p) => { p.moveTo(-104, -84); p.quadraticCurveTo(-96, -142, 0, -146); p.quadraticCurveTo(96, -142, 104, -84); p.closePath(); });
      shape("#5f7f97", (p) => { p.moveTo(-150, -88); p.quadraticCurveTo(0, -112, 150, -88); p.quadraticCurveTo(0, -56, -150, -88); });
      shape("#c8a35c", (p) => { p.moveTo(98, -84); p.lineTo(126, -40); p.lineTo(108, -34); p.lineTo(90, -80); p.closePath(); });
    }
    pen.restore();
  };

  const CLOAKS = [["#7e96a8", "#4e6a80"], ["#c8a35c", "#9a7430"], ["#8fa882", "#5f7a54"], ["#b07050", "#8a4a2e"], ["#9a7e96", "#6d5470"], ["#a8a294", "#746d5f"]];
  /** Someone who came to visit: a round face in a travelling cloak. Each has its own hat. */
  window.drawVisitor = (i) => {
    const [canvas, pen] = board(260, 300), [cloak, deep] = CLOAKS[i % 6];
    pen.lineJoin = pen.lineCap = "round"; pen.strokeStyle = INK; pen.lineWidth = 6; pen.translate(130, 0);
    const shape = (fill, path) => { pen.beginPath(); path(pen); pen.fillStyle = fill; pen.fill(); pen.stroke(); };
    shape("#5c4630", (p) => p.roundRect(-46, 262, 34, 30, 9)); shape("#5c4630", (p) => p.roundRect(12, 262, 34, 30, 9));
    shape(cloak, (p) => { p.moveTo(-44, 142); p.quadraticCurveTo(-88, 200, -92, 272); p.quadraticCurveTo(0, 292, 92, 272); p.quadraticCurveTo(88, 200, 44, 142); p.closePath(); });
    pen.save(); pen.globalAlpha = 0.5; pen.fillStyle = deep; pen.beginPath(); pen.moveTo(10, 146); pen.quadraticCurveTo(40, 210, 30, 281); pen.quadraticCurveTo(66, 280, 89, 270); pen.quadraticCurveTo(84, 200, 44, 146); pen.fill(); pen.restore();
    shape("#f0d9b4", (p) => p.ellipse(0, 108, 66, 58, 0, 0, 7));
    pen.fillStyle = INK; for (const side of [-1, 1]) { pen.beginPath(); pen.roundRect(side * 25 - 6, 94, 12, 27, 6); pen.fill(); }
    pen.fillStyle = "rgb(190 90 60 / 0.35)"; for (const side of [-1, 1]) { pen.beginPath(); pen.ellipse(side * 42, 128, 11, 6, 0, 0, 7); pen.fill(); }
    shape(deep, (p) => { p.moveTo(-58, 148); p.quadraticCurveTo(0, 176, 58, 148); p.quadraticCurveTo(66, 164, 54, 176); p.quadraticCurveTo(0, 200, -54, 176); p.quadraticCurveTo(-66, 164, -58, 148); });
    [
      () => { shape(cloak, (p) => { p.moveTo(-70, 84); p.quadraticCurveTo(-60, 26, 0, 28); p.quadraticCurveTo(60, 26, 70, 84); p.quadraticCurveTo(0, 58, -70, 84); }); shape("#d99a78", (p) => { p.moveTo(40, 62); p.quadraticCurveTo(66, 10, 108, 8); p.quadraticCurveTo(98, 48, 48, 74); p.closePath(); }); },
      () => { shape("#e6cd8c", (p) => p.ellipse(0, 70, 104, 20, 0, 0, 7)); shape("#f0dda0", (p) => { p.moveTo(-50, 66); p.quadraticCurveTo(-40, 18, 0, 16); p.quadraticCurveTo(40, 18, 50, 66); p.quadraticCurveTo(0, 80, -50, 66); }); },
      () => shape(cloak, (p) => { p.moveTo(-76, 128); p.quadraticCurveTo(-92, 40, 0, 26); p.quadraticCurveTo(92, 40, 76, 128); p.quadraticCurveTo(66, 66, 0, 62); p.quadraticCurveTo(-66, 66, -76, 128); }),
      () => shape("#d9ac4c", (p) => { p.moveTo(-54, 74); p.lineTo(-60, 26); p.lineTo(-28, 48); p.lineTo(0, 16); p.lineTo(28, 48); p.lineTo(60, 26); p.lineTo(54, 74); p.quadraticCurveTo(0, 60, -54, 74); }),
      () => { shape(cloak, (p) => { p.moveTo(-58, 76); p.quadraticCurveTo(-52, 30, 6, 26); p.quadraticCurveTo(58, 22, 62, 78); p.quadraticCurveTo(0, 56, -58, 76); }); shape("#f0e4c0", (p) => p.arc(6, 24, 14, 0, 7)); },
      () => { shape("#aab4b4", (p) => { p.moveTo(-70, 92); p.quadraticCurveTo(-66, 28, 0, 26); p.quadraticCurveTo(66, 28, 70, 92); p.quadraticCurveTo(0, 66, -70, 92); }); shape("#b56a4c", (p) => { p.moveTo(-8, 28); p.quadraticCurveTo(0, -4, 52, 6); p.quadraticCurveTo(30, 20, 10, 28); p.closePath(); }); },
    ][i % 6]();
    return canvas;
  };
})();
