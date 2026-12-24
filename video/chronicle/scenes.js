// One function per scene. Each returns its words, and build(), which makes the map and everything on it.
// Times are in seconds from the start of the scene. On a map, x goes right, z comes closer, and heights are in steps.
(() => {
  const { T, clamp, mix, ease, random, noise, board, write } = window.Paint;
  const { GROUND, STEP, PAGE, shingles, gable, spire } = window.World;
  const { INK, draw, plant, scatter, out } = window.Stage;
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const CREAM = "#f6ecd2", RUST = "#8a3b22";
  const DAY = ["#8fa882", "#c8a35c", "#7e96a8"], WARM = ["#c8a35c", "#b07050", "#8fa882"], COOL = ["#7e96a8", "#8fa882", "#9a7e96"], ROSE = ["#c98d8f", "#c8a35c", "#7e96a8"], NIGHT = ["#27305c", "#5a5480", "#7e96a8"];

  const title = (text, more = {}) => ({ text, top: 300, size: 92, lines: 2, at: 0.3, ...more });
  const note = (text, more = {}) => ({ text, top: 1130, size: 54, lines: 2, at: 1.2, note: true, ...more });
  const during = (t, from, till, soft = 0.25) => ease((t - from) / soft) * (1 - ease((t - till) / soft));
  const wave = (t) => 0.72 + Math.sin(t * 13) * 0.22;
  const point = (x, y, z) => new T.Vector3(x, y, z);
  const season = (headline) => { const month = LONG.findIndex((name) => headline.includes(name)); return month < 2 || month === 11 ? "winter" : month < 5 ? "spring" : month < 8 ? "summer" : "autumn"; };

  /** Calls tile(x, z) for every square of a map. It gives back [height, kind]. */
  function terrain(broad, deep, tile) {
    const heights = [], types = [];
    for (let z = 0; z < deep; z++) { heights.push([]); types.push([]); for (let x = 0; x < broad; x++) { const [h, kind] = tile(x, z) ?? [null, "grass"]; heights[z].push(h); types[z].push(kind); } }
    return { heights, types };
  }
  const roof = (tones = ["#4e6a80", "#6f889b", "#5d6f90"]) => shingles(tones), REDS = ["#9c4f36", "#b8694a", "#8a4a2e"];
  const cloth = (pen, w, h, tail) => { pen.moveTo(8, 8); pen.lineTo(w - 8, 8); pen.lineTo(w - 8, h - 8); pen.lineTo(w / 2, h - tail); pen.lineTo(8, h - 8); pen.closePath(); };
  const sprout = (pen, x, y, s) => { pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x, y - s); pen.stroke(); for (const side of [-1, 1]) { pen.beginPath(); pen.moveTo(x, y - s * 0.9); pen.quadraticCurveTo(x + side * s * 0.75, y - s, x + side * s * 0.7, y - s * 1.9); pen.quadraticCurveTo(x + side * s * 0.05, y - s * 1.75, x, y - s * 0.9); pen.fill(); } };
  /** A paper label with a ruled edge. */
  const label = (w, h, paint, fill = CREAM) => draw(w, h, (pen, shape) => { pen.lineWidth = 4; shape(fill, (p) => p.rect(6, 6, w - 12, h - 12)); pen.globalAlpha = 0.35; pen.lineWidth = 2; pen.strokeRect(13, 13, w - 26, h - 26); pen.globalAlpha = 1; paint(pen, shape); });
  /** One stroke of watercolour, darker where it dried. */
  function washStroke(pen, x, y, w, h, tone, seed) {
    const next = random(seed), edge = [];
    for (let i = 0; i <= 12; i++) edge.push([x + (w * i) / 12, y + (next() - 0.5) * h * 0.16]);
    for (let i = 12; i >= 0; i--) edge.push([x + (w * i) / 12 + (i === 12 ? h * 0.18 : 0), y + h + (next() - 0.5) * h * 0.16]);
    pen.save(); pen.beginPath(); edge.forEach(([a, b], i) => pen[i ? "lineTo" : "moveTo"](a, b)); pen.closePath(); pen.fillStyle = tone; pen.globalAlpha = 0.42; pen.fill(); pen.strokeStyle = tone; pen.lineWidth = 3; pen.globalAlpha = 0.5; pen.stroke(); pen.restore();
  }

  /** Big figures that drop onto the page one by one. */
  function numeral(stage, digits, { y, size = 330, at = 1, night }) {
    const wide = [...digits].map((c) => window.Paint.textWidth(c, size)), fit = Math.min(1, 760 / wide.reduce((a, b) => a + b, 0));
    let left = 120;
    [...digits].forEach((char, i) => {
      const [canvas, pen] = board(420, 460), [face, brush] = board(420, 460), tone = brush.createLinearGradient(0, 110, 0, 350);
      write(pen, char, { x: 210, y: 350, size: 330, align: "middle", fill: "#fff", edge: night ? "#2a1c2e" : "#f8efd8", thick: 0.105 }); write(brush, char, { x: 210, y: 350, size: 330, align: "middle", fill: "#fff" });
      (night ? ["#fff7dc", "#f4cf7a", "#d98f45"] : ["#b5583a", "#8a3b22", "#5f2a1c"]).forEach((c, k) => tone.addColorStop(k / 2, c));
      brush.globalCompositeOperation = "source-in"; brush.fillStyle = tone; brush.fillRect(0, 0, 420, 460); pen.drawImage(face, 0, 0);
      const x = left + (wide[i] * fit) / 2, start = at + i * Math.min(0.17, 0.8 / digits.length), body = stage.sprite(canvas, (420 * size * fit) / 330, { x, y, at: start, rise: 0, order: 2 });
      left += wide[i] * fit;
      stage.each((t) => { const p = clamp((t - start) / 0.5); body.y = y - Math.abs(Math.cos(p * Math.PI * 1.5)) * (1 - p) * 54; body.grow = 1 + 0.4 * (1 - clamp((t - start) / 0.14)); });
    });
  }

  function hopper(stage, wide, path, { from, pace, pose }) {
    stage.hero(wide, (t) => {
      const p = clamp((t - from) / pace, 0, path.length - 1), i = Math.min(path.length - 2, Math.floor(p)), f = p - i, moving = p > 0 && p < path.length - 1;
      const at = path.length < 2 ? path[0].clone() : path[i].clone().lerp(path[i + 1], ease(f * 1.15));
      return { at, lift: moving ? Math.sin(Math.PI * clamp(f * 1.15)) * 0.36 : 0, show: ease((t - from + 0.5) / 0.2), look: moving || p === 0 ? 0.72 : 1, wind: moving ? 1.4 : 0.8, ...pose(t - from - pace * (path.length - 1), moving) };
    });
  }

  /** The home village: a farmhouse, a field and a brook. */
  function village(stage, when, view, walkFrom) {
    const rows = "5554433202 5554433202 5554332202 4444322002 4433322022 3332222222 3322210011 2222110111 2211100111 2111101111".split(" "), paint = "gggpggggwg gggppgggwg gggppgggwg ggggpggwwg gccgppgwgg gccggppbpp gccgggwwgg ggggggwggg gggggwwggg gggggwgggg".split(" ");
    const kinds = { g: GROUND[when], p: "path", w: "water", b: "wood", c: when === "winter" ? "snow" : "crop" }, { heights, types } = terrain(10, 10, (x, z) => [Number(rows[z][x]), kinds[paint[z][x]]]);
    const walk = [[9, 5], [8, 5], [7, 5], [6, 5], [5, 5], [5, 4], [4, 4]], base = 5 * STEP;
    const world = stage.map({ heights, types, marks: walkFrom ? walk : [], markFrom: walkFrom - 0.35, markTill: walkFrom + 1.4, boxes: [{ x: -4.7, y: base, z: -4.6, w: 2.3, h: 1.15, d: 1.9, top: "wood", side: "plaster" }, { x: -3.0, y: base + 1.2, z: -4.2, w: 0.42, h: 1.35, d: 0.42, top: "stone", side: "brick" }], casters: [[-0.5, -4.4, 1, 3.4], [2.5, -3.5, 1.1, 3.4], [-4.4, 3.5, 1.1, 3.2], [3.4, 3.4, 1.1, 2.8]] }, view);
    world.solid(gable(-4.7, -2.4, -4.6, -2.7, base + 1.15, 1.05), roof(when === "winter" ? ["#d5dcdc", "#e4e6e0", "#c3ccd2"] : REDS));
    plant(world, when, [[4, 0, 2.7], [7, 1, 2.9], [0, 8, 2.7], [8, 8, 2.9], [2, 9, 2.1]]);
    scatter(world, types, when, 74, 17, (x, z) => x > 2 || z > 2);
    if (when !== "winter") { const wheat = draw(120, 130, (pen) => { for (const [tone, w] of [["#7d5a2c", 7], ["#dcbd68", 5]]) for (let i = 0; i < 9; i++) { const x = 16 + i * 11, lean = (i - 4) * 3; pen.strokeStyle = tone; pen.lineWidth = w; pen.beginPath(); pen.moveTo(x, 128); pen.lineTo(x + lean, 40); pen.stroke(); pen.lineWidth = w * 2.3; pen.beginPath(); pen.moveTo(x + lean, 44); pen.lineTo(x + lean * 1.3, 14); pen.stroke(); } }); for (const x of [1, 2]) for (const z of [4, 5, 6]) for (const d of [-0.28, 0.1, 0.42]) { const s = world.spot(x, z); world.card(wheat, [s.x, s.y, s.z + d - 0.05], 1, { sway: 0.05, late: 0.95 }); } }
    return walk.map(([x, z]) => world.spot(x, z));
  }

  function start({ headline }) {
    const when = season(headline);
    return {
      washes: DAY, words: [title(headline, { at: 0.35 })],
      build(stage) {
        const path = village(stage, when, { turn: [12, 58], zoom: [66, 72], x: 520, y: 1090, rise: 0.95 }, 1.1);
        hopper(stage, 3.1, path, { from: 1.1, pace: 0.17, pose: (t) => ({ right: during(t, 0.05, 9), left: during(t, 0.05, 9) * 0.4, happy: t > 0.2 }) });
        stage.drift({ spring: ["#e5b9b0", "#f6dfd0"], summer: ["#a9b878", "#d2d49a"], autumn: ["#d6964f", "#b5653c"], winter: ["#f4f1e6", "#d6dbdb"] }[when], 18);
      },
    };
  }

  function journey({ months, biggest, activeDays, headlineFor, caption }) {
    const across = months.length < 4 ? months.length : months.length === 4 ? 2 : months.length < 10 ? 3 : 4, rows = Math.ceil(months.length / across), most = Math.max(...months.map((m) => m.days));
    return {
      washes: WARM, words: [title(headlineFor(activeDays), { lines: 1 }), note(caption, { top: 400, at: 1.5, lines: 1 })],
      build(stage) {
        const B = across === 4 ? 12 : 11, D = 14, places = months.map((_, i) => { const row = Math.floor(i / across), k = i % across, col = row % 2 ? across - 1 - k : k; return [Math.floor(((col + 0.5) / across) * B), Math.floor(((row + 0.62) / rows) * D)]; });
        const road = [places[0]];
        for (const [x, z] of places.slice(1)) { let [a, b] = road.at(-1); while (a !== x) road.push([(a += Math.sign(x - a)), b]); while (b !== z) road.push([a, (b += Math.sign(z - b))]); }
        const onRoad = new Set(road.map(String)), towers = new Set(places.map(([x, z]) => `${x},${z - 1}`));
        const { heights, types } = terrain(B, D, (x, z) => { if (onRoad.has(`${x},${z}`)) return [2, "path"]; if (towers.has(`${x},${z}`)) return [2, "stone"]; const h = noise(x * 0.55 + 3, z * 0.55); return h < 0.3 ? [1, "water"] : [h > 0.66 ? 3 : 2, "grass"]; });
        const world = stage.map({ heights, types, boxes: months.map(({ days }, i) => { const [x, z] = places[i], wide = 0.96; return { x: x + 0.5 - B / 2 - wide / 2, y: 2 * STEP, z: z - 0.5 - D / 2 - wide / 2, w: wide, h: 0.35 + 1.75 * (days / most), d: wide, top: "stone", side: i === biggest ? "gold" : "brick", late: 0.55 + i * 0.05 }; }) }, { turn: [-1, 6], zoom: across === 4 ? [64, 67] : [70, 73], el: 42, y: 950, x: 512 });
        const red = roof(REDS), blue = roof();
        months.forEach(({ label: name, days }, i) => {
          const [x, z] = places[i], h = 0.35 + 1.75 * (days / most), best = i === biggest;
          world.solid(spire(x + 0.5 - B / 2, z - 0.5 - D / 2, 2 * STEP + h, 0.92, best ? 0.95 : 0.7), best ? red : blue, { late: 0.6 + i * 0.05 });
          stage.sprite(label(250, 84, (pen) => { write(pen, name, { x: 26, y: 58, size: 50, width: 116, fill: best ? RUST : INK }); write(pen, String(days), { x: 224, y: 58, size: 54, width: 74, align: "right", fill: best ? RUST : "#5c4630" }); }, best ? "#f3dc93" : CREAM), across === 4 ? 176 : 206, { follow: point(x + 0.5 - B / 2, 2 * STEP, z + 1 - D / 2), y: 22, at: 0.75 + i * 0.07 });
        });
        const near = (x, z) => [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0]].some(([a, b]) => onRoad.has(`${x + a},${z + b}`) || towers.has(`${x + a},${z + b}`)), next = random(5), trees = [];
        for (let i = 0; i < 60 && trees.length < 9; i++) { const x = Math.floor(next() * B), z = Math.floor(next() * D); if (types[z][x] === "grass" && !near(x, z)) trees.push([x, z, 1.5]); }
        plant(world, "summer", trees); scatter(world, types, "summer", 60, 9);
        const till = road.findIndex((p) => String(p) === String(places[biggest])), path = road.slice(0, till + 1).map(([x, z]) => world.spot(x, z));
        hopper(stage, 1.9, path, { from: 0.9, pace: Math.min(0.2, 1.7 / Math.max(1, till)), pose: (t) => ({ prop: "flag", right: 0.5 + during(t, 0, 9) * 0.5, happy: t > 0.1 }) });
      },
    };
  }

  /** A courtyard with a dais in the middle, open towards the reader. */
  function castle(stage, view) {
    const rows = "99666699 99333399 63333334 63344333 63344332 63333322 99322221 99221111".split(" "), paint = "ssssssss ssssssss ssddddss ssddddss ssddddsg ssddddgg sssppggg ssgpgggg".split(" "), kinds = { s: "stone", d: "dais", p: "path", g: "grass" }, S = STEP, boxes = [];
    const { heights, types } = terrain(8, 8, (x, z) => [Number(rows[z][x]), kinds[paint[z][x]]]);
    const tower = (x, z, high) => { boxes.push({ x: x + 0.1, y: 9 * S, z: z + 0.1, w: 1.8, h: high, d: 1.8, top: "stone", side: "brick" }); for (const [a, b] of [[0, 0], [0.75, 0], [1.5, 0], [0, 0.75], [1.5, 0.75], [0, 1.5], [0.75, 1.5], [1.5, 1.5]]) boxes.push({ x: x + a - 0.02, y: 9 * S + high, z: z + b - 0.02, w: 0.52, h: 0.36, d: 0.52, top: "stone", side: "brick" }); };
    tower(-4, -4, 0.35); tower(2, -4, 0.1); tower(-4, 2, 0.05);
    for (let i = 0; i < 4; i++) { boxes.push({ x: -1.85 + i, y: 6 * S, z: -3.95, w: 0.6, h: 0.36, d: 0.5, top: "stone", side: "brick" }); boxes.push({ x: -3.95, y: 6 * S, z: -1.85 + i, w: 0.5, h: 0.36, d: 0.6, top: "stone", side: "brick" }); }
    const world = stage.map({ heights, types, boxes, casters: [[3.5, 0.6, 1, 2.6]], sun: [-0.45, 0.8, 0.55] }, view);
    world.solid(spire(-3, -3, 9 * S + 0.35, 1.75, 1.25), roof());
    const flag = draw(150, 330, (pen, shape) => { pen.lineWidth = 7; shape("#a8472f", (p) => cloth(p, 150, 330, 62)); pen.strokeStyle = "#e2c070"; pen.lineWidth = 5; pen.strokeRect(27, 24, 96, 210); pen.fillStyle = "#f0dca4"; pen.strokeStyle = INK; pen.lineWidth = 7; sprout(pen, 75, 190, 60); });
    for (const [x, z, turned] of [[0, -2.985, false], [-2.985, 0, true]]) { const g = new T.PlaneGeometry(0.8, 1.75); if (turned) g.rotateY(Math.PI / 2); world.solid(g.translate(x, 1.7, z), flag); }
    plant(world, "summer", [[7, 4, 2.3]]);
    return world;
  }

  function runeRing() {
    const [canvas, pen] = board(1024, 1024), next = random(4);
    pen.translate(512, 512); pen.strokeStyle = pen.fillStyle = "#fff"; pen.lineCap = pen.lineJoin = "round";
    for (const [r, w] of [[492, 9], [468, 4], [372, 6], [180, 6]]) { pen.lineWidth = w; pen.beginPath(); pen.arc(0, 0, r, 0, 7); pen.stroke(); }
    pen.lineWidth = 5; for (const spin of [0, Math.PI / 4]) { pen.save(); pen.rotate(spin); pen.strokeRect(-263, -263, 526, 526); pen.restore(); }
    pen.lineWidth = 8; for (let i = 0; i < 24; i++) { pen.save(); pen.rotate((i / 24) * Math.PI * 2); pen.translate(0, -420); pen.beginPath(); pen.moveTo(-14, 26); for (let k = 0; k < 4; k++) pen.lineTo(Math.round(next() * 2 - 1) * 15, 13 - k * 13); pen.moveTo(-16, 0); pen.lineTo(16, next() < 0.5 ? 0 : -12); pen.stroke(); pen.restore(); }
    pen.lineWidth = 9; sprout(pen, 0, 110, 90);
    return canvas;
  }
  /** A circle of light on the ground that draws itself outwards. */
  function circle(stage, at, wide, power) {
    const u = { map: { value: new T.CanvasTexture(runeRing()) }, spin: { value: 0 }, power: { value: 0 } };
    const ring = new T.Mesh(new T.PlaneGeometry(wide, wide).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: u, vertexShader: "varying vec2 v; void main() { v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D map; uniform float spin, power; varying vec2 v; vec2 turn(vec2 p, float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)) * p; } void main() { float r = length(v), a = texture2D(map, turn(v, r > 0.37 ? spin : -spin * 1.6) + 0.5).a; float shown = step(r * 2.0, power * 1.05); gl_FragColor = vec4((vec3(1.0, 0.82, 0.42) * a * 0.9 + vec3(1.0, 0.6, 0.22) * 0.14 * smoothstep(0.5, 0.0, r)) * shown, 1.0); }" }));
    ring.position.copy(at); ring.position.y += 0.03; ring.renderOrder = 1; stage.world.scene.add(ring);
    stage.each((t, leave) => { u.spin.value = t * 0.7; u.power.value = power(t) * (1 - leave); });
  }

  function tokens({ headline, digits, unit, caption }) {
    return {
      night: true, washes: NIGHT, words: [title(headline), ...(unit ? [title(unit, { top: 640, lines: 1, at: 1.7 })] : []), note(caption, { top: unit ? 752 : 660, at: 2.1 })],
      build(stage) {
        const world = castle(stage, { turn: [24, 60], zoom: [78, 83], y: 1420, x: 520 }), floor = 4 * STEP, cast = (t) => ease((t - 1.1) / 0.5), glow = (t) => cast(t) * (0.85 + 0.15 * Math.sin(t * 7));
        world.shared.lamp.value.set(0, floor + 0.8, 0);
        circle(stage, point(0, floor, 0), 4.6, cast); stage.motes({ at: point(0, floor, 0), count: 210, power: cast }); stage.beam({ at: point(0, floor, 0), power: glow });
        stage.each((t) => { world.shared.glow.value = glow(t); });
        stage.hero(3.7, (t) => ({ at: point(0, floor, 0), lift: cast(t) * (0.34 + Math.sin(t * 2.4) * 0.07), left: cast(t), right: cast(t), happy: t > 2 && t % 2.4 < 1.7, wind: 1 + cast(t) * 0.5, lit: 0.3 + cast(t) * 0.42 }), { late: 0.55 });
        numeral(stage, digits, { y: 510, at: 0.9, night: true });
      },
    };
  }

  /** A hillside of up to three terraces, with room in front. Returns the place for each item. */
  function terraces(count, view, stage, { when = "summer", kind = GROUND[when], apart = 5 } = {}) {
    const columns = count > 3 ? 2 : 1, rows = Math.ceil(count / columns), B = 11, D = 13, deep = 3;
    const back = 3 - rows, { heights, types } = terrain(B, D, (x, z) => {
      const row = Math.min(3, Math.floor(z / deep)), h = 2 + (3 - row) * 3, edge = noise(x * 0.8 + 4, z * 0.8);
      return row === 3 ? [z > 11 && edge > 0.55 ? 1 : 2, kind] : [h - (x === 0 || x === B - 1 ? (edge > 0.5 ? 2 : 1) : 0), z % deep === 2 && x === 5 ? "path" : x === 5 ? "path" : kind];
    });
    const world = stage.map({ heights, types }, view);
    const spots = Array.from({ length: count }, (_, i) => { const row = Math.floor(i / columns), alone = columns === 2 && i === count - 1 && count % 2; return world.spot(columns === 1 ? 5 : alone ? 5 : i % 2 ? 5 + apart / 2 : 5 - apart / 2, (row + back) * deep + 1); });
    return { world, types, spots };
  }

  function models({ headline, blocks }) {
    const most = Math.max(...blocks.map((b) => b.days));
    return {
      washes: DAY, words: [title(headline, { lines: 1 })],
      build(stage) {
        const { world, types, spots } = terraces(blocks.length, { turn: [-9, 9], zoom: [72, 76], y: 1170, x: 505 }, stage);
        const tones = [["#7793a6", "#486479"], ["#b56a4c", "#84442f"], ["#8ba37c", "#5c7552"], ["#cfa650", "#9a7430"], ["#9a7e96", "#6d5470"], ["#8d97a8", "#5c6678"]], single = blocks.length < 4;
        blocks.forEach(({ name, label: days, days: n }, i) => {
          const [tone, deep] = tones[i % 6], at = spots[i], best = n === most, wide = single ? 470 : 366;
          world.solid(new T.BoxGeometry(0.1, 2.5, 0.1).toNonIndexed().translate(at.x, at.y + 1.25, at.z), draw(16, 16, (pen) => { pen.fillStyle = "#8a6a48"; pen.fillRect(0, 0, 16, 16); }), { late: 0.5 + i * 0.06 });
          const flag = stage.sprite(draw(732, 330, (pen, shape) => {
            pen.lineWidth = 7; shape("#8a6a48", (p) => p.roundRect(20, 8, 692, 20, 9));
            pen.save(); pen.translate(30, 18); shape(tone, (p) => { p.moveTo(6, 6); p.lineTo(666, 6); p.lineTo(666, 296); p.lineTo(500, 262); p.lineTo(336, 298); p.lineTo(172, 262); p.lineTo(6, 296); p.closePath(); });
            pen.save(); pen.globalAlpha = 0.4; pen.fillStyle = deep; pen.beginPath(); pen.moveTo(560, 10); pen.quadraticCurveTo(620, 130, 590, 278); pen.lineTo(663, 292); pen.lineTo(663, 10); pen.fill(); pen.restore();
            pen.lineWidth = 4; shape(CREAM, (p) => p.rect(26, 46, 620, 178)); if (best) { pen.strokeStyle = "#c8a35c"; pen.lineWidth = 9; pen.strokeRect(26, 46, 620, 178); pen.strokeStyle = INK; }
            write(pen, name, { x: 336, y: 128, size: 92, width: 580, align: "middle" }); write(pen, days, { x: 336, y: 200, size: 64, width: 570, align: "middle", fill: RUST }); pen.restore();
            if (best) { pen.lineWidth = 6; shape("#d9ac4c", (p) => { p.moveTo(320, 44); p.lineTo(310, 4); p.lineTo(340, 24); p.lineTo(366, 0); p.lineTo(392, 24); p.lineTo(422, 4); p.lineTo(412, 44); p.closePath(); }); }
          }), wide, { follow: at.clone().setY(at.y + 2.3), y: 50, at: 0.6 + i * 0.16, rise: -26 });
          stage.each((t) => { flag.body.rotation.z = Math.sin(t * 1.9 + i * 1.3) * 0.012; });
        });
        plant(world, "summer", [[0, 10, 2.2], [10, 10, 2.4], [1, 12, 1.9]]); scatter(world, types, "summer", 70, 3);
        stage.hero(3.2, (t) => ({ at: world.spot(5, 11), prop: "flag", right: during(t, 0.9, 99) * wave(t * 0.6), left: during(t, 1.6, 2.6), happy: t > 1.4 }), { late: 0.6 });
      },
    };
  }

  function guests({ headline, badges, caption }) {
    return {
      night: true, washes: NIGHT, words: [title(headline, { lines: 1 }), note(caption, { top: 400, at: 1.3 })],
      build(stage) {
        const { world, types, spots } = terraces(badges.length, { turn: [9, -7], zoom: [72, 75], y: 1150, x: 505 }, stage, { apart: 4.8 }), fire = world.spot(5, 11);
        world.shared.lamp.value.set(0, 2.6, 1.5);
        badges.forEach(({ name, label: days }, i) => {
          const at = spots[i], body = world.card(window.drawVisitor(i), [at.x, at.y, at.z], 1.28, { late: 0.35 + i * 0.05, lit: 0.45 }), y = at.y;
          stage.each((t) => { body.u.at.value.y = y + Math.max(0, Math.sin(t * 5 + i * 1.7)) * 0.1 * ease((t - 1) / 0.3); });
          const tight = window.Paint.textWidth(name, 62) > 470;
          stage.sprite(tight ? label(620, 156, (pen) => { write(pen, name, { x: 30, y: 74, size: 62, width: 562 }); write(pen, days, { x: 30, y: 128, size: 46, width: 400, fill: RUST }); }) : label(620, 112, (pen) => { const long = write(pen, days, { x: 592, y: 74, size: 52, width: 170, align: "right", fill: RUST }); write(pen, name, { x: 30, y: 76, size: 62, width: 532 - long }); }), badges.length > 3 ? 346 : 440, { follow: at.clone().setZ(at.z + 0.55), y: 16, at: 0.55 + i * 0.09 });
        });
        for (const [x, z, tones] of [[1.7, 11.2, ["#c8a35c", "#dcbd68", "#b08a48"]], [8.4, 11.2, ["#7e96a8", "#93a9b8", "#6b8395"]]]) world.solid(gable(-1, 1, -0.95, 0.95, 0.05, 1.7, 0.08).rotateY(Math.PI / 2 + (x < 5 ? 0.35 : -0.35)).translate(x - 5.5, 2 * STEP, z - 6.5), roof(tones));
        const [flame, pen] = board(140, 190), fireCard = world.card(flame, [fire.x, fire.y - 0.05, fire.z + 0.7], 1.15, { late: 0.5, lit: 1 });
        stage.each((t) => {
          world.shared.glow.value = clamp((t - 0.5) / 0.5) * (0.85 + 0.1 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23));
          pen.clearRect(0, 0, 140, 190); pen.lineJoin = pen.lineCap = "round"; pen.strokeStyle = INK; pen.lineWidth = 16; for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(70 - s * 46, 182); pen.lineTo(70 + s * 40, 160); pen.stroke(); } pen.strokeStyle = "#8a5a3a"; pen.lineWidth = 9; for (const s of [-1, 1]) { pen.beginPath(); pen.moveTo(70 - s * 46, 182); pen.lineTo(70 + s * 40, 160); pen.stroke(); }
          for (const [tone, s, k] of [["#c4532c", 1, 0], ["#eb9a3e", 0.7, 1], ["#fbe3a0", 0.4, 2]]) { const lean = Math.sin(t * 11 + k) * 12 * s, tall = (130 + Math.sin(t * 17 + k * 2) * 14) * s; pen.beginPath(); pen.moveTo(70 - 44 * s, 150); pen.quadraticCurveTo(70 - 40 * s, 150 - tall * 0.5, 70 + lean, 164 - tall); pen.quadraticCurveTo(70 + 44 * s, 150 - tall * 0.4, 70 + 44 * s, 150); pen.quadraticCurveTo(70, 176, 70 - 44 * s, 150); pen.fillStyle = tone; pen.fill(); if (!k) { pen.strokeStyle = INK; pen.lineWidth = 4; pen.stroke(); } }
          fireCard.map.needsUpdate = true;
        });
        stage.motes({ at: point(fire.x, fire.y + 0.4, fire.z + 0.7), count: 40, wide: 0.7, high: 3.2, power: (t) => clamp((t - 0.6) / 0.4), tint: ["#ff8a3c", "#ffd98a"], size: 0.8 });
        plant(world, "summer", [[0, 9, 2.2], [10, 9, 2.4]]); scatter(world, types, "summer", 40, 3);
        stage.hero(2.6, (t) => ({ at: world.spot(3.3, 11), prop: null, hat: "cap", right: during(t, 0.9, 3) * wave(t), happy: t > 0.9 }), { late: 0.5 });
      },
    };
  }

  function biggestDay({ headline, digits, unit, caption, squares }) {
    return {
      washes: WARM, words: [title(headline, { lines: 1 }), title(unit, { top: 640, size: 80, lines: 1, at: 1 }), note(caption, { top: 745, at: 1.35, lines: 2 })],
      build(stage) {
        const { before, days, isMarked } = squares, rows = Math.ceil((before + days) / 7), B = 9, D = rows + 2, all = isMarked(1) && isMarked(days), day = (x, z) => { const d = (z - 1) * 7 + (x - 1) - before + 1; return x > 0 && x < 8 && z > 0 && z <= rows && d > 0 && d <= days ? d : 0; };
        let mark = [4, 1];
        const { heights, types } = terrain(B, D, (x, z) => { const d = day(x, z); if (!d) return [2, x === 0 || z === 0 || x === B - 1 || z === D - 1 ? "grass" : "path"]; if (isMarked(d)) { mark = [x, z]; return [all ? 3 + (d / days) * 3 : 8, "gold"]; } return [3, (x + z) % 2 ? "stone" : "plaster"]; });
        const marks = []; for (let d = 1; d <= days; d++) { const k = d + before - 1; marks.push([1 + (k % 7), 1 + Math.floor(k / 7)]); }
        const world = stage.map({ heights, types, marks: all ? [] : marks, markFrom: 0.7, markTill: 1.9 }, { turn: [14, 40], zoom: [84, 90], y: 1330 });
        plant(world, "autumn", [[0, 0, 2.2], [8, 0, 2], [0, D - 1, 1.8]]); scatter(world, types, "summer", 40, 21);
        const at = world.spot(...mark);
        stage.hero(2.7, (t) => ({ at, show: ease((t - 0.75) / 0.2), lift: Math.max(0, Math.sin((t - 0.8) * 6)) * during(t, 0.8, 2.4) * 0.35, right: during(t, 0.9, 99), left: during(t, 0.9, 99) * 0.5, happy: t > 1 }));
        numeral(stage, digits, { y: 510, at: 0.6 });
        stage.drift(["#d6964f", "#eccb84", "#b5653c"], 16, 860);
      },
    };
  }

  function rhythm({ headline, caption, center, bars, marked, top, bottom }) {
    return {
      washes: COOL, words: [title(headline, { lines: 1 }), note(caption, { top: 400, at: 1.5 })],
      build(stage) {
        const B = 11, D = 15, middle = -2, most = Math.max(...bars), R = 4.1, wide = bars.length > 12 ? 0.68 : 1;
        const { heights, types } = terrain(B, D, (x, z) => { const r = Math.hypot(x + 0.5 - B / 2, z + 0.5 - D / 2 - middle); return r < 2.2 ? [3, "dais"] : r < 3.4 ? [2, "path"] : r < 5.1 ? [2, "stone"] : x === 5 && z > 9 ? [1, "path"] : [1, "grass"]; });
        const boxes = bars.map((value, i) => { const a = (i / bars.length) * Math.PI * 2, on = marked.includes(i); return { x: Math.sin(a) * R - wide / 2, y: 2 * STEP, z: middle - Math.cos(a) * R - wide / 2, w: wide, h: 0.12 + 2.9 * (value / most), d: wide, top: on ? "gold" : "stone", side: on ? "gold" : "brick", late: 0.4 + (i / bars.length) * 0.7 }; });
        const world = stage.map({ heights, types, boxes }, { turn: [-14, 5], zoom: [82, 86], el: 50, y: 1030, x: 505, rise: 1.4 });
        stage.sprite(draw(300, 300, (pen, shape) => { pen.lineWidth = 6; shape("#e8d5a6", (p) => p.arc(150, 150, 138, 0, 7)); pen.lineWidth = 2.5; for (const r of [126, 104]) { pen.beginPath(); pen.arc(150, 150, r, 0, 7); pen.stroke(); } for (let i = 0; i < 24; i++) { pen.save(); pen.translate(150, 150); pen.rotate((i / 24) * 6.2832); pen.beginPath(); pen.moveTo(0, -124); pen.lineTo(0, i % 6 ? -114 : -106); pen.stroke(); pen.restore(); } write(pen, center, { x: 150, y: 174, size: 80, width: 188, align: "middle", fill: RUST }); }), 236, { follow: point(0, 3 * STEP, middle), at: 0.7 });
        for (const [text, z, dy] of [[top, middle - 5.1, -44], [bottom, middle + 5.1, 6]]) stage.sprite(label(300, 80, (pen) => write(pen, text, { x: 150, y: 54, size: 46, width: 256, align: "middle" })), 214, { follow: point(0, STEP, z), y: dy, at: 0.8 });
        plant(world, "summer", [[0, 2, 1.7], [10, 2, 1.8], [0, 12, 2.3], [10, 11, 2.4], [9, 14, 1.9]]); scatter(world, types, "summer", 70, 12);
        stage.hero(3, (t) => ({ at: world.spot(5, 12.4), prop: "glass", look: 1 - 0.75 * during(t, 0.2, 1.5), right: during(t, 0.4, 1.5) + during(t, 1.7, 99) * wave(t), happy: t > 1.9 }), { late: 0.6 });
      },
    };
  }

  function tools({ headline, caption, lanes }) {
    return {
      washes: ROSE, words: [title(headline, { lines: 1 }), note(caption, { top: 400, at: 1.5, lines: 1 })],
      build(stage) {
        const B = 13, D = 8, most = lanes[0].uses, pitch = lanes.length > 3 ? 2.15 : 2.9, wide = 1.3, sides = ["gold", "blue", "sage", "rust", "brick"];
        const { heights, types } = terrain(B, D, (x, z) => (z === 4 || z === 5 ? [2, "path"] : z < 4 ? [2, x === 0 || x === B - 1 ? "grass" : "stone"] : [noise(x * 0.7, z) > 0.6 ? 1 : 2, "grass"]));
        const towers = lanes.map(({ uses }, i) => ({ x: (i - (lanes.length - 1) / 2) * pitch, h: 0.7 + 4.5 * (uses / most) }));
        const boxes = towers.flatMap(({ x, h }, i) => [{ x: x - wide / 2, y: 2 * STEP, z: -1.6 - wide / 2, w: wide, h, d: wide, top: "stone", side: sides[i], late: 0.3 + i * 0.08 }, ...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => ({ x: x - wide / 2 - 0.06 + a * (wide - 0.3), y: 2 * STEP + h, z: -1.6 - wide / 2 - 0.06 + b * (wide - 0.3), w: 0.42, h: 0.28, d: 0.42, top: "stone", side: sides[i], late: 0.6 + i * 0.08 }))]);
        const world = stage.map({ heights, types, boxes }, { turn: [3, 13], zoom: [68, 71], y: 1230, x: 505, el: 28 }), room = pitch * 71 * 0.95;
        lanes.forEach(({ name, label: uses }, i) => {
          const { x, h } = towers[i], best = !i;
          stage.sprite(label(236, 84, (pen) => write(pen, name, { x: 118, y: 57, size: 58, width: 204, align: "middle" })), Math.min(250, room), { follow: point(x, 2 * STEP, 0.3), y: 34, at: 0.7 + i * 0.08 });
          stage.sprite(draw(260, 100, (pen) => write(pen, uses, { x: 130, y: 72, size: 78, width: 226, align: "middle", fill: best ? RUST : INK, edge: "#f8efd8", thick: 0.2 })), Math.min(220, room * 0.92), { follow: point(x, 2 * STEP + h + 0.3, -1.6), y: best ? -112 : -34, at: 0.95 + i * 0.08 });
        });
        plant(world, "spring", [[0, 1, 2.2], [12, 1, 2.2], [0, 7, 2.2], [12, 7, 2.4]]); scatter(world, types, "spring", 60, 31);
        const at = point(towers[0].x, 2 * STEP + towers[0].h, -1.6);
        stage.hero(2.1, (t) => ({ at, show: ease((t - 0.95) / 0.2), lift: Math.max(0, Math.sin((t - 1) * 6)) * during(t, 1, 2.6) * 0.3, prop: "hammer", right: during(t, 1.1, 99) * (0.85 + 0.15 * Math.sin(t * 8)), left: during(t, 1.1, 99) * 0.6, happy: t > 1.2 }));
      },
    };
  }

  function skills({ headline, note: small, strips }) {
    const pitch = Math.min(72, 560 / strips.length + 14), tall = strips.length * pitch + 78, most = strips[0].uses, top = 476;
    return {
      washes: DAY, words: [title(headline, { size: 84, lines: 1 }), note(small, { top: 398, size: 44, lines: 1, at: 0.5 })],
      build(stage) {
        const w = 820, h = Math.round(tall), tones = ["#b07050", "#c8a35c", "#8fa882", "#7e96a8", "#9a7e96"];
        const paper = draw(w * 2, h * 2, (pen, shape) => {
          pen.scale(2, 2); pen.lineWidth = 4; const next = random(6);
          shape("#f8f0db", (p) => { p.moveTo(26, 8); p.lineTo(w - 26, 8); for (let y = 8; y <= h - 14; y += 18) p.lineTo(w - 26 + (next() - 0.5) * 7, y); p.lineTo(26, h - 14); for (let y = h - 14; y >= 8; y -= 18) p.lineTo(26 + (next() - 0.5) * 7, y); p.closePath(); });
          strips.forEach(({ rank, name, uses, label: count }, i) => {
            const y = 34 + i * pitch, size = Math.min(56, pitch * 0.72), base = y + pitch * 0.68;
            washStroke(pen, 104, y + pitch * 0.14, Math.max(50, 590 * (uses / most)), pitch * 0.68, tones[i % 5], i + 3);
            write(pen, String(rank), { x: 82, y: base, size, align: "right", fill: i ? "#5c4630" : RUST }); write(pen, name, { x: 118, y: base, size, width: 520 }); write(pen, count, { x: w - 58, y: base, size, width: 110, align: "right", fill: RUST });
          });
        });
        const list = stage.scroll(paper, w, { x: 94, y: top, long: 1.5 }), rod = draw(900, 60, (pen, shape) => { shape("#a4754b", (p) => p.roundRect(40, 14, 820, 32, 14)); shape("#c8a35c", (p) => p.roundRect(8, 6, 40, 48, 12)); shape("#c8a35c", (p) => p.roundRect(852, 6, 40, 48, 12)); });
        stage.sprite(rod, 890, { x: 504, y: top + 6, at: 0.2, order: 2 }); const lower = stage.sprite(rod, 890, { x: 504, y: top, at: 0.2, order: 2, rise: 0 });
        stage.each(() => { lower.y = top + 6 + (list.tall - 14) * Math.min(1, list.shown.value); });

        // A study: two walls of books, a rug and a table.
        const B = 9, D = 6, { heights, types } = terrain(B, D, (x, z) => [2, x > 2 && x < 6 && z > 1 && z < 5 ? "rust" : "wood"]), next = random(8), F = 2 * STEP, boxes = [];
        const shelf = (x, z, turned) => { for (let k = 0; k < 4; k++) { boxes.push(turned ? { x, y: F + k * 0.62, z, w: 0.5, h: 0.09, d: 1.9, top: "wood", side: "wood" } : { x, y: F + k * 0.62, z, w: 1.9, h: 0.09, d: 0.5, top: "wood", side: "wood" }); if (k === 3) break; for (let s = 0.06; s < 1.72; ) { const thick = 0.12 + next() * 0.12, high = 0.3 + next() * 0.18, tone = ["rust", "sage", "blue", "gold", "plaster"][Math.floor(next() * 5)]; boxes.push(turned ? { x: x + 0.05, y: F + k * 0.62 + 0.09, z: z + s, w: 0.36, h: high, d: thick, top: "plaster", side: tone === "plaster" ? "earth" : tone } : { x: x + s, y: F + k * 0.62 + 0.09, z: z + 0.05, w: thick, h: high, d: 0.36, top: "plaster", side: tone === "plaster" ? "earth" : tone }); s += thick + 0.015; } } };
        shelf(-4.3, -2.9, false); shelf(-2.2, -2.9, false); shelf(0.3, -2.9, false); shelf(2.4, -2.9, false);
        boxes.push({ x: 1.9, y: F, z: 0.1, w: 1.5, h: 0.7, d: 1.1, top: "wood", side: "wood" }, { x: 2.1, y: F + 0.7, z: 0.3, w: 0.6, h: 0.16, d: 0.44, top: "plaster", side: "blue" }, { x: 2.16, y: F + 0.86, z: 0.34, w: 0.5, h: 0.14, d: 0.4, top: "plaster", side: "rust" });
        const y = Math.max(1440, top + tall + 260), world = stage.map({ heights, types, boxes }, { turn: [-16, 12], zoom: [86, 90], y, x: 505 });
        stage.hero(3, (t) => ({ at: world.spot(4, 3), prop: "staff", hat: "scholar", right: 0.25 + 0.75 * during(t, 1.2, 99) * wave(t * 0.5), happy: t > 1.8 && t % 3 < 2, look: 1 }), { late: 0.5 });
      },
    };
  }

  function mcp({ headline, note: small, cables }) {
    const pitch = Math.min(84, 640 / cables.length + 12), first = 510;
    return {
      night: true, washes: NIGHT, words: [title(headline, { size: 84, lines: 1 }), note(small, { top: 398, size: 44, lines: 1, at: 0.5 })],
      build(stage) {
        const w = 820, h = Math.round(cables.length * pitch + 20), next = random(15), most = cables[0].uses, stars = cables.map(({ uses }, i) => [60 + (i % 2 ? 44 : 0) + (next() - 0.5) * 16, 10 + (i + 0.5) * pitch, 9 + 12 * Math.sqrt(uses / most)]);
        stage.scroll(draw(w * 2, h * 2, (pen) => {
          pen.scale(2, 2); pen.strokeStyle = "#e8c98c"; pen.lineWidth = 3; pen.globalAlpha = 0.75; pen.beginPath(); stars.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](x, y)); pen.stroke(); pen.globalAlpha = 1;
          cables.forEach(({ name, label: count }, i) => { const size = Math.min(58, pitch * 0.74), y = 10 + (i + 0.5) * pitch + size * 0.3; write(pen, name, { x: 148, y, size, width: 490, fill: "#f8ecca", edge: "#241d3c", thick: 0.16 }); write(pen, count, { x: w - 44, y, size, width: 120, align: "right", fill: "#f4cf7a", edge: "#241d3c", thick: 0.16 }); });
        }), w, { x: 94, y: first - 10, long: 1.7 });
        const star = draw(120, 120, (pen) => { const g = pen.createRadialGradient(60, 60, 4, 60, 60, 58); g.addColorStop(0, "rgb(255 226 150 / 0.75)"); g.addColorStop(1, "rgb(255 200 110 / 0)"); pen.fillStyle = g; pen.fillRect(0, 0, 120, 120); pen.fillStyle = "#fff4cf"; pen.strokeStyle = "#8a5a3a"; pen.lineWidth = 3; pen.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 11 : i % 4 ? 22 : 40, a = (i / 16) * 6.2832 - 1.5708; pen[i ? "lineTo" : "moveTo"](60 + Math.cos(a) * r, 60 + Math.sin(a) * r); } pen.closePath(); pen.fill(); pen.stroke(); });
        stars.forEach(([x, y, r], i) => { const s = stage.sprite(star, r * 5.4, { x: 94 + x, y: first - 10 + y, at: 0.5 + (i / cables.length) * 0.9, rise: 0, order: 2 }); stage.each((t) => { s.grow = 1 + 0.16 * Math.sin(t * 3.4 + i * 1.9) + 0.5 * during(t, 2 + i * 0.12, 2.12 + i * 0.12, 0.12); s.body.rotation.z = Math.sin(t * 0.8 + i) * 0.12; }); });

        // A hill with a telescope.
        const B = 9, D = 7, { heights, types } = terrain(B, D, (x, z) => { const r = Math.hypot(x - 4, (z - 3) * 1.15); return r > 5.3 ? null : [Math.max(1, Math.round(5 - r * 1.05)), r < 1.9 ? "dais" : "grass"]; });
        const y = Math.max(1450, first + h + 240), world = stage.map({ heights, types }, { turn: [-14, 14], zoom: [84, 88], y, x: 505 }), peak = world.spot(4, 3);
        const brass = draw(64, 64, (pen) => { pen.fillStyle = "#c8a35c"; pen.fillRect(0, 0, 64, 64); pen.fillStyle = "#e2c070"; pen.fillRect(12, 0, 12, 64); pen.fillStyle = "#8a4a2e"; pen.fillRect(0, 0, 64, 9); pen.fillRect(0, 40, 64, 7); }), wood = draw(16, 16, (pen) => { pen.fillStyle = "#8a6a48"; pen.fillRect(0, 0, 16, 16); });
        world.solid(new T.CylinderGeometry(0.3, 0.19, 2.1, 12, 1).toNonIndexed().rotateZ(-0.95).translate(peak.x + 1.15, peak.y + 1.35, peak.z - 0.35), brass, { late: 0.6 });
        for (const lean of [-0.3, 0, 0.3]) world.solid(new T.BoxGeometry(0.08, 1.5, 0.08).toNonIndexed().translate(0, 0.62, 0).rotateZ(lean).translate(peak.x + 1.05, peak.y - 0.3, peak.z - 0.35), wood, { late: 0.55 });
        world.shared.lamp.value.set(peak.x, peak.y + 0.8, peak.z + 0.6); stage.each((t) => { world.shared.glow.value = 0.7 * clamp((t - 0.6) / 0.5); });
        plant(world, "summer", [[1, 5, 1.8], [7, 5, 1.9]]); scatter(world, types, "summer", 50, 4);
        stage.hero(2.7, (t) => ({ at: point(peak.x - 0.9, peak.y, peak.z + 0.35), prop: null, hat: "scholar", look: 1, right: during(t, 1.5, 99) * 0.9, happy: t > 2.2 && t % 3 < 2 }), { late: 0.5 });
        stage.motes({ at: point(0, 0.5, 0), count: 60, wide: 4.5, high: 4, power: () => 0.8, tint: ["#ffd98a", "#fff4cf"], size: 0.7 });
      },
    };
  }

  function shipHull(x0, z0, y0) {
    const n = 14, points = [], uv = [], at = (i, side, k) => { const u = (i / n) * 2 - 1, w = 0.98 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.2)) * [0.45, 1, 1][k], lift = [-0.35, 0.35, 0.95][k] + (k === 2 ? 0.42 * u * u * (u > 0 ? 1.2 : 1) : 0); return [x0 + u * 2.9 * [0.86, 0.97, 1.04][k], y0 + lift, z0 + side * w]; };
    const quad = (a, b, c, d, v0, v1, i) => { points.push(...a, ...b, ...c, ...a, ...c, ...d); const l = (i % 4) / 4, r = l + 0.25; uv.push(l, v0, r, v0, r, v1, l, v0, r, v1, l, v1); };
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (const k of [0, 1]) { const q = [at(i, side, k), at(i + 1, side, k), at(i + 1, side, k + 1), at(i, side, k + 1)]; if (side < 0) q.reverse(); quad(...q, side < 0 ? (k + 1) / 2 : k / 2, side < 0 ? k / 2 : (k + 1) / 2, i); }
    for (let i = 0; i < n; i++) { const [a, b, c, d] = [at(i, 1, 2), at(i + 1, 1, 2), at(i + 1, -1, 2), at(i, -1, 2)].map(([x, y, z]) => [x, y - 0.2, z]); quad(a, b, c, d, 0.55, 0.95, i); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(points, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return g;
  }

  function shipped({ headline, total, unit, caption, lines }) {
    return {
      washes: COOL, words: [title(headline, { size: 84, lines: 1 }), title(total.toLocaleString("en-US"), { top: 392, size: 230, lines: 1, at: 0.5, hot: true }), title(unit, { top: 640, lines: 1, at: 0.7 }), ...(caption ? [note(caption, { top: 748, at: 1.1 })] : [])],
      build(stage) {
        const B = 11, D = 10, dock = (x, z) => z < 4 && x > 0 && x < 10, { heights, types } = terrain(B, D, (x, z) => (dock(x, z) ? [3, "stone"] : z < 4 ? [3, "grass"] : [0, "water"])), W2 = 0.47, per = 18, boxes = [];
        // One crate for each commit, up to 400, stacked in the order they arrive.
        const seats = Array.from({ length: 6 * per }, (_, i) => [i % per, Math.floor(i / per)]).map(([a, b]) => [a, b, Math.hypot((a - 8.5) * 0.55, (b - 1) * 1.1)]).sort((p, q) => p[2] - q[2]), next = random(9);
        for (let i = 0; i < lines; i++) { const layer = Math.floor(i / 80), [a, b] = seats[i % 80]; boxes.push({ x: -4.4 + a * 0.49 + (next() - 0.5) * 0.04, y: 3 * STEP + layer * W2, z: -4.85 + b * 0.49 + (next() - 0.5) * 0.04, w: W2, h: W2, d: W2, ...[{ top: "wood", side: "wood" }, { top: "crop", side: "crop" }, { top: "plaster", side: "wood" }][Math.floor(next() * 3)], late: 0.4 + (i / lines) * 0.75 }); }
        const world = stage.map({ heights, types, boxes }, { turn: [-20, 14], zoom: [78, 83], y: 1330, x: 505, rise: 1.5 });
        const hull = draw(256, 128, (pen) => { pen.fillStyle = "#94684a"; pen.fillRect(0, 0, 256, 128); for (let y = 0; y < 8; y++) { pen.fillStyle = ["#a4754b", "#8a5f40", "#b08355"][y % 3]; pen.fillRect(0, y * 16, 256, 15); pen.strokeStyle = INK; pen.globalAlpha = 0.6; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, y * 16); pen.lineTo(256, y * 16); pen.stroke(); pen.globalAlpha = 1; } pen.fillStyle = "#c8a35c"; pen.fillRect(0, 0, 256, 12); pen.fillStyle = "#8a3b22"; pen.fillRect(0, 62, 256, 10); });
        const sail = draw(300, 300, (pen, shape) => { shape("#f3e6c4", (p) => p.rect(4, 4, 292, 292)); pen.fillStyle = "#b5583a"; for (const x of [40, 220]) pen.fillRect(x, 6, 40, 288); pen.lineWidth = 8; pen.strokeRect(4, 4, 292, 292); pen.fillStyle = "#5f7a54"; pen.lineWidth = 6; sprout(pen, 150, 210, 62); }), mast = draw(16, 16, (pen) => { pen.fillStyle = "#8a6a48"; pen.fillRect(0, 0, 16, 16); });
        const sheet = (x, y, w, h) => { const g = new T.PlaneGeometry(w, h, 8, 4), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, 0.42 * Math.cos((p.getX(i) / w) * Math.PI) * Math.cos((p.getY(i) / h) * 1.6)); return g.toNonIndexed().rotateY(0.35).translate(x, y, 2.2); };
        const parts = [world.solid(shipHull(0, 2.1, 0.12), hull, { late: 0.5 }), ...[-1.1, 1.1].map((x) => world.solid(new T.BoxGeometry(0.13, 3.6, 0.13).toNonIndexed().translate(x, 2.4, 2.1), mast, { late: 0.55 })), world.solid(sheet(-1.1, 2.75, 1.7, 1.5), sail, { late: 0.6 }), world.solid(sheet(1.1, 2.95, 1.9, 1.8), sail, { late: 0.65 })];
        const bob = (t) => [mix(2.4, 0, out((t - 0.3) / 1.8)), Math.sin(t * 2.1) * 0.07];
        stage.each((t) => { const [x, y] = bob(t); for (const part of parts) part.material.uniforms.move.value.set(x, y, 0); });
        plant(world, "summer", [[0, 1, 2], [10, 0, 2.2]]);
        stage.hero(2.2, (t) => { const [x, y] = bob(t); return { at: point(x + 2.35, y + 1.25, 2.3), prop: "flag", right: during(t, 1, 99) * wave(t * 0.7), left: during(t, 1.2, 99) * 0.6, happy: t > 1.2 }; }, { late: 0.6 });
      },
    };
  }

  function personality({ kicker, name, reason }) {
    const night = /Evening|Late-Night/.test(name), kind = name.split(" ").at(-1), prop = { Builder: "hammer", Explorer: "glass", Marathoner: "flag", Tinkerer: "staff" }[kind] ?? "sword";
    return {
      night, washes: ROSE, words: [note(kicker, { top: 300, size: 58, lines: 1, at: 0.3 }), title(name, { top: 378, size: 112, at: 0.8, hot: true }), note(reason, { top: name.length > 15 ? 640 : 520, at: 1.8 })],
      build(stage) {
        const B = 9, D = 9, S = STEP, { heights, types } = terrain(B, D, (x, z) => { const r = Math.max(Math.abs(x - 4), Math.abs(z - 4)); return r < 2 ? [5, "dais"] : r === 2 ? [4, "stone"] : r === 3 ? [z > 4 && x === 4 ? 3 : 2, z > 4 && x === 4 ? "path" : "grass"] : [noise(x * 0.9, z * 0.9) > 0.55 ? 2 : 1, x === 4 && z > 4 ? "path" : "grass"]; }), boxes = [];
        [[-2.4, -2.4, 2.9], [1.9, -2.4, 2.9], [-2.4, 1.9, 1.5], [1.9, 1.9, 0.9]].forEach(([x, z, h], i) => { boxes.push({ x, y: 4 * S, z, w: 0.5, h, d: 0.5, top: "plaster", side: "brick", late: 0.4 + i * 0.08 }, { x: x - 0.1, y: 4 * S + h, z: z - 0.1, w: 0.7, h: 0.2, d: 0.7, top: "stone", side: "brick", late: 0.5 + i * 0.08 }); });
        boxes.push({ x: -2.6, y: 4 * S + 3.1, z: -2.5, w: 5.2, h: 0.34, d: 0.7, top: "stone", side: "gold", late: 0.75 });
        const world = stage.map({ heights, types, boxes, casters: [[-3.5, 3.4, 1, 2.2]] }, { turn: [38, -6], zoom: [84, 98], y: 1420, x: 505 }), floor = 5 * S, cast = (t) => ease((t - 0.7) / 0.5);
        circle(stage, point(0, floor, 0), 2.9, (t) => cast(t) * (night ? 1 : 0.999));
        world.shared.lamp.value.set(0, floor + 0.8, 0); stage.each((t) => { world.shared.glow.value = cast(t) * (0.9 + 0.1 * Math.sin(t * 6)); });
        stage.motes({ at: point(0, floor, 0), count: 120, wide: 1.9, high: 4, power: cast, tint: night ? undefined : ["#d98f35", "#ffe7a6"] }); if (night) stage.beam({ at: point(0, floor, 0), wide: 3.2, high: 6, power: cast });
        plant(world, night ? "summer" : "spring", [[0, 1, 2.3], [8, 1, 2.5], [0, 7, 2.1], [8, 7, 2.2]]); scatter(world, types, night ? "summer" : "spring", 60, 8);
        stage.hero(4.4, (t) => ({ at: point(0, floor, 0.2), prop, lift: Math.max(0, Math.sin((t - 0.8) * 5.5)) * during(t, 0.8, 1.9) * 0.4, look: mix(0.3, 1, ease((t - 0.6) / 0.4)), right: during(t, 0.9, 99), left: during(t, 1, 99) * 0.55, happy: t > 1.1 && t % 3.2 < 2.6, lit: night ? 0.7 : 0 }), { late: 0.35 });
        stage.drift(night ? ["#e8c98c", "#c9a457"] : ["#e5b9b0", "#f6dfd0", "#c98d8f"], 20, 780);
      },
    };
  }

  function card({ headline, tiles, name, line, small }) {
    const LEFT = 84, TOP = 262, spot = (i) => [44 + (i % 2) * 382, 152 + Math.floor(i / 2) * 226], under = 152 + Math.ceil(tiles.length / 2) * 226 + 14, smallTop = TOP + under + 212, tall = under + 284, words = [title(headline, { left: 132, top: 316, size: 76, width: 744, lines: 1, at: 0.35, hot: true })];
    tiles.forEach(({ value, label: text }, i) => { const [x, y] = spot(i), at = 0.45 + i * 0.1; words.push(title(value, { left: LEFT + x + 18, top: TOP + y + 6, size: 118, width: 330, lines: 1, at }), title(text, { left: LEFT + x + 18, top: TOP + y + 126, size: 46, width: 330, lines: 1, at: at + 0.05 })); });
    words.push(title(name, { left: 132, top: TOP + under + 14, size: 80, width: 744, lines: 1, at: 1.05, hot: true }), note(line, { left: 132, top: TOP + under + 112, size: 54, width: 744, lines: 1, at: 1.15 }), note(small, { left: 132, top: smallTop, size: 36, width: 744, lines: 1, at: 1.25 }));
    return {
      washes: DAY, last: true, words: words.map((word) => ({ ...word, stays: true })),
      build(stage) {
        const sheet = draw(1680, tall * 2, (pen, shape) => {
          pen.scale(2, 2); const next = random(14); pen.lineWidth = 4;
          shape("#f8f0db", (p) => { p.moveTo(10, 10); for (let x = 10; x <= 830; x += 20) p.lineTo(x, 10 + (next() - 0.5) * 5); for (let y = 10; y <= tall - 14; y += 20) p.lineTo(830 + (next() - 0.5) * 5, y); for (let x = 830; x >= 10; x -= 20) p.lineTo(x, tall - 12 + (next() - 0.5) * 5); for (let y = tall - 14; y >= 10; y -= 20) p.lineTo(10 + (next() - 0.5) * 5, y); p.closePath(); });
          pen.globalAlpha = 0.4; pen.lineWidth = 2; pen.strokeRect(26, 26, 788, tall - 54); pen.globalAlpha = 1;
          tiles.forEach((_, i) => { const [x, y] = spot(i); washStroke(pen, x + 4, y + 22, 330, 146, ["#c8a35c", "#7e96a8", "#8fa882", "#b07050"][i % 4], i + 40); });
          for (const y of [138, under + 2]) { pen.strokeStyle = INK; pen.globalAlpha = 0.5; pen.lineWidth = 2; for (const side of [-1, 1]) { pen.beginPath(); pen.moveTo(420 + side * 26, y); pen.lineTo(420 + side * 340, y); pen.stroke(); } pen.globalAlpha = 0.8; pen.fillStyle = INK; pen.beginPath(); pen.moveTo(420, y - 9); pen.lineTo(431, y); pen.lineTo(420, y + 9); pen.lineTo(409, y); pen.closePath(); pen.fill(); }
        });
        stage.sprite(sheet, 840, { x: LEFT + 420, y: TOP + tall / 2, at: 0.1, stays: true, order: 0 });
        const path = village(stage, "spring", { turn: [20, 48], zoom: [56, 60], x: 505, y: 1560, rise: 1 }, 0);
        stage.hero(4.2, (t) => ({ at: path[4], right: during(t, 0.8, 99) * wave(t * 0.8), left: during(t, 0.9, 99) * 0.6, happy: t > 0.8 }), { late: 0.4 });
        stage.drift(["#e5b9b0", "#f6dfd0", "#d9ac4c"], 24, 1240);
      },
    };
  }

  window.CHRONICLE_SCENES = { start, journey, tokens, models, guests, "biggest-day": biggestDay, rhythm, tools, skills, mcp, shipped, personality, card };
})();
