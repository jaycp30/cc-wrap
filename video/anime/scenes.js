// One function per scene. Each returns its words, and build(), which paints the scene and returns a function that moves it.
// Times are in seconds from the start of the scene.
(() => {
  const { T, clamp, mix, ease, random, rough, hill, lumps, leaves, board, once, write, textWidth } = window.Paint;
  const { W, H, LANTERN, sky, clouds, birds, sea, land, grass, lanterns, air, edges, meadow, color, mapOf } = window.Stage;
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const INK = "#3d2b3f", CREAM = "#fff6e2", BEAT = 0.4;

  const out = (x) => 1 - (1 - clamp(x)) ** 3;
  const spring = (x) => { const p = clamp(x); return 1 + 2.3 * (p - 1) ** 3 + 1.3 * (p - 1) ** 2; };
  const beat = (t) => Math.abs(Math.sin((t / BEAT) * Math.PI));
  const during = (t, from, till, soft = 0.25) => ease((t - from) / soft) * (1 - ease((t - till) / soft));
  const wave = (t) => 0.72 + Math.sin(t * 14) * 0.24;

  const title = (text, more = {}) => ({ text, top: 300, size: 84, lines: 2, at: 0.35, ...more });
  const note = (text, more = {}) => ({ text, top: 1130, size: 46, width: 700, lines: 2, at: 1.2, note: true, ...more });

  // Ink outlines and a second tone give every object the same hand-drawn look.
  function draw(w, h, paint) {
    const [canvas, pen] = board(w, h);
    pen.lineJoin = pen.lineCap = "round"; pen.lineWidth = 5; pen.strokeStyle = INK;
    paint(pen, (fill, path, line = true) => { pen.beginPath(); path(pen); pen.fillStyle = fill; pen.fill(); if (line) pen.stroke(); });
    return canvas;
  }
  const poly = (points) => (pen) => { points.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](x, y)); pen.closePath(); };

  const season = (headline) => { const month = LONG.findIndex((name) => headline.includes(name)); return month < 2 || month === 11 ? "winter" : month < 5 ? "spring" : month < 8 ? "summer" : "autumn"; };

  // The camera comes down from the clouds, and the mascot turns round when it sees you.
  function start({ headline }) {
    return {
      sweep: ["#ffffff", "#ffffff"], words: [title(headline, { at: 0.5 })],
      build(stage) {
        meadow(stage, season(headline), () => stage.actor(440, (t) => ({ x: 286, y: 1390, look: ease((t - 1.75) / 0.35), right: during(t, 2.05, 9) * wave(t), hop: during(t, 1.8, 2.2, 0.1) * beat(t) * 26, happy: t > 2.45 }), 1.3));
        return (t) => stage.move(t, { y: -980 * (1 - ease((t - 0.1) / 2)), dusk: 0.3 * (1 - ease(t / 1.6)) });
      },
    };
  }

  const TRAINS = [["#e8604c", "#b9433f"], ["#3f8fa8", "#2c6780"], ["#5fa35a", "#3f7a48"]];
  function carriage({ name, days }, share, [paint, dark], best) {
    return draw(400, 236, (pen, shape) => {
      for (const x of [92, 308]) for (const dx of [-26, 26]) shape("#54475e", (p) => p.arc(x + dx, 212, 19, 0, 7));
      shape("#6b5a70", (p) => p.roundRect(40, 188, 320, 18, 6));
      shape(paint, (p) => p.roundRect(8, 16, 384, 182, 24));
      pen.save(); pen.beginPath(); pen.roundRect(10, 18, 380, 178, 22); pen.clip();
      pen.fillStyle = dark; pen.fillRect(8, 172, 384, 30); pen.fillStyle = "#fff"; pen.globalAlpha = 0.28; pen.fillRect(8, 18, 384, 10); pen.globalAlpha = 1;
      pen.fillStyle = CREAM; pen.fillRect(8, 94, 384, 78); pen.restore();
      const lit = Math.max(1, Math.round(share * 8));
      for (let i = 0; i < 8; i++) shape(i < lit ? "#ffe48a" : "#46607e", (p) => p.roundRect(26 + i * 44.5, 38, 36, 44, 7));
      write(pen, name.slice(0, 3).toUpperCase(), { x: 26, y: 158, size: 74, width: 190, fill: best ? "#d9482f" : INK });
      write(pen, String(days), { x: 376, y: 154, size: 62, width: 104, align: "right", fill: best ? "#d9482f" : INK });
    });
  }
  const engine = (left, [paint, dark]) => draw(300, 236, (pen, shape) => {
    if (left) { pen.translate(300, 0); pen.scale(-1, 1); }
    for (const x of [60, 112, 200, 246]) shape("#54475e", (p) => p.arc(x, 212, 19, 0, 7));
    shape(paint, (p) => { p.moveTo(8, 198); p.lineTo(8, 40); p.quadraticCurveTo(8, 16, 32, 16); p.lineTo(196, 16); p.quadraticCurveTo(276, 40, 290, 150); p.lineTo(290, 198); p.closePath(); });
    shape("#ffe48a", (p) => { p.moveTo(176, 40); p.quadraticCurveTo(236, 50, 256, 104); p.lineTo(176, 104); p.closePath(); });
    for (let i = 0; i < 3; i++) shape("#46607e", (p) => p.roundRect(26 + i * 46, 42, 36, 46, 7));
    pen.fillStyle = CREAM; pen.fillRect(11, 118, 268, 26); pen.fillStyle = dark; pen.fillRect(11, 172, 276, 24); shape("#fff6c8", (p) => p.arc(268, 160, 11, 0, 7));
  });
  const viaduct = () => once("viaduct", () => draw(1300, 170, (pen, shape) => {
    shape("#b99a92", (p) => p.rect(-10, 22, 1320, 160));
    for (let i = 0; i < 90; i++) { const next = (n) => rough(i * 3.1 + n * 7, n * 5); pen.globalAlpha = 0.22; pen.fillStyle = i % 2 ? "#8a6d74" : "#e2c8b6"; pen.beginPath(); pen.roundRect(((i * 137) % 1300) - 20, 48 + next(1) * 100, 26 + next(2) * 40, 9, 4); pen.fill(); }
    pen.globalAlpha = 1; shape("#d9beb0", (p) => p.rect(-10, 14, 1320, 24));
    const arch = (i) => { const x = 12 + i * 130; pen.beginPath(); pen.moveTo(x, 180); pen.lineTo(x, 108); pen.quadraticCurveTo(x, 56, x + 50, 56); pen.quadraticCurveTo(x + 100, 56, x + 100, 108); pen.lineTo(x + 100, 180); };
    pen.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 11; i++) { arch(i); pen.fill(); }
    pen.globalCompositeOperation = "source-over";
    for (let i = 0; i < 11; i++) { arch(i); pen.stroke(); }
  }));

  // Trains cross a shallow sea. Every month is a carriage, and more lit windows mean more days.
  function journey({ months, biggest, activeDays, headlineFor, caption }) {
    const across = months.length < 4 ? months.length : months.length === 4 ? 2 : months.length < 10 ? 3 : 4, rows = Math.ceil(months.length / across);
    return {
      sweep: ["#b5d8ee", "#ffffff"], words: [title(headlineFor(activeDays), { lines: 1 }), note(caption, { top: 1150, at: 1.5, lines: 1 })],
      build(stage) {
        const most = Math.max(...months.map((m) => m.days)), trains = [];
        sky(stage, { day: ["#2f7fd0", "#86cdf0", "#fff0cf"], horizon: 660, sun: [250, 560, 900] });
        clouds(stage, "tower", [330, -260, 900], 0.3, { speed: 5 }); clouds(stage, "bank", [-500, 330, 1500], 0.4, { speed: 10 });
        birds(stage, [[700, 470, 54, 0], [780, 440, 44, 1.2], [640, 430, 36, 2.4]]);
        sea(stage, 560, 1500, 0.6, { sun: 250, day: ["#c9ecec", "#3a9cc0"], glint: 0.5 });
        land(stage, "peaks", [240, 330, 760], 0.45); land(stage, "left", [-160, 430, 560], 0.5);
        let ride;
        for (let row = 0; row < rows; row++) {
          const list = months.slice(row * across, row * across + across), scale = rows === 1 ? 1 : mix(0.88, 1, row / (rows - 1)), wide = Math.min(rows === 1 ? 330 : 250, 768 / across) * scale, tall = wide * 0.59;
          const y = rows === 1 ? 860 : mix(rows === 2 ? 680 : 575, rows === 2 ? 960 : 985, row / (rows - 1)), to = row % 2 ? -1 : 1, paints = TRAINS[row % 3], at = 0.05 + row * 0.18;
          stage.quad([-100, y + tall / 2 + 40, 1280, 130], 1, "void main() { float a = 0.34 * (1.0 - v.y) * smoothstep(0.35, 0.65, soft(vec2(place.x * 0.012, place.y * 0.16 - time * 1.6)) + 0.12); gl_FragColor = vec4(vec3(0.1, 0.26, 0.4) * a, a); }");
          stage.picture(viaduct(), [-110, y + tall / 2 - 26, 1300, 122], 1);
          const cars = list.map((month, i) => ({ body: stage.sprite(carriage(month, month.days / most, paints, row * across + i === biggest), wide * 0.985, { lit: 0.4 }), x: 504 + (i - (list.length - 1) / 2) * wide }));
          const ends = [-1, 1].map((side) => ({ body: stage.sprite(engine(side < 0, paints), wide * 0.74, { lit: 0.4 }), x: 504 + side * ((list.length / 2) * wide + wide * 0.375) }));
          trains.push({ y, to, at, cars: [...ends, ...cars] });
          if (Math.floor(biggest / across) === row) ride = { x: cars[biggest % across].x, y: y - tall * 0.43, to, at, size: rows === 1 ? 1.5 : 1 };
        }
        const along = (t, { to, at }) => to * (-1500 * (1 - out((t - at) / 1.25)) + (t - 2) * 7);
        stage.actor(165 * ride.size, (t) => ({ x: ride.x + along(t, ride), y: ride.y - Math.abs(Math.sin(t * 11)) * 3, left: during(t, 1.5, 9) * wave(t), right: during(t, 1.5, 9) * wave(t + 0.2), happy: t > 1.6, wind: 1.25 }));
        clouds(stage, "puff", [-340, 1470, 760], 1.5, { speed: 60 }); clouds(stage, "puff", [560, 1610, 980], 1.7, { speed: 90 });
        air(stage, "seeds", 40); edges(stage);
        return (t) => {
          for (const train of trains) train.cars.forEach(({ body, x }, i) => body.set({ x: x + along(t, train), y: train.y + Math.sin(t * 19 + i * 1.7) * 1.3 }));
          stage.move(t, { y: 30 * (1 - ease(t / 4)) - 10 });
        };
      },
    };
  }

  // One lantern for each digit. They rise from the grass, one after another.
  function digitLanterns(stage, digits, { middle, y, size, width, at }) {
    const wide = [...digits].map((char) => (/\d/.test(char) ? 1 : 0.55)), total = wide.reduce((a, b) => a + b, 0), fitted = Math.min(size, width / total);
    let left = middle - (total * fitted) / 2;
    const list = [...digits].map((char, i) => {
      const [face, pen] = board(256, 256), small = wide[i] < 1;
      write(pen, char, { x: 128, y: small ? 146 : 194, size: 190, align: "middle", fill: "#fff" });
      const u = { ink: { value: mapOf(face, false) }, tilt: { value: 0 }, middle: { value: new T.Vector2() }, size: { value: small ? fitted * 0.64 : fitted } };
      const lamp = stage.add(stage.square, {
        uniforms: u, vertexShader: "uniform float tilt, size; uniform vec2 middle; varying vec2 p; void main() { p = (position.xy - 0.5) * 2.6; gl_Position = screen(middle + mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p * size * vec2(0.94, 1.0) - cam); }",
        fragmentShader: `uniform sampler2D ink; varying vec2 p; ${LANTERN} void main() { vec2 q = p * 0.88 + 0.5; float a = all(lessThan(abs(q - 0.5), vec2(0.5))) ? texture2D(ink, q).a : 0.0; gl_FragColor = lantern(p, 1.0, a); }`,
      });
      const item = { lamp, u, x: left + (wide[i] * fitted) / 2, y: small ? y + fitted * 0.28 : y, at: at + i * Math.min(0.28, 1 / digits.length), phase: i * 1.7 };
      left += wide[i] * fitted;
      return item;
    });
    return (t) => {
      for (const { lamp, u, x, y: high, at: from, phase } of list) {
        const p = clamp((t - from) / 1.5), up = out(p);
        lamp.visible = p > 0;
        u.middle.value.set(x + Math.sin(t * 1.1 + phase) * 7 - (1 - up) * 60, mix(1500, high, up) + Math.sin(t * 1.5 + phase) * 9);
        u.tilt.value = Math.sin(t * 1.6 + phase) * 0.05 + (1 - up) * 0.25;
      }
    };
  }

  function tokens({ headline, digits, unit, caption }, seconds) {
    return {
      sweep: ["#8fc0e4", "#fff3e0"], words: [title(headline), ...(unit ? [title(unit, { top: 795, lines: 1, at: 1.7 })] : []), note(caption, { top: unit ? 905 : 810, at: 2.1 })],
      build(stage) {
        let digitsMove;
        meadow(stage, "summer", () => stage.actor(440, (t) => ({ x: 286, y: 1390, look: ease((t - 2.2) / 0.4), left: during(t, 0.5, 1.9), right: Math.max(during(t, 0.5, 1.9), during(t, 2.8, 9) * wave(t)), hop: during(t, 2.3, 3, 0.1) * beat(t) * 26, happy: t > 3.3 && t < 4.3 }), 1.3), {
          inFront() { digitsMove = digitLanterns(stage, digits, { middle: 504, y: 625, size: 250, width: 780, at: 0.25 }); lanterns(stage, 9, 43, { size: [34, 62], y: [1500, 1900], parallax: 1.4, start: 1.2, left: 520 }); lanterns(stage, 110, 41, { size: [9, 26], y: [1080, 1190], start: 0.2 }); },
        });
        return (t) => { digitsMove(t); stage.move(t, { dusk: mix(0.35, 1, ease(t / 2.4)), y: Math.sin(t * 0.7) * 5 - 26 * ease(t / seconds) }); };
      },
    };
  }

  const PAIRS = [["#f0745a", "#ffe9c9"], ["#4f9ec4", "#fff3d6"], ["#f2b544", "#fff6dc"], ["#6fb585", "#fdf3d2"], ["#b27cc4", "#ffe8ef"], ["#e88aa5", "#fff0da"]];
  const balloon = ({ name, label }, [one, two]) => draw(500, 404, (pen, shape) => {
    const skin = (p) => { p.moveTo(200, 318); p.bezierCurveTo(60, 230, 70, 12, 250, 12); p.bezierCurveTo(430, 12, 440, 230, 300, 318); p.closePath(); };
    for (const x of [212, 288]) { pen.beginPath(); pen.moveTo(x, 316); pen.lineTo(mix(x, 250, 0.3), 348); pen.stroke(); }
    shape(one, skin); pen.save(); pen.beginPath(); skin(pen); pen.clip();
    pen.fillStyle = two; for (const [x, wide] of [[-128, 34], [-46, 40], [46, 40], [128, 34]]) { pen.beginPath(); pen.moveTo(250, 8); pen.quadraticCurveTo(250 + x * 1.35 - wide, 150, 250 + x * 0.36 - wide / 4, 322); pen.lineTo(250 + x * 0.36 + wide / 4, 322); pen.quadraticCurveTo(250 + x * 1.35 + wide, 150, 250, 8); pen.fill(); }
    pen.fillStyle = "#5a2f63"; pen.globalAlpha = 0.24; pen.beginPath(); pen.rect(0, 0, 500, 404); pen.ellipse(205, 140, 200, 215, 0, 0, 7); pen.fill("evenodd");
    pen.fillStyle = "#fff"; pen.globalAlpha = 0.5; pen.beginPath(); pen.ellipse(165, 92, 17, 44, 0.45, 0, 7); pen.fill(); pen.restore();
    pen.beginPath(); skin(pen); pen.stroke();
    shape("#a86c45", (p) => p.roundRect(210, 348, 80, 50, 10)); shape("#d39a63", (p) => p.roundRect(203, 341, 94, 16, 7));
    for (const x of [18, 482]) shape("#e5cfa8", poly([[x, 212], [x < 250 ? 62 : 438, 212], [x < 250 ? 62 : 438, 318], [x, 318], [x < 250 ? 36 : 464, 265]]));
    shape(CREAM, (p) => { p.moveTo(44, 196); p.quadraticCurveTo(250, 226, 456, 196); p.lineTo(456, 306); p.quadraticCurveTo(250, 336, 44, 306); p.closePath(); });
    write(pen, name, { x: 250, y: 258, size: 58, width: 388, align: "middle" }); write(pen, label, { x: 250, y: 303, size: 42, width: 384, align: "middle", fill: "#a34a35" });
  });

  // Balloons above a sea of clouds. More days make a larger balloon.
  function models({ headline, blocks }, seconds) {
    const columns = blocks.length > 3 ? 2 : 1, rows = Math.ceil(blocks.length / columns), most = Math.max(...blocks.map((b) => b.days));
    return {
      sweep: ["#c79ad0", "#ffe3d3"], words: [title(headline)],
      build(stage) {
        sky(stage, { day: ["#3b6fc4", "#9cc9ee", "#ffdcc0"], horizon: 1450, sun: [820, 1130, 1300] });
        clouds(stage, "streak", [-200, 420, 1600], 0.2, { look: "dawnCloud", speed: 6 }); clouds(stage, "tower", [520, 480, 800], 0.35, { look: "dawnCloud", speed: 4 });
        land(stage, "peaks", [-150, 1040, 1380], 0.5); clouds(stage, "bank", [-500, 1170, 1900], 0.7, { look: "dawnCloud", speed: 16 });
        const wide = columns === 2 ? 374 : [0, 720, 500, 420][blocks.length], pitch = columns === 2 ? 250 : [0, 0, 400, 262][blocks.length], top = rows === 1 ? 800 : 646;
        const list = blocks.map((block, i) => {
          const row = Math.floor(i / columns), alone = columns === 2 && i === blocks.length - 1 && blocks.length % 2, x = columns === 2 ? (alone ? 504 : i % 2 ? 694 : 314) : 504 + (blocks.length > 1 ? (i % 2 ? 90 : -90) : 0);
          return { body: stage.sprite(balloon(block, PAIRS[i % 6]), wide, { lit: 1 }), x, y: top + row * pitch + (columns === 2 && i % 2 ? 44 : 0), size: mix(0.86, 1.04, block.days / most), at: 0.15 + i * 0.24, phase: i * 1.9 };
        });
        const place = (b, t) => { const up = out((t - b.at) / 1.7); return { x: b.x + Math.sin(t * 0.9 + b.phase) * 9 + (1 - up) * 90, y: mix(2150, b.y, up) + Math.sin(t * 1.3 + b.phase) * 10 - 5 * t, turn: Math.sin(t * 0.9 + b.phase + 1) * 0.035 }; };
        clouds(stage, "bank", [-300, 1330, 1900], 1.2, { look: "dawnCloud", speed: 40 });
        stage.actor(430, (t) => ({ x: 300, y: 1590 + Math.sin(t * 1.6) * 8, look: 1 - 0.75 * during(t, 0.2, 2.6), left: during(t, 0.6, 2.4), right: Math.max(during(t, 0.6, 2.4), during(t, 2.9, 4.6) * wave(t)), hop: during(t, 2.7, 3.6, 0.1) * beat(t) * 22, happy: t > 3.2 && t < 4.6 }), 1.4);
        clouds(stage, "puff", [-200, 1560, 1100], 1.6, { look: "dawnCloud", speed: 70 }); clouds(stage, "puff", [420, 1620, 1200], 1.8, { look: "dawnCloud", speed: 95 });
        birds(stage, [[120, 980, 60, 0], [60, 1040, 46, 1.4], [200, 1050, 40, 2.6]]); edges(stage);
        return (t) => { for (const b of list) b.body.set({ ...place(b, t), size: b.size }); stage.move(t, { y: 90 * (1 - ease(t / seconds)) - 60 }); };
      },
    };
  }

  const plank = ({ name, label }, right, tone) => draw(760, 118, (pen, shape) => {
    pen.save();
    if (!right) { pen.translate(760, 0); pen.scale(-1, 1); }
    shape(tone, poly([[8, 12], [688, 8], [752, 59], [688, 110], [8, 106], [22, 60]]));
    for (let i = 0; i < 16; i++) { const y = 18 + i * 5.6; pen.globalAlpha = 0.2; pen.strokeStyle = i % 2 ? "#7a4a35" : "#fff2cf"; pen.lineWidth = 2 + (i % 3); pen.beginPath(); pen.moveTo(30, y); pen.bezierCurveTo(200, y + rough(i, 3) * 14 - 7, 480, y + rough(i, 9) * 14 - 7, 680, y); pen.stroke(); }
    pen.globalAlpha = 1;
    for (const x of [44, 664]) shape("#6b5a70", (p) => p.arc(x, 59, 5, 0, 7), false);
    pen.restore();
    const from = right ? 64 : 92, till = right ? 648 : 696;
    write(pen, name, { x: from, y: 80, size: 54, width: till - from - 176, fill: "#4a2b2b" }); write(pen, label, { x: till, y: 77, size: 42, width: 160, align: "right", fill: "#a83c2c" });
  });

  // A signpost in the woods, with a board for every model that dropped by.
  function guests({ headline, badges, caption }) {
    return {
      sweep: ["#2f5f63", "#8fc59a"], words: [title(headline, { lines: 1 }), note(caption, { top: 1140, at: 1.3 })],
      build(stage) {
        const pitch = Math.min(124, 700 / badges.length), wide = Math.min(690, pitch * 6), first = 770 - ((badges.length - 1) * pitch) / 2;
        stage.quad([-50, -200, W + 100, 2300], 0.2, "void main() { float y = place.y / 1300.0; vec3 a = mix(vec3(0.62, 0.86, 0.62), vec3(0.98, 0.93, 0.66), smoothstep(0.1, 0.8, y)); a = mix(a, vec3(0.23, 0.45, 0.4), smoothstep(0.85, 1.35, y)); gl_FragColor = vec4(mix(a, a * vec3(0.55, 0.5, 0.75), dusk), 1.0); }");
        const trunks = (seed, count, size, light) => once(`trunks ${seed}`, () => {
          const next = random(seed), [canvas, pen] = board(1300, 1500);
          for (let i = 0; i < count; i++) { const x = ((i + 0.2 + next() * 0.6) / count) * 1300, thick = size * (0.7 + next() * 0.6), lean = (next() - 0.5) * 60; for (let k = 0; k < 7; k++) { pen.fillStyle = `rgb(${Math.round(clamp(light + 0.22 - k * 0.07 + (next() - 0.5) * 0.05) * 255)} 0 0)`; pen.beginPath(); pen.moveTo(x - thick / 2 + (k * thick) / 7, 0); pen.lineTo(x - thick / 2 + ((k + 1.3) * thick) / 7, 0); pen.lineTo(x + lean + thick * 0.75 * ((k + 1.3) / 3.5 - 1), 1500); pen.lineTo(x + lean + thick * 0.75 * (k / 3.5 - 1), 1500); pen.fill(); } }
          return canvas;
        });
        const canopy = (seed) => once(`canopy ${seed}`, () => { const next = random(seed), balls = []; for (let i = 0; i < 17; i++) lumps(next, i * 82, 60 + next() * 150, 90 + next() * 60, 1, balls); return leaves(1300, 420, balls, { strokes: 12000, size: 13, seed }); });
        stage.painted(trunks(81, 11, 44, 0.62), [-110, 60, 1300, 1500], 0.4, "mist"); stage.painted(canopy(83), [-110, -90, 1300, 420], 0.45, "middle");
        stage.quad([-100, 0, W + 200, 1500], 0.5, "void main() { float x = place.x + place.y * 0.45, ray = smoothstep(0.52, 0.9, soft(vec2(x * 0.0075 + time * 0.06, 3.0))) * (1.0 - v.y) * 0.5; gl_FragColor = vec4(vec3(1.0, 0.95, 0.66) * ray, 0.0); }");
        stage.painted(trunks(82, 5, 92, 0.42), [-110, 40, 1300, 1500], 0.8, "bark"); stage.painted(canopy(84), [-110, -190, 1300, 420], 0.9, "summer", "p.x += (1.0 - v.y) * wind(vec2(300.0, 90.0)) * 7.0;");
        const ground = (x) => 1370 + Math.sin(x * 0.008) * 22;
        stage.painted(once("wood floor", () => hill(W + 200, 700, (x) => ground(x) - 1310, { seed: 85, strokes: 1700, size: 24, from: 0.5, to: 0.1 })), [-100, 1310, W + 200, 700], 1.2, "grass");
        const post = draw(110, 1100, (pen, shape) => { shape("#8a5c45", (p) => p.roundRect(28, 18, 54, 1090, 12)); pen.fillStyle = "#5f3b38"; pen.fillRect(62, 24, 17, 1080); shape("#a87455", (p) => p.roundRect(14, 6, 82, 32, 10)); });
        const pole = stage.sprite(post, 82, { parallax: 1.2 }), tones = ["#eec48a", "#e2b07a", "#f3d39c", "#dba774"];
        const boards = badges.map((badge, i) => ({ body: stage.sprite(plank(badge, i % 2 === 0, tones[i % 4]), wide, { parallax: 1.2, lit: 0.5 }), x: 504 + (i % 2 ? -16 : 16), y: first + i * pitch, at: 0.25 + i * 0.13, side: i % 2 ? -1 : 1 }));
        stage.actor(330, (t) => ({ x: 250, y: 1450, look: ease((t - 0.4) / 0.3), right: during(t, 1.1, 9) * wave(t), hop: during(t, 0.5, 1.2, 0.1) * beat(t) * 24, happy: t > 2.1 && t < 3.1, wind: 0.5 }), 1.2);
        grass(stage, ground, [0.06, 1], 5200, 86, { parallax: 1.2, flowers: 3 });
        air(stage, "fireflies", 46); air(stage, "bamboo", 16, { seed: 72 }); edges(stage, 1.3);
        return (t) => {
          pole.set({ x: 504, y: first + 515 });
          for (const { body, x, y, at, side } of boards) { const p = spring((t - at) / 0.45); body.set({ x: x + side * (1 - p) * 420, y, turn: side * ((1 - p) * 0.5 + Math.sin(t * 2.2 + y) * 0.008), alpha: ease((t - at) / 0.12) }); }
          stage.move(t, { x: 26 * (1 - ease(t / 4)) - 13, dusk: 0.35 });
        };
      },
    };
  }

  // The digits are fireworks: sparks fly out of one point and stop where the numbers are.
  function sparkDigits(stage, digits, { x, y, size, width, at }) {
    const fitted = Math.min(size, width / textWidth(digits, 1)), [canvas, pen] = board(900, 420), next = random(91), list = [], step = 9;
    write(pen, digits, { x: 450, y: 370, size: fitted, align: "middle", fill: "#fff" });
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    for (let py = 0; py < 420; py += step) for (let px = 0; px < 900; px += step) if (data[(py * 900 + px) * 4 + 3] > 128) list.push([x + px - 450 + (next() - 0.5) * 5, y + py - 370 + (next() - 0.5) * 5, 6 + next() ** 3 * 13, next(), next() * 6.28, next() * 0.2, next(), 0]);
    stage.flock(list, {
      uniforms: { at: { value: at }, middle: { value: new T.Vector2(x, y - fitted * 0.36) } },
      vertex: `uniform float at; uniform vec2 middle; varying vec2 q; varying vec3 c; void main() {
        float age = time - at - b.y, p = 1.0 - pow(1.0 - clamp(age / 0.6, 0.0, 1.0), 4.0); q = (position.xy - 0.5) * 2.0;
        vec2 spot = mix(middle, a.xy, p) + vec2(sin(b.x + time * 2.0), cos(b.x * 2.0 + time * 1.7)) * 1.6;
        c = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.93, 0.62), b.z) * (0.75 + 0.5 * sin(time * 11.0 + b.x * 7.0)) * step(0.0, age) * (1.0 + 2.0 * exp(-max(age, 0.0) * 5.0)) * 0.5;
        gl_Position = screen(spot + q * a.z * 1.5 - cam); }`,
      fragment: "varying vec2 q; varying vec3 c; void main() { float r = dot(q, q); gl_FragColor = vec4(c * (exp(-r * 9.0) + 0.35 * exp(-r * 2.6)) * step(r, 1.0), 0.0); }",
    });
  }
  const BURST = `uniform vec3 paint; uniform float at, every; void main() {
    float age = mod(time - at, every); if (time < at) discard;
    vec2 q = (v - 0.5) * 2.0; q.y -= age * age * 0.05;
    float grow = 1.0 - exp(-age * 3.4), fade = exp(-age * 1.5) * smoothstep(0.0, 0.05, age), r = length(q), an = atan(q.y, q.x) / 6.2832 + 0.5, c = 0.0;
    for (int k = 0; k < 4; k++) {
      float ring = float(k), n = 12.0 + ring * 7.0, cell = floor(an * n + ring * 0.37), mid = (cell + 0.5 - ring * 0.37) / n, reach = grow * (0.28 + 0.2 * ring) * (0.9 + 0.2 * hash(vec2(cell, ring)));
      float side = (an - mid) * 6.2832 * max(r, 0.05), tail = r - reach; tail = tail < 0.0 ? tail * 0.3 : tail;
      c += exp(-(side * side + tail * tail) * 2600.0) * (0.6 + 0.4 * hash(vec2(cell, floor(time * 12.0))));
    }
    gl_FragColor = vec4((paint * c * 1.5 + c * 0.35 + paint * 0.2 * exp(-r * r * 7.0) * exp(-age * 5.0)) * fade, 0.0); }`;

  // Fireworks over a river. A lantern floats for each day, and the big one is yours.
  function biggestDay({ headline, digits, unit, caption, squares }) {
    return {
      sweep: ["#2a2f66", "#7d6bb0"], words: [title(headline, { lines: 1 }), title(unit, { top: 770, size: 78, lines: 1, at: 1 }), note(caption, { top: 890, at: 1.35 })],
      build(stage) {
        const { before, days, isMarked } = squares, night = ["#0b1038", "#272a68", "#5c4a8c"];
        sky(stage, { day: night, night, horizon: 1100, stars: 1 });
        clouds(stage, "streak", [-300, 880, 1700], 0.3, { look: "nightCloud", speed: 5 });
        for (const [x, y, size, paint, at, every] of [[170, 480, 560, "#ff6f91", 0.5, 1.9], [900, 560, 640, "#6fd3ff", 0.95, 2.1], [880, 250, 480, "#ffd166", 1.7, 1.8], [150, 850, 460, "#a5ff9e", 1.35, 2.2], [560, 260, 620, "#ff9e5e", 2.3, 2]]) stage.quad([x - size / 2, y - size / 2, size, size], 0.4, BURST, { paint: color(paint), at: { value: at }, every: { value: every } });
        const town = once("town", () => draw(1300, 260, (pen, shape) => {
          const next = random(93); pen.lineWidth = 3; pen.strokeStyle = "#141338";
          for (let i = 0; i < 24; i++) {
            const x = i * 56 - 20 + next() * 20, w = 64 + next() * 40, h = 60 + next() * 80;
            shape(i % 2 ? "#232457" : "#2c2a63", (p) => p.rect(x, 240 - h, w, h + 30)); shape("#3a2f6b", poly([[x - 12, 240 - h], [x + w * 0.2, 214 - h], [x + w * 0.8, 214 - h], [x + w + 12, 240 - h]]));
            for (let k = 0; k < 4; k++) if (next() < 0.62) { pen.fillStyle = next() < 0.7 ? "#ffca6b" : "#ff9e5e"; pen.fillRect(x + 10 + (k % 2) * (w / 2 - 4), 252 - h + Math.floor(k / 2) * 28, 15, 17); }
          }
        }));
        stage.quad([-100, 1190, W + 200, 900], 0.8, "void main() { float y = v.y; vec3 c = mix(vec3(0.3, 0.24, 0.47), vec3(0.06, 0.07, 0.22), pow(y, 0.5)); float r = soft(vec2(place.x * 0.012, place.y * 0.09 - time * 1.1)), shine = smoothstep(0.62, 0.8, r) * (1.0 - y); c += shine * mix(vec3(0.9, 0.5, 0.35), vec3(0.4, 0.6, 0.9), soft(vec2(place.x * 0.005, time * 1.4))) * 0.6; gl_FragColor = vec4(c, 1.0); }");
        stage.picture(town, [-110, 960, 1300, 260], 0.8);
        sparkDigits(stage, digits, { x: 504, y: 740, size: 330, width: 760, at: 0.4 });
        const list = [];
        for (let day = 1; day <= days; day++) {
          const cell = before + day - 1, row = Math.floor(cell / 7), near = mix(0.72, 1.08, row / 5), mark = isMarked(day) ? 1 : 0, alone = mark && days > 1 && !isMarked(day === 1 ? 2 : 1);
          list.push([500 + ((cell % 7) - 3) * 112 * near, 1262 + row * 74 * (0.75 + row * 0.07), (alone ? 62 : 37) * near, mark, cell * 0.021 + 0.15, cell * 1.3, alone ? 1 : 0, 0]);
        }
        stage.flock(list, {
          vertex: "varying vec2 p; varying float mark; void main() { p = (position.xy - 0.5) * 2.6; mark = a.w; float s = a.z * smoothstep(0.0, 0.4, time - b.x) * (1.0 + b.z * 0.35 * smoothstep(1.0, 1.5, time)); vec2 at = a.xy + vec2(sin(time * 0.8 + b.y) * 5.0, sin(time * 1.9 + b.y) * 4.0 - s * 0.3); gl_Position = screen(at + p * s - cam); }",
          fragment: `varying vec2 p; varying float mark; ${LANTERN} void main() { vec4 c = lantern(p, 0.7 + mark * 1.1, 0.0); gl_FragColor = vec4(mix(c.rgb * vec3(0.62, 0.66, 0.95), c.rgb * 1.1, mark), c.a); }`,
        });
        const float = (t) => ({ x: 800 - t * 16, y: 1700 + Math.sin(t * 1.9) * 6 });
        stage.actor(290, (t) => ({ x: float(t).x, y: float(t).y + 16, dusk: 0.7, left: during(t, 0.6, 2.6), right: during(t, 0.6, 9) * wave(t), happy: t > 0.9 && t < 2.6, hop: during(t, 0.7, 2, 0.1) * beat(t) * 16, wind: 0.6 }));
        const boat = stage.sprite(draw(420, 150, (pen, shape) => { shape("#9a5f45", (p) => { p.moveTo(8, 30); p.quadraticCurveTo(210, 74, 412, 22); p.quadraticCurveTo(372, 138, 300, 140); p.lineTo(110, 140); p.quadraticCurveTo(40, 130, 8, 30); }); pen.strokeStyle = "#e2ad78"; pen.lineWidth = 9; pen.beginPath(); pen.moveTo(18, 42); pen.quadraticCurveTo(210, 86, 402, 34); pen.stroke(); }), 330, { lit: 0.6 });
        lanterns(stage, 26, 95, { size: [8, 20], y: [1130, 1200], start: 0.4 }); edges(stage);
        return (t) => { const { x, y } = float(t); boat.set({ x, y: y + 18, turn: Math.sin(t * 1.9) * 0.02 }); stage.move(t, { y: 24 * (1 - ease(t / 3)) }); };
      },
    };
  }

  const sunflower = () => once("sunflower", () => draw(200, 460, (pen, shape) => {
    pen.strokeStyle = "#2f6a3a"; pen.lineWidth = 15; pen.beginPath(); pen.moveTo(100, 90); pen.quadraticCurveTo(84, 280, 104, 460); pen.stroke();
    pen.lineWidth = 4; pen.strokeStyle = "#285a37"; for (const [x, y, side] of [[92, 230, -1], [94, 300, 1]]) shape("#5fae4a", (p) => { p.moveTo(x, y); p.quadraticCurveTo(x + side * 40, y - 54, x + side * 88, y - 20); p.quadraticCurveTo(x + side * 50, y + 26, x, y); });
    pen.strokeStyle = "#b5651d"; for (const [count, r, tone] of [[15, 78, "#f2a92e"], [13, 66, "#ffd046"]]) for (let i = 0; i < count; i++) { pen.save(); pen.translate(100, 90); pen.rotate((i / count) * 6.283 + r); shape(tone, (p) => { p.moveTo(-14, 20); p.quadraticCurveTo(-17, r * 0.7, 0, r + 8); p.quadraticCurveTo(17, r * 0.7, 14, 20); p.closePath(); }); pen.restore(); }
    pen.strokeStyle = INK; shape("#6b3a2a", (p) => p.arc(100, 90, 33, 0, 7)); for (let i = 0; i < 40; i++) { const r = Math.sqrt(i / 40) * 27, a = i * 2.4; pen.fillStyle = i % 2 ? "#a8623a" : "#492520"; pen.fillRect(100 + Math.cos(a) * r - 2, 90 + Math.sin(a) * r - 2, 4, 4); }
  }));

  // A sunflower with one petal per hour. A longer petal is a busier hour.
  function rhythm({ headline, caption, center, bars, marked, top, bottom }) {
    return {
      sweep: ["#9fd0f0", "#ffffff"], words: [title(headline, { lines: 1 }), note(caption, { top: 1140, at: 1.5 })],
      build(stage) {
        const X = 504, Y = 765, inner = 96, most = Math.max(...bars), wide = ((2 * Math.PI * (inner + 40)) / bars.length) * 1.25;
        sky(stage, { day: ["#1f6fd0", "#5fb6ef", "#d8f1f7"], horizon: 1350 });
        clouds(stage, "tower", [180, 60, 1250], 0.3, { speed: 7 }); clouds(stage, "bank", [-600, 780, 1900], 0.45, { speed: 14 });
        const field = (seed, count, [from, till], size, parallax) => {
          const next = random(seed), list = Array.from({ length: count }, (_, i) => { const y = mix(from, till, (i + next()) / count); return [((i * 0.618) % 1) * 1240 - 80, y, size * mix(0.75, 1.15, (y - from) / (till - from)), next() < 0.5 ? -1 : 1, next() * 6.28, 0, 0, 0]; });
          stage.flock(list, { uniforms: { map: { value: mapOf(sunflower(), true) }, parallax: { value: parallax } }, vertex: "uniform float parallax; varying vec2 v; void main() { v = position.xy; float sway = wind(a.xy) * 0.045 + sin(time * 2.0 + b.x) * 0.02; vec2 q = vec2((v.x - 0.5) * a.w, v.y - 1.0) * vec2(a.z, a.z * 2.3); q.x -= q.y * sway; gl_Position = screen(a.xy + vec2(0.0, a.z * 2.3 * 0.5) + q - cam * parallax); }", fragment: "uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = texture2D(map, v); }" });
        };
        const ground = (x) => 1190 + Math.sin(x * 0.007 + 1) * 22;
        stage.painted(once("flower hill", () => hill(W + 200, 900, (x) => ground(x) - 1130, { seed: 101, strokes: 2200, size: 24, from: 0.6, to: 0.12 })), [-100, 1130, W + 200, 900], 0.8, "middle");
        field(102, 60, [1215, 1330], 62, 0.8);
        const stem = stage.sprite(draw(420, 1240, (pen, shape) => {
          pen.strokeStyle = INK; shape("#4f9a45", (p) => { p.moveTo(190, 0); p.quadraticCurveTo(176, 500, 196, 1250); p.lineTo(240, 1250); p.quadraticCurveTo(216, 500, 226, 0); p.closePath(); });
          for (const [y, side, size] of [[590, -1, 1], [660, 1, 0.94]]) { shape("#6cbc4f", (p) => { p.moveTo(208, y); p.bezierCurveTo(208 + side * 60 * size, y - 120 * size, 208 + side * 170 * size, y - 110 * size, 208 + side * 200 * size, y - 40 * size); p.bezierCurveTo(208 + side * 150 * size, y + 40 * size, 208 + side * 70 * size, y + 50 * size, 208, y); }); pen.beginPath(); pen.moveTo(208, y); pen.quadraticCurveTo(208 + side * 90 * size, y - 60 * size, 208 + side * 180 * size, y - 42 * size); pen.stroke(); }
        }), 420);
        const petals = bars.map((value, i) => [((i / bars.length) * Math.PI * 2), mix(44, 206, value / most), marked.includes(i) ? 1 : 0, 0.2 + (i / bars.length) * 0.75, wide, i, 0, 0]);
        // Long petals lie at the back.
        petals.sort((one, two) => two[1] - one[1]);
        stage.flock([...Array.from({ length: 34 }, (_, i) => [(i / 34) * 6.283 + 0.09, 58, -1, 0.1, 44, i, 0, 0]), ...petals], {
          uniforms: { middle: { value: new T.Vector2(X, Y) } },
          vertex: `uniform vec2 middle; varying vec2 q; varying float hot; varying vec2 px; void main() { q = vec2(position.x - 0.5, position.y); hot = a.z; float x = clamp((time - a.w) / 0.45, 0.0, 1.0), g = 1.0 + 2.3 * pow(x - 1.0, 3.0) + 1.3 * pow(x - 1.0, 2.0); px = vec2(b.x, a.y * max(g, 0.01));
            float turn = a.x + sin(time * 1.6 + b.y) * 0.012, high = ${inner - 18}.0 + q.y * (a.y + 18.0) * g; vec2 side = vec2(cos(turn), sin(turn)), up = vec2(sin(turn), -cos(turn)); gl_Position = screen(middle + side * q.x * b.x * step(0.001, x) + up * high - cam); }`,
          fragment: `varying vec2 q; varying float hot; varying vec2 px; void main() {
            float half_ = 0.46 * pow(sin(3.1416 * clamp(pow(q.y, 1.5) * 0.84 + 0.16, 0.0, 1.0)), 0.62), d = (half_ - abs(q.x)) * px.x; if (d < 0.0) discard;
            vec3 low = hot > 0.5 ? vec3(0.86, 0.27, 0.18) : hot < -0.5 ? vec3(0.85, 0.5, 0.12) : vec3(0.95, 0.62, 0.13), high = hot > 0.5 ? vec3(1.0, 0.55, 0.32) : hot < -0.5 ? vec3(0.95, 0.65, 0.2) : vec3(1.0, 0.85, 0.32);
            vec3 c = mix(low, high, smoothstep(0.28, 0.34, q.y + q.x * 0.5)); c = mix(c, low, 0.6 * smoothstep(1.4, 0.4, abs(q.x) * px.x) * step(q.y, 0.8)); c = mix(vec3(0.42, 0.2, 0.14), c, smoothstep(1.6, 3.2, d)); gl_FragColor = vec4(c, 1.0); }`,
        });
        const face = stage.sprite(draw(300, 300, (pen, shape) => {
          pen.lineWidth = 6; shape("#6b3a2a", (p) => p.arc(150, 150, 138, 0, 7));
          for (let i = 0; i < 330; i++) { const r = Math.sqrt(i / 330) * 128, a = i * 2.39996; pen.fillStyle = ["#8d4f33", "#532b24", "#b5713f"][i % 3]; pen.beginPath(); pen.arc(150 + Math.cos(a) * r, 150 + Math.sin(a) * r, 4.4, 0, 7); pen.fill(); }
          write(pen, center, { x: 150, y: 176, size: 78, width: 226, align: "middle", fill: "#fff6d8", edge: "#3b1d1a", thick: 0.24 });
        }), 214, { lit: 1 });
        const labels = [[top, Y - 338], [bottom, Y + 322]].map(([text, y]) => ({ y, body: stage.sprite(draw(320, 70, (pen) => write(pen, text, { x: 160, y: 50, size: 42, width: 290, align: "middle", fill: "#fffaf0", edge: INK, thick: 0.24 })), 300, { lit: 1 }) }));
        field(103, 16, [1430, 1560], 150, 1.1);
        stage.actor(430, (t) => ({ x: 760, y: 1690, hat: true, look: 1 - 0.75 * during(t, 0.2, 1.5), right: during(t, 1.7, 9) * wave(t), left: during(t, 0.3, 1.5), hop: during(t, 1.6, 2.4, 0.1) * beat(t) * 22, happy: t > 2.3, wind: 0.8 }), 1.2);
        field(104, 11, [1890, 2060], 235, 1.4);
        air(stage, "seeds", 46); edges(stage, 0.8);
        return (t) => {
          stem.set({ x: X - 1, y: Y + 620, turn: 0 }); face.set({ x: X, y: Y, size: spring((t - 0.05) / 0.5), turn: Math.sin(t * 1.4) * 0.03 });
          for (const { y, body } of labels) body.set({ x: X, y, alpha: ease((t - 1) / 0.3) });
          stage.move(t, { x: 14 * Math.sin(t * 0.8), y: 40 * (1 - ease(t / 2.5)) });
        };
      },
    };
  }

  // Bamboo shoots race for the light. The tallest is the tool Claude used most.
  function tools({ headline, caption, lanes }) {
    return {
      sweep: ["#4f9a62", "#d9efb0"], words: [title(headline, { lines: 1 }), note(caption, { top: 1150, at: 1.7 })],
      build(stage) {
        const base = 1070, most = lanes[0].uses, pitch = 768 / lanes.length, room = Math.min(pitch, 300);
        const cane = (tones, joint) => draw(110, 640, (pen, shape) => { for (let y = -30; y < 660; y += joint) { shape(tones[0], (p) => p.roundRect(22, y + 5, 66, joint - 4, 12)); pen.fillStyle = tones[1]; pen.fillRect(30, y + 12, 13, joint - 20); pen.fillStyle = tones[2]; pen.fillRect(68, y + 10, 17, joint - 14); shape(tones[1], (p) => p.roundRect(16, y - 3, 78, 13, 6)); } });
        stage.quad([-50, -200, W + 100, 2300], 0.2, "void main() { float y = place.y / 1250.0; vec3 a = mix(vec3(0.95, 0.98, 0.72), vec3(0.55, 0.8, 0.5), smoothstep(-0.05, 0.85, y)); gl_FragColor = vec4(mix(a, vec3(0.2, 0.42, 0.3), smoothstep(0.8, 1.3, y)), 1.0); }");
        const grove = (seed, count, size, light) => once(`grove ${seed}`, () => {
          const next = random(seed), [canvas, pen] = board(1300, 1500);
          for (let i = 0; i < count; i++) { const x = ((i + next()) / count) * 1300, thick = size * (0.7 + next() * 0.6), lean = (next() - 0.5) * 90; let y = -next() * 90; while (y < 1500) { const long = 90 + size + next() * 30; for (let k = 0; k < 4; k++) { pen.fillStyle = `rgb(${Math.round(clamp(light + 0.14 - k * 0.1) * 255)} 0 0)`; const at = (yy) => x + (lean * yy) / 1500; pen.beginPath(); pen.moveTo(at(y) + (k * thick) / 4, y); pen.lineTo(at(y) + ((k + 1.2) * thick) / 4, y); pen.lineTo(at(y + long) + ((k + 1.2) * thick) / 4, y + long - 5); pen.lineTo(at(y + long) + (k * thick) / 4, y + long - 5); pen.fill(); } y += long; } }
          for (let i = 0; i < count * 60; i++) { const x = next() * 1300, y = next() ** 2 * 760, a = 0.5 + next() * 2.1; pen.fillStyle = `rgb(${Math.round(clamp(light + 0.1 + next() * 0.4) * 255)} 0 0)`; pen.beginPath(); pen.ellipse(x, y, size * 0.75, size * 0.14 + 1.5, a, 0, 7); pen.fill(); }
          return canvas;
        });
        stage.painted(grove(111, 26, 24, 0.66), [-110, -60, 1300, 1500], 0.35, "grass"); stage.painted(grove(112, 13, 42, 0.44), [-110, -60, 1300, 1500], 0.6, "middle");
        stage.quad([-100, 0, W + 200, 1500], 0.5, "void main() { float x = place.x + place.y * 0.5, ray = smoothstep(0.5, 0.9, soft(vec2(x * 0.008 + time * 0.07, 9.0))) * (1.0 - v.y) * 0.6; gl_FragColor = vec4(vec3(1.0, 0.97, 0.66) * ray, 0.0); }");
        const green = [["#7cbf55", "#b5e07a", "#4f9445"], ["#5fae62", "#9bd68a", "#3d8450"], ["#8fc04a", "#c9e57a", "#5f9438"], ["#58a878", "#93d3a4", "#38795c"]];
        const list = lanes.map(({ name, uses, label }, i) => {
          const tall = Math.max(96, (uses / most) * 495), at = 0.15 + i * 0.07, x = 504 + (i - (lanes.length - 1) / 2) * pitch, wide = 84, canvas = cane(i ? green[(i - 1) % 4] : ["#f0b93c", "#ffe08a", "#c98a28"], 88 + (i % 3) * 9);
          const u = { map: { value: mapOf(canvas, true) }, at: { value: new T.Vector2(x, base + 20) }, size: { value: new T.Vector2(wide, 1) } };
          stage.add(stage.square, { uniforms: u, vertexShader: "uniform vec2 at, size; varying vec2 v; void main() { v = vec2(position.x, position.y * size.y / 560.0); float up = 1.0 - position.y; gl_Position = screen(at + vec2((position.x - 0.5) * size.x + sin(time * 1.6 + at.x) * 5.0 * up * up * size.y / 495.0, -up * size.y) - cam); }", fragmentShader: "uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = texture2D(map, v); }" });
          const tag = stage.sprite(draw(300, 104, (pen, shape) => { shape("#f3d39c", (p) => p.roundRect(8, 10, 284, 84, 16)); write(pen, name, { x: 150, y: 70, size: 54, width: 256, align: "middle", fill: "#4a2b2b" }); }), room * 0.95, { lit: 1 });
          const count = stage.sprite(draw(260, 96, (pen, shape) => { shape(i ? CREAM : "#ffe08a", (p) => p.roundRect(8, 8, 244, 80, 40)); write(pen, label, { x: 130, y: 67, size: 54, width: 206, align: "middle", fill: i ? INK : "#b8382a" }); }), room * 0.86, { lit: 1 });
          return { u, x, tall, at, tag, count, sway: (t, up) => Math.sin(t * 1.6 + x) * 5 * up };
        });
        // Everyone starts together, and the shorter ones stop first.
        const grown = ({ tall, at }, t) => Math.min(tall, 560 * ease((t - at) / 2.1) + 26 * spring((t - at) / 0.3)), first = list[0];
        stage.actor(205, (t) => ({ x: first.x + first.sway(t, 1), y: base + 24 - grown(first, t), left: during(t, 0.4, 9) * (t > 1.7 ? wave(t) : 0.9), right: during(t, 0.4, 9) * (t > 1.7 ? wave(t + 0.1) : 0.9), hop: t > 1.8 ? beat(t) * 24 : 0, happy: t > 1.6, squash: 0 }));
        const ground = (x) => 1105 + Math.sin(x * 0.009) * 12;
        stage.painted(once("grove floor", () => hill(W + 200, 900, (x) => ground(x) - 1050, { seed: 113, strokes: 2300, size: 24, from: 0.55, to: 0.08 })), [-100, 1050, W + 200, 900], 1, "grass");
        for (const { tag } of list) tag.mesh.renderOrder += 3000;
        grass(stage, ground, [0.03, 1], 6200, 114, { parallax: 1, flowers: 2 });
        air(stage, "bamboo", 60); edges(stage);
        return (t) => {
          for (const lane of list) { const high = grown(lane, t), done = ease((t - lane.at - 0.5) / 0.3); lane.u.size.value.y = high + 20; lane.tag.set({ x: lane.x, y: base + 34, size: spring((t - 0.1) / 0.4) }); lane.count.set({ x: lane.x + lane.sway(t, high / 495), y: base - high + 52, alpha: done, size: 0.7 + 0.3 * done }); }
          stage.move(t, { x: 12 * Math.sin(t * 0.9) });
        };
      },
    };
  }

  // A scroll unrolls, and brush strokes show how often each skill was used.
  function skills({ headline, note: small, strips }) {
    const pitch = Math.min(112, 720 / strips.length), tall = strips.length * pitch + 62, most = strips[0].uses, left = 122, width = 764;
    return {
      sweep: ["#d9803f", "#ffe3a3"], words: [title(headline, { size: 76, lines: 1 }), note(small, { top: 398, size: 34, lines: 1, width: 768, at: 0.5 })],
      build(stage) {
        const top = 474;
        sky(stage, { day: ["#4b86c9", "#a9d3ea", "#ffe2b0"], horizon: 1300, sun: [240, 900, 1100] });
        clouds(stage, "tower", [-420, 190, 1100], 0.3, { look: "dawnCloud", speed: 6 }); clouds(stage, "bank", [-300, 720, 1700], 0.45, { look: "dawnCloud", speed: 12 });
        land(stage, "peaks", [-160, 800, 1400], 0.5);
        stage.painted(once("maple hill", () => { const next = random(121), balls = []; for (let i = 0; i < 46; i++) lumps(next, next() * 1300, 170 + next() * 330, 60 + next() * 46, 1, balls); return leaves(1300, 640, balls, { strokes: 30000, size: 10, seed: 121 }); }), [-110, 1010, 1300, 640], 0.7, "autumn", "p.x += (1.0 - v.y) * wind(vec2(200.0, 500.0)) * 4.0;");
        air(stage, "leaves", 64);
        const paper = draw(828, 800, (pen) => {
          pen.fillStyle = "#c9473c"; pen.fillRect(0, 0, 828, 800); pen.fillStyle = "#fff3d9"; pen.fillRect(24, 0, 780, 800);
          for (let i = 0; i < 240; i++) { pen.globalAlpha = 0.16; pen.strokeStyle = i % 2 ? "#c9a36a" : "#fffdf2"; pen.lineWidth = 1.5; const x = 30 + ((i * 97) % 760), y = (i * 61) % 800; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + 16 + (i % 7) * 4, y + ((i % 5) - 2) * 3); pen.stroke(); }
          pen.globalAlpha = 1;
          strips.forEach(({ rank, name, label }, i) => { const y = 30 + (i + 0.62) * pitch, size = Math.min(60, pitch * 0.6); write(pen, String(rank), { x: 46, y, size, fill: i ? "#2f7f86" : "#cf3f2e" }); write(pen, name, { x: 128, y, size, width: 500 }); write(pen, label, { x: 782, y, size, width: 140, align: "right", fill: "#a8552b" }); });
        });
        const open = { value: 0 }, px = (n) => n.toFixed(1);
        stage.add(stage.square, { uniforms: { map: { value: mapOf(paper, true) }, open }, vertexShader: `uniform float open; varying vec2 v; void main() { v = vec2(position.x, position.y * open * ${px(tall)} / 800.0); gl_Position = screen(vec2(90.0 + position.x * 828.0, ${px(top)} + position.y * open * ${px(tall)}) - cam); }`, fragmentShader: `uniform sampler2D map; uniform float open; varying vec2 v; void main() { vec3 c = texture2D(map, v).rgb; float edge = open * ${px(tall)} / 800.0 - v.y; c *= 1.0 - 0.3 * smoothstep(0.05, 0.0, edge) - 0.22 * smoothstep(0.03, 0.0, v.y); gl_FragColor = vec4(c, 1.0); }` });
        stage.flock(strips.map(({ uses }, i) => [left + 6, top + 30 + (i + 0.8) * pitch, Math.max(20, (uses / most) * (width - 10)), 0.75 + i * 0.13, i ? 0 : 1, i * 3.7, Math.min(10, pitch * 0.13), 0]), {
          vertex: "varying vec2 q; varying float hot, seed, long_; void main() { q = position.xy; hot = b.x; seed = b.y; float g = 1.0 - pow(1.0 - clamp((time - a.w) / 0.55, 0.0, 1.0), 3.0); long_ = a.z * g; gl_Position = screen(a.xy + vec2(q.x * long_, (q.y - 0.5) * b.z * 2.0) - cam); }",
          fragment: "varying vec2 q; varying float hot, seed, long_; void main() { float x = q.x * long_, hair = soft(vec2(x * 0.02 + seed, q.y * 11.0)), edge = 0.36 + 0.12 * soft(vec2(x * 0.05, seed)); float a = smoothstep(edge, edge - 0.08, abs(q.y - 0.5)) * smoothstep(0.0, 5.0, x) * mix(1.0, smoothstep(0.35, 0.6, hair), smoothstep(0.5, 1.0, q.x)); vec3 c = mix(vec3(0.18, 0.5, 0.54), vec3(0.84, 0.27, 0.19), hot); gl_FragColor = vec4(c * a, a); }",
        });
        const rod = () => draw(960, 60, (pen, shape) => { shape("#7a4632", (p) => p.roundRect(40, 12, 880, 36, 14)); pen.fillStyle = "#a9694a"; pen.fillRect(52, 17, 856, 9); for (const x of [6, 906]) shape("#e0b04c", (p) => p.roundRect(x, 5, 48, 50, 12)); });
        const rods = [stage.sprite(rod(), 930), stage.sprite(rod(), 930)];
        const ground = (x) => 1400 + Math.sin(x * 0.008) * 20;
        stage.painted(once("maple floor", () => hill(W + 200, 640, (x) => ground(x) - 1340, { seed: 122, strokes: 1700, size: 24, from: 0.55, to: 0.12 })), [-100, 1340, W + 200, 640], 1.2, "straw");
        stage.actor(360, (t) => ({ x: 300, y: 1500, look: 1 - 0.8 * during(t, 0.1, 2.4), left: during(t, 0.2, 1.4), right: Math.max(during(t, 0.2, 1.4), during(t, 2.8, 4.4) * wave(t)), hop: during(t, 2.5, 3.6, 0.1) * beat(t) * 24, happy: t > 3 && t < 4.4 }), 1.2);
        grass(stage, ground, [0.05, 1], 5600, 123, { parallax: 1.2, look: "straw", flowers: 2 });
        edges(stage);
        return (t) => { const g = out((t - 0.1) / 1.3); open.value = g; rods[0].set({ x: 504, y: top - 6 }); rods[1].set({ x: 504, y: top + g * tall + 4 }); stage.move(t); };
      },
    };
  }

  // Nameplates hang from the power lines, and sparks run along the wires.
  function mcp({ headline, note: small, cables }) {
    return {
      sweep: ["#8a5fa8", "#ffb9a0"], words: [title(headline, { size: 76, lines: 1 }), note(small, { top: 398, size: 34, lines: 1, width: 768, at: 0.5 })],
      build(stage) {
        const pitch = Math.min(76, 740 / cables.length), first = 500 + (cables.length < 6 ? 70 : 0), high = Math.min(62, pitch * 0.82);
        sky(stage, { horizon: 1420, sun: [250, 1290, 1300] });
        clouds(stage, "tower", [380, 300, 1150], 0.3, { speed: 6 }); clouds(stage, "streak", [-300, 420, 1600], 0.3, { speed: 9 }); clouds(stage, "bank", [-500, 930, 1800], 0.45, { speed: 14 });
        const roofs = (seed, count, size, tones) => once(`roofs ${seed}`, () => draw(1300, 700, (pen, shape) => {
          const next = random(seed); pen.lineWidth = 4;
          for (let i = 0; i < count; i++) { const x = ((i + next() * 0.6) / count) * 1300 - 60, w = size * (0.9 + next() * 0.5), y = 200 + next() * 90; shape(tones[i % 2], (p) => p.rect(x, y, w, 520)); shape(tones[2 + (i % 2)], poly([[x - 24, y + 6], [x + w * 0.22, y - size * 0.4], [x + w * 0.78, y - size * 0.4], [x + w + 24, y + 6]])); for (let k = 0; k < 6; k++) if (next() < 0.6) shape("#ffd978", (p) => p.rect(x + w * 0.14 + (k % 2) * w * 0.44, y + 34 + Math.floor(k / 2) * size * 0.46, w * 0.26, size * 0.24)); if (next() < 0.5) { pen.beginPath(); pen.moveTo(x + w * 0.6, y - size * 0.4); pen.lineTo(x + w * 0.6, y - size * 0.9); pen.moveTo(x + w * 0.6 - 20, y - size * 0.8); pen.lineTo(x + w * 0.6 + 20, y - size * 0.8); pen.stroke(); } }
        }));
        stage.picture(roofs(131, 13, 86, ["#c9a9b8", "#b896ac", "#8a5f86", "#9c6c80"]), [-110, 1090, 1300, 700], 0.6); stage.picture(roofs(132, 8, 150, ["#e2bfb4", "#cda3a8", "#7f4a68", "#a05a62"]), [-110, 1210, 1300, 700], 0.85);
        const pole = draw(220, 1700, (pen, shape) => { shape("#7d6a78", (p) => p.rect(94, 10, 32, 1700)); pen.fillStyle = "#55465c"; pen.fillRect(113, 14, 11, 1690); for (const y of [54, 130, 420, 800]) { shape("#9a8490", (p) => p.rect(14, y, 192, 15)); for (const x of [26, 74, 146, 192]) shape("#f4efe6", (p) => p.roundRect(x - 8, y - 20, 16, 22, 5)); } shape("#a9b4bf", (p) => p.roundRect(134, 230, 62, 104, 12)); shape("#a9b4bf", (p) => p.roundRect(28, 500, 58, 92, 12)); });
        const poles = [[36, 0.95], [1010, 1.1]].map(([x, size]) => ({ x, size, body: stage.sprite(pole, 200) })), rowY = (i) => first + i * pitch;
        stage.flock(cables.map((_, i) => [-40, rowY(i) - high * 0.62, 1180, i ? 0 : 1, 0.15 + i * 0.05, i * 0.37, 14 + (i % 3) * 5, 0]), {
          vertex: "varying vec2 q; varying float hot, phase, sag, from; void main() { q = position.xy; hot = a.w; phase = b.y; sag = b.z; from = b.x; gl_Position = screen(a.xy + vec2(q.x * a.z, q.y * 60.0 - 20.0) - cam); }",
          fragment: "varying vec2 q; varying float hot, phase, sag, from; void main() { float y = 20.0 + sag * 4.0 * q.x * (1.0 - q.x), d = abs(q.y * 60.0 - y), shown = step(q.x, (time - from) * 2.6), a = smoothstep(2.6, 1.4, d) * shown; float run = fract(time * 0.55 + phase) * 1.3 - 0.15, dx = (q.x - run) * 1180.0, tail = dx > 0.0 ? dx : dx * 0.16, glow = exp(-(tail * tail * 0.012 + d * d * 0.03)) * shown; vec3 spark = mix(vec3(0.5, 0.95, 1.0), vec3(1.0, 0.62, 0.35), hot); gl_FragColor = vec4(vec3(0.2, 0.13, 0.27) * a + spark * glow * 1.5, a); }",
        });
        const plates = cables.map(({ rank, name, label }, i) => ({ y: rowY(i), at: 0.3 + i * 0.1, body: stage.sprite(draw(760, 76, (pen, shape) => {
          const [paint, light] = i ? [["#2f6f86", "#3f8a9f"], ["#33608f", "#447bb0"]][i % 2] : ["#d9523a", "#ef7a55"];
          shape(paint, (p) => p.roundRect(6, 6, 748, 64, 14)); pen.fillStyle = light; pen.beginPath(); pen.roundRect(12, 11, 736, 21, 9); pen.fill(); pen.strokeStyle = "#fff6e2"; pen.lineWidth = 2.5; pen.beginPath(); pen.roundRect(14, 13, 732, 50, 9); pen.stroke();
          write(pen, String(rank), { x: 34, y: 55, size: 44, fill: "#ffe08a" }); write(pen, name, { x: 112, y: 55, size: 44, width: 480, fill: "#fffaf0" }); write(pen, label, { x: 726, y: 55, size: 44, width: 120, align: "right", fill: "#ffe08a" });
        }), high * 10 * 1.16, { lit: 0.92 }) }));
        birds(stage, [[640, 560, 50, 0.4], [700, 610, 40, 1.9]], 0.4);
        const near = draw(1300, 420, (pen, shape) => { shape("#8c4a5c", poly([[-20, 120], [220, 40], [900, 40], [1320, 160], [1320, 440], [-20, 440]])); pen.save(); pen.beginPath(); poly([[-20, 120], [220, 40], [900, 40], [1320, 160], [1320, 440], [-20, 440]])(pen); pen.clip(); pen.lineWidth = 4; for (let row = 0; row < 9; row++) for (let i = 0; i < 24; i++) { const x = i * 60 + (row % 2) * 30 - 30, y = 52 + row * 46; pen.fillStyle = ["#a3586a", "#96506a", "#b0646c"][(i + row * 2) % 3]; pen.beginPath(); pen.arc(x, y, 31, 0, Math.PI); pen.fill(); pen.stroke(); } pen.restore(); shape("#c27a78", (p) => p.roundRect(200, 26, 720, 26, 12)); });
        stage.picture(near, [-110, 1560, 1300, 420], 1.1);
        stage.actor(360, (t) => ({ x: 600, y: 1610, dusk: 0.75, look: 1 - 0.8 * during(t, 0.1, 2.4), left: during(t, 0.4, 1.7), right: Math.max(during(t, 0.4, 1.7), during(t, 2.8, 4.6) * wave(t)), hop: during(t, 2.5, 3.6, 0.1) * beat(t) * 24, happy: t > 3 && t < 4.6 }), 1.1);
        air(stage, "sparks", 26); edges(stage);
        return (t) => {
          for (const { x, size, body } of poles) body.set({ x, y: 1230, size });
          for (const { y, at, body } of plates) { const p = clamp((t - at) / 0.5); body.set({ x: 504, y: y - (1 - out(p)) * 60, turn: Math.sin((t - at) * 9) * 0.05 * Math.exp(-(t - at) * 2.4) * (p > 0 ? 1 : 0) + Math.sin(t * 1.3 + y) * 0.003, alpha: ease(p * 3) }); }
          stage.move(t, { dusk: mix(0.62, 0.95, ease(t / 5)), x: 10 * Math.sin(t * 0.5) });
        };
      },
    };
  }

  // A flying ship sets off at sunrise, with a paper crane for each commit, up to 400.
  function shipped({ headline, total, unit, caption, lines }, seconds) {
    return {
      sweep: ["#e59aa8", "#fff0d2"], words: [title(headline, { size: 72, lines: 1 }), title(total.toLocaleString("en-US"), { top: 388, size: 190, lines: 1, at: 0.5, hot: true }), title(unit, { top: 612, lines: 1, at: 0.7 }), ...(caption ? [note(caption, { top: 728, at: 1.1 })] : [])],
      build(stage) {
        sky(stage, { day: ["#4a6fc0", "#e8a7b4", "#ffe6b0"], horizon: 1500, sun: [760, 1330, 1500] });
        clouds(stage, "tower", [430, 330, 900], 0.3, { look: "dawnCloud", speed: -10 }); clouds(stage, "streak", [-200, 900, 1500], 0.35, { look: "dawnCloud", speed: -16 }); clouds(stage, "bank", [-300, 1180, 1800], 0.5, { look: "dawnCloud", speed: -40 });
        const crane = once("crane", () => { const [canvas, pen] = board(256, 128); pen.lineJoin = "round"; pen.lineWidth = 4; pen.strokeStyle = "#5a3a55"; for (const [dx, up] of [[0, 1], [128, 0.35]]) { const part = (fill, points) => { pen.beginPath(); points.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](dx + x, y)); pen.closePath(); pen.fillStyle = fill; pen.fill(); pen.stroke(); }; part("#e8d3dc", [[52, 74], [70, 74 - 62 * up], [82, 78]]); part("#fffdf6", [[6, 58], [50, 76], [70, 92]]); part("#fff6ea", [[70, 92], [88, 76], [104, 44], [122, 54], [108, 56], [94, 88]]); part("#ffffff", [[40, 78], [88, 78], [68, 98]]); part("#fffaf2", [[44, 80], [40, 80 - 68 * up], [80, 82]]); } return canvas; });
        const next = random(141), cranes = (list) => stage.flock(list, {
          uniforms: { map: { value: mapOf(crane, true) } },
          vertex: "varying vec2 v; varying float pale; void main() { float flap = step(0.0, sin(time * (7.0 + a.w * 3.0) + b.x)); v = vec2((position.x + flap) * 0.5, position.y); pale = b.y; float p = 1.0 - pow(1.0 - clamp((time - b.z) / 1.5, 0.0, 1.0), 3.0); vec2 at = vec2(mix(-160.0, a.x, p) + (time - 2.0) * (26.0 + 40.0 * a.w) * CALM, a.y + (1.0 - p) * 260.0 + sin(time * 2.2 + b.x) * 13.0) + vec2(520.0, -430.0) * b.w * max(0.0, time - LEAVE) * max(0.0, time - LEAVE); gl_Position = screen(at + (position.xy - 0.5) * a.z - cam); }".replace("CALM", stage.calm.toFixed(2)).replaceAll("LEAVE", (seconds - 0.8).toFixed(2)),
          fragment: "uniform sampler2D map; varying vec2 v; varying float pale; void main() { vec4 c = texture2D(map, v); gl_FragColor = vec4(mix(c.rgb, vec3(1.0, 0.8, 0.72) * c.a, pale), c.a); }",
        });
        const all = Array.from({ length: lines }, () => { const near = next() ** 1.6; return [next() * 1180 - 60, mix(850, 1760, next()), mix(38, 104, near), next(), next() * 6.28, (1 - near) * 0.38, 0.1 + next() * 0.9, 0.6 + next() * 0.8]; }).sort((one, two) => one[2] - two[2]);
        const split = Math.round(all.length * 0.78);
        if (split) cranes(all.slice(0, split));
        const hull = draw(900, 860, (pen, shape) => {
          for (const [x, y0] of [[300, 90], [560, 40]]) shape("#8a5a44", (p) => p.rect(x - 8, y0, 16, 560));
          const sail = (x, y, w, h, tone) => { shape(tone, (p) => { p.moveTo(x, y); p.quadraticCurveTo(x + w * 0.5, y + 22, x + w, y); p.quadraticCurveTo(x + w * 1.24, y + h * 0.5, x + w * 1.02, y + h); p.quadraticCurveTo(x + w * 0.5, y + h - 26, x - w * 0.04, y + h); p.quadraticCurveTo(x + w * 0.2, y + h * 0.5, x, y); }); pen.globalAlpha = 0.35; pen.lineWidth = 3; for (const k of [0.3, 0.66]) { pen.beginPath(); pen.moveTo(x + w * k, y + 14); pen.quadraticCurveTo(x + w * (k + 0.18), y + h * 0.5, x + w * k, y + h - 16); pen.stroke(); } pen.globalAlpha = 1; pen.lineWidth = 5; };
          sail(186, 130, 230, 170, CREAM); sail(170, 320, 262, 190, "#ffe3c0"); sail(440, 80, 250, 200, CREAM); sail(424, 300, 286, 212, "#ffd9b0");
          shape("#f0745a", poly([[720, 250], [880, 420], [720, 470]])); shape("#e8604c", poly([[568, 42], [670, 62], [568, 86]])); shape("#e8604c", poly([[308, 92], [392, 110], [308, 130]]));
          const body = (p) => { p.moveTo(60, 530); p.lineTo(150, 590); p.quadraticCurveTo(450, 640, 770, 560); p.lineTo(886, 500); p.quadraticCurveTo(850, 740, 660, 800); p.lineTo(260, 800); p.quadraticCurveTo(90, 760, 60, 530); };
          shape("#a86647", body); pen.save(); pen.beginPath(); body(pen); pen.clip(); pen.fillStyle = "#7d4540"; pen.beginPath(); pen.moveTo(0, 860); pen.lineTo(0, 700); pen.quadraticCurveTo(450, 800, 900, 640); pen.lineTo(900, 860); pen.fill();
          pen.globalAlpha = 0.4; pen.lineWidth = 3; for (let i = 0; i < 5; i++) { pen.beginPath(); pen.moveTo(40, 590 + i * 44); pen.quadraticCurveTo(450, 690 + i * 40, 900, 540 + i * 50); pen.stroke(); } pen.restore();
          pen.strokeStyle = "#e9b878"; pen.lineWidth = 13; pen.beginPath(); pen.moveTo(66, 536); pen.lineTo(152, 594); pen.quadraticCurveTo(450, 642, 770, 564); pen.lineTo(880, 508); pen.stroke(); pen.strokeStyle = INK; pen.lineWidth = 5;
          for (let i = 0; i < 5; i++) shape("#ffe08a", (p) => p.arc(250 + i * 104, 694 - (i > 2 ? (i - 2) * 8 : 0), 21, 0, 7));
        });
        const leave = seconds - 0.8, ship = (t) => { const p = out(t / 1.5), go = Math.max(0, t - leave); return { x: mix(-560, 520, p) + (t - 1.5) * 9 * stage.calm + go * go * 420, y: 1270 + (1 - p) * 210 + Math.sin(t * 2) * 12 - go * go * 350, turn: -0.03 + Math.sin(t * 2 + 0.8) * 0.018 - Math.min(0.16, go * 0.2) }; };
        const wide = 830, deck = (t) => { const { x, y, turn } = ship(t), dx = (770 / 900 - 0.5) * wide, dy = (572 / 860 - 0.5) * wide * (860 / 900); return { x: x + dx * Math.cos(turn) - dy * Math.sin(turn), y: y + dx * Math.sin(turn) + dy * Math.cos(turn), turn }; };
        const body = stage.sprite(hull, wide, { lit: 1 });
        stage.actor(250, (t) => ({ ...deck(t), left: during(t, 0.8, 9) * wave(t), right: during(t, 0.8, 9) * wave(t + 0.2), hop: during(t, 1, 9, 0.1) * beat(t) * 16, happy: t > 1.4, wind: 1.3 }));
        if (all.length > split) cranes(all.slice(split));
        clouds(stage, "bank", [-300, 1480, 1900], 1.2, { look: "dawnCloud", speed: -60 }); clouds(stage, "puff", [80, 1620, 1300], 1.6, { look: "dawnCloud", speed: -190 });
        air(stage, "petals", 40); edges(stage);
        return (t) => { body.set(ship(t)); stage.move(t, { x: 20 * ease(t / seconds) }); };
      },
    };
  }

  const DAYTIMES = {
    Morning: { dusk: 0, sky: { day: ["#5d8fd6", "#f3b7b4", "#fff0c4"], horizon: 1150, sun: [250, 960, 1200] }, look: "dawnCloud", air: "petals", amount: 60 },
    Afternoon: { dusk: 0, sky: { day: ["#2473cc", "#69bdf0", "#e6f6f4"], horizon: 1300, sun: [860, 260, 900] }, look: "cloud", air: "seeds", amount: 80 },
    Evening: { dusk: 0.9, sky: { horizon: 1150, sun: [800, 960, 1200] }, look: "cloud", air: "fireflies", amount: 50 },
    "Late-Night": { dusk: 1, sky: { night: ["#0a1136", "#25306f", "#5a5a9c"], horizon: 1250, sun: [800, 560, 620, "#dfe6ff", "#dfe6ff"], stars: 1 }, look: "nightCloud", air: "fireflies", amount: 60 },
  };

  // The mascot up close, at your own time of day.
  function personality({ kicker, name, reason }, seconds) {
    const time = DAYTIMES[Object.keys(DAYTIMES).find((part) => name.includes(part)) ?? "Afternoon"], late = seconds - 1.5;
    return {
      sweep: time.dusk ? ["#5a4a8c", "#e8a7b4"] : ["#b5d8ee", "#ffffff"], words: [title(kicker, { size: 46, lines: 1, note: true }), title(name, { top: 366, size: 92, at: 0.8, hot: true }), note(reason, { top: 1146, at: 1.8 })],
      build(stage) {
        sky(stage, time.sky);
        clouds(stage, "tower", [-520, 330, 1150], 0.3, { look: time.look, speed: 9 }); clouds(stage, "bank", [-300, 640, 1700], 0.4, { look: time.look, speed: 15 });
        sea(stage, 985, 300, 0.6, { sun: time.sky.sun[0] }); land(stage, "left", [-90, 890, 620], 0.62); land(stage, "right", [640, 930, 500], 0.64);
        const ground = (x) => 1075 + ((x - 540) / 540) ** 2 * 70 + Math.sin(x * 0.011) * 10;
        stage.painted(once("close hill", () => hill(W + 200, 900, (x) => ground(clamp(x - 100, 0, W)) - 1040, { seed: 151, strokes: 2300, size: 28, from: 0.6, to: 0.1 })), [-100, 1040, W + 200, 900], 1, "grass");
        grass(stage, ground, [0, 0.12], 2400, 152, { parallax: 1, tall: 1.25 });
        stage.actor(860, (t) => {
          const sway = Math.sin((t / BEAT) * Math.PI);
          return { x: 512, y: 1112, turn: sway * 0.018, look: ease((t - 0.35) / 0.35), hop: (during(t, 0.4, 0.9, 0.08) + during(t, 3.4, 4.2, 0.1)) * beat(t) * 30, squash: beat(t) * 5 - 2, left: during(t, 3.3, 4.3), right: Math.max(during(t, 1.2, 2.5) * wave(t), during(t, 3.3, 4.3), during(t, late, 99) * wave(t)), happy: t > 3.4 && t < 4.3, wink: during(t, 2.6, 3, 0.05) > 0.5 || during(t, late + 0.2, late + 0.8, 0.05) > 0.5 };
        });
        grass(stage, ground, [0.1, 1], 6500, 153, { parallax: 1, tall: 1.25 });
        air(stage, time.air, time.amount); edges(stage);
        return (t) => stage.move(t, { dusk: time.dusk, y: 26 * (1 - ease(t / 1.5)) - 10 * ease(t / seconds) });
      },
    };
  }

  // Everything on one paper card, ready to share.
  function card({ headline, tiles, name, line, small }) {
    const LEFT = 90, TOP = 272, spot = (i) => [38 + (i % 2) * 384, 142 + Math.floor(i / 2) * 234], under = 142 + Math.ceil(tiles.length / 2) * 234 + 14, words = [title(headline, { left: 132, top: 312, size: 72, width: 744, lines: 1, at: 0.35, hot: true })];
    tiles.forEach(({ value, label }, i) => { const [x, y] = spot(i), at = 0.45 + i * 0.1; words.push(title(value, { left: LEFT + x + 24, top: TOP + y + 34, size: 92, width: 320, lines: 1, at }), title(label, { left: LEFT + x + 24, top: TOP + y + 144, size: 38, width: 320, lines: 1, at: at + 0.05 })); });
    words.push(title(name, { left: 132, top: TOP + under, size: 72, width: 744, lines: 1, at: 1.05, hot: true }), title(line, { left: 132, top: TOP + under + 98, size: 44, width: 744, lines: 1, at: 1.15 }), title(small, { left: 132, top: 1172, size: 28, width: 744, lines: 1, at: 1.25 }));
    return {
      sweep: ["#e8a27f", "#fff0d2"], words: words.map((word) => ({ ...word, ink: true, stays: true })),
      build(stage) {
        sky(stage, { horizon: 1300, sun: [830, 1180, 1300] });
        clouds(stage, "tower", [-330, 180, 1250], 0.4, { speed: 7 }); clouds(stage, "bank", [-500, 1000, 1900], 0.6, { speed: 16 });
        lanterns(stage, 90, 161, { size: [9, 30], y: [1350, 1980], start: -4, over: 5 });
        const rise = (t) => 1500 * (1 - out(t / 0.6));
        stage.actor(330, (t) => ({ x: 720, y: 322 + 150 * (1 - spring((t - 0.75) / 0.4)) + rise(t), dusk: 0.6, left: during(t, 1, 9) * 0.5, right: during(t, 1, 9) * wave(t), happy: t > 2 && t < 3, squash: 0 }));
        lanterns(stage, 10, 162, { size: [30, 56], y: [1500, 2000], start: 0.2, parallax: 1.2 });
        air(stage, "petals", 60);
        const paper = draw(828, 966, (pen, shape) => {
          shape("#fff6e2", (p) => p.roundRect(5, 5, 818, 956, 34)); pen.save(); pen.beginPath(); pen.roundRect(8, 8, 812, 950, 32); pen.clip();
          for (let i = 0; i < 300; i++) { pen.globalAlpha = 0.13; pen.strokeStyle = i % 2 ? "#c9a36a" : "#ffffff"; pen.lineWidth = 1.5; const x = (i * 97) % 820, y = (i * 61) % 960; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + 16 + (i % 7) * 4, y + ((i % 5) - 2) * 3); pen.stroke(); }
          pen.restore(); pen.globalAlpha = 1; pen.strokeStyle = "#e0704a"; pen.lineWidth = 5; pen.beginPath(); pen.roundRect(20, 20, 788, 926, 24); pen.stroke(); pen.strokeStyle = INK;
          tiles.forEach((_, i) => { const [x, y] = spot(i); shape(["#ffd9a8", "#bfe3e0", "#d9ecb0", "#f9cdd6"][i], (p) => p.roundRect(x, y, 368, 216, 24)); });
          for (const [x, turn] of [[90, -0.35], [738, 0.35]]) { pen.save(); pen.translate(x, 14); pen.rotate(turn); pen.globalAlpha = 0.85; pen.fillStyle = "#7fc4b8"; pen.fillRect(-62, -17, 124, 34); pen.fillStyle = "#b9e3d6"; for (let i = 0; i < 6; i++) pen.fillRect(-56 + i * 21, -17, 9, 34); pen.restore(); }
        });
        const sheet = stage.sprite(paper, 828, { lit: 1 });
        edges(stage, 0.8);
        return (t) => { sheet.set({ x: LEFT + 414, y: TOP + 483 + rise(t), turn: 0.12 * (1 - out(t / 0.6)) }); stage.move(t, { dusk: 0.8 }); };
      },
    };
  }

  window.ANIME_SCENES = { start, journey, tokens, models, guests, "biggest-day": biggestDay, rhythm, tools, skills, mcp, shipped, personality, card };
})();
