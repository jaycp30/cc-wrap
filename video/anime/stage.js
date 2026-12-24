// A stage is a stack of painted layers, drawn back to front. This file also has the scenery that several scenes share.
(() => {
  const { T, clamp, mix, ease, random, rough, lumps, cloud, leaves, hill, texture, board, once } = window.Paint;
  const W = 1080, H = 1920;
  // Each look runs from deep shade to full light, first by day and then at dusk.
  const LOOKS = {
    cloud: [["#7ea6d6", "#aecbea", "#fbe9dc", "#fffdf6"], ["#4b3d80", "#8a62a3", "#f58f86", "#ffe0a6"]],
    dawnCloud: [["#a58cc4", "#dba9c4", "#ffd3b8", "#fff6df"], ["#4b3d80", "#8a62a3", "#f58f86", "#ffe0a6"]],
    nightCloud: [["#1c2350", "#2c3a70", "#4a5b96", "#8193c4"], ["#1c2350", "#2c3a70", "#4a5b96", "#8193c4"]],
    far: [["#6fa3c4", "#8bbccd", "#a9d2cf", "#d3ead2"], ["#3d3a78", "#58508f", "#83659c", "#c98399"]],
    mist: [["#6fae8e", "#8cc49c", "#a9d6aa", "#cbe8bd"], ["#3f5f70", "#547a80", "#6e958c", "#93b39b"]],
    middle: [["#2f7467", "#4da068", "#8cc867", "#dcec90"], ["#1c2c55", "#2f4a6b", "#64708a", "#e09a78"]],
    bark: [["#5a3d3c", "#7d5849", "#b0855f", "#e6c78f"], ["#1c1836", "#3a2a4c", "#7c4f5c", "#f0a06a"]],
    summer: [["#1f5a4c", "#36864f", "#74bb55", "#d5ea7c"], ["#141f42", "#24405e", "#4f6f78", "#c98b86"]],
    spring: [["#b9608f", "#e08bb0", "#f9b9cd", "#fff0ef"], ["#3a2560", "#6d4185", "#b56b99", "#f5b0a8"]],
    autumn: [["#8a3030", "#c9502f", "#ee8a3c", "#ffd872"], ["#33194a", "#6b2c52", "#a84a4c", "#f09a60"]],
    winter: [["#7391b8", "#a4bfd9", "#d8e6f2", "#ffffff"], ["#33386e", "#5c5f97", "#9a8bb6", "#efc2c2"]],
    grass: [["#25704b", "#4ba955", "#a5d966", "#f3f8ae"], ["#0f1f3d", "#1f4a5c", "#4f8f7a", "#ffc489"]],
    frost: [["#6d93b5", "#9fc0d6", "#d9e8f0", "#ffffff"], ["#262f63", "#4c5a8f", "#8f8cb8", "#f3c3b8"]],
    straw: [["#8a5a2c", "#c98a38", "#f0c155", "#fff0a8"], ["#3a2148", "#77405a", "#b96f58", "#f7bd78"]],
  };
  const hex = (list) => list.map((c) => new T.Color(c)), color = (c, power = 1) => ({ value: new T.Color(c).multiplyScalar(power) });
  const FLAT = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation, side: T.DoubleSide };
  const HELP = `
    uniform float time, dusk; uniform vec2 cam;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 ramp(vec3 c[4], float v) { return mix(mix(mix(c[0], c[1], smoothstep(0.2, 0.36, v)), c[2], smoothstep(0.42, 0.56, v)), c[3], smoothstep(0.62, 0.76, v)); }
    float wind(vec2 p) { return sin(p.x * 0.0062 - time * 2.6 + p.y * 0.004) + 0.5 * sin(p.x * 0.017 - time * 4.1 + p.y * 0.009); }
    vec3 evening(vec3 c) { return mix(c, c * vec3(0.66, 0.5, 0.72) + vec3(0.06, 0.02, 0.06), dusk); }
    vec4 screen(vec2 p) { return projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0); }`;
  const FRAGMENT_HELP = HELP.replace(/\n.*vec4 screen.*$/, "");
  const PAINTED = "uniform sampler2D map; uniform vec3 day[4], night[4]; void main() { vec4 c = texture2D(map, v); if (c.a < 0.004) discard; vec3 p = mix(ramp(day, c.r), ramp(night, c.r), dusk); gl_FragColor = vec4(p * c.a, c.a); }";
  const maps = new Map(), mapOf = (canvas, ready) => maps.get(canvas) ?? maps.set(canvas, texture(canvas, ready)).get(canvas);

  function createStage(seconds = 0) {
    const scene = new T.Scene(), shared = { time: { value: 0 }, dusk: { value: 0 }, cam: { value: new T.Vector2() } }, actors = [];
    let order = 0;
    const square = new T.BufferGeometry();
    square.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); square.setIndex([0, 1, 2, 0, 2, 3]);
    const add = (geometry, { uniforms = {}, vertexShader, fragmentShader }) => {
      const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ ...FLAT, uniforms: { ...shared, ...uniforms }, vertexShader: HELP + vertexShader, fragmentShader: FRAGMENT_HELP + fragmentShader }));
      mesh.frustumCulled = false; mesh.renderOrder = order++; scene.add(mesh);
      return mesh;
    };
    const quad = ([x, y, w, h], parallax, fragment, uniforms = {}, move = "") => add(square, {
      uniforms: { rect: { value: new T.Vector4(x, y, w, h) }, parallax: { value: parallax }, ...uniforms },
      vertexShader: `uniform vec4 rect; uniform float parallax; varying vec2 v, place; void main() { v = position.xy; vec2 p = rect.xy + v * rect.zw; ${move} place = p; gl_Position = screen(p - cam * parallax); }`,
      fragmentShader: `varying vec2 v, place; ${fragment}`,
    });
    const painted = (canvas, rect, parallax, look, move) => quad(rect, parallax, PAINTED, { map: { value: mapOf(canvas, false) }, day: { value: hex(LOOKS[look][0]) }, night: { value: hex(LOOKS[look][1]) } }, move);
    const picture = (canvas, rect, parallax, move) => quad(rect, parallax, "uniform sampler2D map; void main() { vec4 c = texture2D(map, v); gl_FragColor = vec4(mix(vec3(0.0), evening(c.rgb / max(c.a, 0.001)), c.a), c.a); }", { map: { value: mapOf(canvas, true) } }, move);

    /** A picture that moves. x, y is its middle. lit: 1 keeps its colours at dusk. */
    function sprite(canvas, width, { parallax = 1, lit = 0 } = {}) {
      const tall = (width * canvas.height) / canvas.width, u = { map: { value: texture(canvas, true) }, middle: { value: new T.Vector2() }, size: { value: new T.Vector2(width, tall) }, tilt: { value: 0 }, alpha: { value: 1 }, lit: { value: lit }, parallax: { value: parallax } };
      const mesh = add(square, {
        uniforms: u,
        vertexShader: "uniform vec2 middle, size; uniform float tilt, parallax; varying vec2 v; void main() { v = position.xy; vec2 q = (v - 0.5) * size; gl_Position = screen(middle + mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * q - cam * parallax); }",
        fragmentShader: "uniform sampler2D map; uniform float alpha, lit; varying vec2 v; void main() { vec4 c = texture2D(map, v); vec3 p = c.rgb / max(c.a, 0.001); gl_FragColor = vec4(mix(evening(p), p, lit) * c.a, c.a) * alpha; }",
      });
      return {
        mesh, map: u.map.value, width, tall,
        set({ x, y, turn = 0, size = 1, stretch = size, alpha = 1 }) { mesh.visible = alpha > 0.004 && Math.abs(size) > 0.004; u.middle.value.set(x, y); u.size.value.set(width * size, tall * stretch); u.tilt.value = turn; u.alpha.value = alpha; },
      };
    }

    /** The mascot. pose(t) returns where it is and what it does. */
    function actor(width, pose, parallax = 1) {
      const scale = width > 520 ? 2 : 1, [canvas, pen] = board(520 * scale, 520 * scale), body = sprite(canvas, width, { parallax, lit: 1 });
      let drawn = -1;
      actors.push((t) => {
        const { x, y, turn, size, stretch, alpha } = pose(t), step = Math.floor(t * 12 + 0.001);
        // x, y is the middle of its feet, which are not in the middle of its picture.
        const feet = [(200 / 520 - 0.5) * width * (size ?? 1), (435 / 520 - 0.5) * width * (size ?? 1)];
        body.set({ x: x - feet[0], y: y - feet[1], turn, size, stretch, alpha });
        if (step === drawn) return;
        drawn = step;
        pen.setTransform(scale, 0, 0, scale, 0, 0);
        window.drawMascot(pen, step / 12, { dusk: shared.dusk.value, ...pose(step / 12) });
        body.map.needsUpdate = true;
      });
      return body;
    }

    /** Many copies of one shape. The shaders get a and b, four numbers each. */
    function flock(list, { uniforms, vertex, fragment, shape = square }) {
      const geometry = new T.InstancedBufferGeometry();
      geometry.index = shape.index; geometry.setAttribute("position", shape.attributes.position); geometry.instanceCount = list.length;
      geometry.setAttribute("a", new T.InstancedBufferAttribute(new Float32Array(list.flatMap((item) => item.slice(0, 4))), 4));
      geometry.setAttribute("b", new T.InstancedBufferAttribute(new Float32Array(list.flatMap((item) => item.slice(4, 8))), 4));
      return add(geometry, { uniforms, vertexShader: `attribute vec4 a, b; ${vertex}`, fragmentShader: fragment });
    }

    // Scenes last longer when others are skipped. Slower clouds keep their edges out of the picture.
    return { calm: Math.min(1, 6 / seconds), scene, shared, square, add, quad, painted, picture, sprite, actor, flock, move(t, { dusk = 0, x = 0, y = 0 } = {}) { shared.time.value = t; shared.dusk.value = dusk; shared.cam.value.set(x, y); for (const act of actors) act(t); } };
  }

  // ---- Scenery ----

  const vec = (c) => { const { r, g, b } = new T.Color(c); return `vec3(${[r, g, b].map((n) => n.toFixed(4)).join(", ")})`; };
  /** Three colours from top to horizon, by day and at dusk. */
  function sky(stage, { day = ["#2973c9", "#6bbdee", "#ffebbd"], night = ["#121745", "#6b458f", "#ff8f61"], horizon = 1150, sun, parallax = 0.35, stars = 0 } = {}) {
    stage.quad([-100, -900, W + 200, 3700], parallax, `
      void main() {
        float y = place.y / ${horizon.toFixed(1)} + (soft(place * vec2(0.0035, 0.012)) - 0.5) * 0.16;
        vec3 a = mix(mix(${vec(day[0])}, ${vec(day[1])}, smoothstep(-0.5, 0.45, y)), ${vec(day[2])}, smoothstep(0.5, 1.0, y));
        vec3 b = mix(mix(${vec(night[0])}, ${vec(night[1])}, smoothstep(-0.3, 0.55, y)), ${vec(night[2])}, smoothstep(0.5, 0.98, y));
        vec2 cell = floor(place / 34.0), at = fract(place / 34.0) - 0.5 - (vec2(hash(cell), hash(cell + 7.0)) - 0.5) * 0.7;
        float star = step(0.86, hash(cell + 3.0)) * smoothstep(0.09, 0.02, length(at)) * (0.6 + 0.4 * sin(time * 5.0 + hash(cell) * 40.0)) * smoothstep(0.75, 0.1, y) * max(${stars.toFixed(2)}, smoothstep(0.55, 1.0, dusk));
        gl_FragColor = vec4(mix(a, b, dusk) + star, 1.0);
      }`);
    if (sun) stage.quad([sun[0] - sun[2] / 2, sun[1] - sun[2] / 2, sun[2], sun[2]], parallax, "uniform vec3 one, two; void main() { float d = length(v - 0.5) * 2.0; float g = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(mix(one, two, dusk) * (g + smoothstep(0.1, 0.09, d) * 0.6), g * 0.55 * (1.0 - dusk)); }", { one: color(sun[3] ?? "#ffe9b0", 0.75), two: color(sun[4] ?? "#ff9a54", 0.95) });
  }

  const CLOUDS = {
    tower() {
      const next = random(21), balls = [];
      for (const [x, y, r] of [[170, 1040, 130], [360, 960, 190], [560, 930, 230], [800, 960, 220], [1010, 1000, 170], [1170, 1060, 110], [430, 720, 200], [640, 640, 230], [830, 740, 170], [380, 500, 170], [560, 400, 190], [720, 470, 150], [450, 290, 130], [610, 250, 120]]) lumps(next, x, y, r, 2, balls, r * 0.2);
      return cloud(1300, 1180, balls, { base: 1120, soft: 210, seed: 8 });
    },
    bank() {
      const next = random(22), balls = [];
      for (let i = 0; i < 15; i++) lumps(next, 50 + i * 130, 340 - Math.abs(Math.sin(i * 1.3)) * 110, 62 + next() * 70, 1, balls);
      return cloud(1900, 470, balls, { base: 400, soft: 120, seed: 14 });
    },
    streak() {
      const next = random(23), balls = [];
      for (let i = 0; i < 26; i++) lumps(next, 60 + i * 60 + next() * 30, 190 - next() * 40, 26 + next() * 40, 1, balls);
      return cloud(1700, 260, balls, { base: 215, soft: 60, seed: 3 });
    },
    puff() {
      const next = random(24), balls = [];
      for (const [x, y, r] of [[150, 260, 90], [290, 210, 130], [450, 190, 140], [600, 240, 110], [720, 280, 70]]) lumps(next, x, y, r, 2, balls, r * 0.2);
      return cloud(860, 420, balls, { base: 330, soft: 70, seed: 19 });
    },
  };
  // width sets the size. The picture keeps its shape.
  function clouds(stage, kind, [x, y, width], parallax, { look = "cloud", speed = 7 } = {}) {
    const canvas = once(`cloud ${kind}`, CLOUDS[kind]);
    return stage.painted(canvas, [x, y, width, (width * canvas.height) / canvas.width], parallax, look, `p.x += time * ${(speed * stage.calm).toFixed(2)};`);
  }

  function birds(stage, list, parallax = 0.5) {
    for (const [x, y, size, beat] of list) stage.quad([x, y, size, size], parallax, `
      uniform float beat; void main() { vec2 p = (v - 0.5) * 2.0; float flap = sin(time * 8.0 + beat) * 0.45, x = abs(p.x), line = p.y + flap * x * 1.4 - 0.3 * x * x + 0.1;
      float a = smoothstep(0.1, 0.04, abs(line) / (1.2 - x)) * step(x, 0.95); gl_FragColor = vec4(vec3(0.2, 0.2, 0.36) * a, a); }`, { beat: { value: beat } }, "p += vec2(time * 62.0, sin(time + rect.x) * 12.0 - time * 14.0);");
  }

  /** Water from y down, with glints under the sun at x. */
  function sea(stage, y, tall, parallax, { sun = 830, day = ["#b8e3e6", "#338cb8"], night = ["#ff9e73", "#333373"], glint = 0.62 } = {}) {
    stage.quad([-100, y, W + 200, tall], parallax, `
      void main() {
        float y = v.y; vec3 a = mix(${vec(day[0])}, ${vec(day[1])}, pow(y, 0.6)), b = mix(${vec(night[0])}, ${vec(night[1])}, pow(y, 0.55));
        float row = floor(y * ${(tall / 5.5).toFixed(1)}); vec2 cell = vec2(floor(place.x / (12.0 + y * 90.0) + hash(vec2(row, 1.0)) * 9.0), row);
        float path = exp(-pow((place.x - ${sun.toFixed(1)}) / (70.0 + y * 420.0), 2.0)) + 0.06, glint = step(1.0 - ${glint.toFixed(2)} * path, hash(cell + floor(time * 6.0 + hash(cell) * 5.0)));
        gl_FragColor = vec4(mix(a, b, dusk) + mix(vec3(0.4, 0.38, 0.25), vec3(0.75, 0.42, 0.2), dusk) * glint, 1.0);
      }`);
  }
  const ISLANDS = {
    left: () => hill(700, 260, (x) => 60 + (x / 700) ** 2 * 190 + Math.sin(x * 0.02) * 12 + rough(x / 30, 2) * 18, { seed: 4, strokes: 500, size: 16, from: 0.62, to: 0.36 }),
    right: () => hill(520, 220, (x) => 215 - (x / 520) ** 1.4 * 165 - rough(x / 26, 5) * 18, { seed: 5, strokes: 400, size: 14, from: 0.6, to: 0.36 }),
    peaks: () => hill(1300, 420, (x) => 330 - 240 * Math.max(0, 1 - Math.abs(x - 420) / 330) ** 1.2 - 170 * Math.max(0, 1 - Math.abs(x - 930) / 300) ** 1.1 - rough(x / 40, 9) * 46, { seed: 12, strokes: 1300, size: 18, from: 0.72, to: 0.34 }),
  };
  function land(stage, name, [x, y, width], parallax, look = "far") {
    const canvas = once(`land ${name}`, ISLANDS[name]);
    stage.painted(canvas, [x, y, width, (width * canvas.height) / canvas.width], parallax, look);
  }

  function bush(stage, [x, y, w, h], parallax, look, seed, count, strokes) {
    const canvas = once(`bush ${seed}`, () => { const r = random(seed), balls = []; for (let i = 0; i < count; i++) lumps(r, w * (0.14 + 0.72 * r()), h * (0.5 + 0.28 * r()), w * (0.1 + 0.06 * r()), 1, balls); return leaves(w, h, balls, { strokes, size: 7, seed }); });
    stage.painted(canvas, [x, y, w, h], parallax, look, "p.x += (1.0 - v.y) * wind(rect.xy) * 5.0;");
  }

  function cottage(stage, rect, parallax) {
    const [house, lamps] = once("cottage", () => {
      const [canvas, pen] = board(300, 260), [lit, light] = board(300, 260);
      pen.lineJoin = "round"; pen.lineWidth = 4; pen.strokeStyle = "#4a3040";
      const part = (fill, points) => { pen.beginPath(); points.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](x, y)); pen.closePath(); pen.fillStyle = fill; pen.fill(); pen.stroke(); };
      part("#b98b78", [[205, 30], [230, 30], [230, 90], [205, 90]]);
      part("#fdf0d9", [[50, 120], [170, 120], [170, 225], [50, 225]]); part("#e2c9bd", [[170, 120], [250, 128], [250, 220], [170, 225]]);
      part("#e8553f", [[30, 128], [92, 48], [225, 56], [178, 130]]); part("#b93a3c", [[225, 56], [268, 134], [178, 130]]);
      for (let i = 0; i < 26; i++) { pen.globalAlpha = 0.25; pen.fillStyle = i % 2 ? "#ff8a63" : "#a83238"; pen.beginPath(); pen.ellipse(60 + ((i * 47) % 130), 66 + (i / 26) * 56, 13, 4, 0.05, 0, 7); pen.fill(); }
      pen.globalAlpha = 1; part("#8a5a4a", [[126, 170], [152, 170], [152, 224], [126, 224]]); part("#7fb3c9", [[70, 152], [108, 152], [108, 184], [70, 184]]); part("#6b93ab", [[192, 156], [226, 158], [226, 186], [192, 186]]);
      light.fillStyle = "#ffd978"; light.fillRect(72, 154, 34, 28); light.fillRect(194, 159, 30, 26); light.fillStyle = "#4a3040"; light.fillRect(87, 154, 4, 28); light.fillRect(207, 159, 4, 26);
      return [canvas, lit];
    });
    stage.quad(rect, parallax, "uniform sampler2D map, lamps; void main() { vec4 c = texture2D(map, v), l = texture2D(lamps, v); gl_FragColor = vec4(mix(evening(c.rgb), l.rgb, l.a * smoothstep(0.35, 0.7, dusk)) * c.a, c.a); }", { map: { value: mapOf(house, false) }, lamps: { value: mapOf(lamps, false) } });
  }

  /** A big tree that leans in from the right: [boughs and trunk, leaves in front]. */
  function tree(stage, look, parallax, x = 0, y = 0) {
    const [trunk, under, crown] = once("tree", () => {
      const r = random(61), front = [], back = [], [canvas, bark] = board(600, 900);
      for (const [cx, cy, size] of [[400, 340, 130], [560, 280, 130], [740, 300, 150], [270, 470, 100], [470, 470, 130], [660, 470, 160], [860, 470, 150], [170, 560, 62]]) lumps(r, cx, cy, size, 2, front);
      for (const [cx, cy, size] of [[400, 560, 90], [600, 590, 110], [800, 600, 110]]) lumps(r, cx, cy, size, 1, back);
      const bough = (x0, y0, x1, y1, x2, y2, wide, thin) => { for (let i = 0; i <= 90; i++) {
        const p = i / 90, q = 1 - p, bx = q * q * x0 + 2 * q * p * x1 + p * p * x2, by = q * q * y0 + 2 * q * p * y1 + p * p * y2, size = mix(wide, thin, p ** 0.7);
        for (let k = 0; k < 9; k++) { const side = k / 8, light = clamp(0.72 - side * 0.62 + (rough(bx / 9 + k * 3, by / 60) - 0.5) * 0.5); bark.fillStyle = `rgb(${Math.round(light * 255)} 0 0)`; bark.beginPath(); bark.ellipse(bx + (side - 0.5) * size * 2, by, size * 0.17 + 1, 12, 0, 0, 7); bark.fill(); }
      } };
      bough(300, 420, 420, 240, 560, 60, 34, 12); bough(300, 400, 220, 200, 130, 60, 26, 8); bough(330, 900, 250, 560, 330, 60, 78, 24); bough(300, 880, 250, 800, 170, 892, 30, 8); bough(380, 880, 420, 820, 500, 896, 30, 8);
      return [canvas, leaves(1000, 760, back, { strokes: 7000, size: 14, seed: 63 }), leaves(1000, 760, front, { strokes: 27000, size: 13, seed: 62 })];
    });
    const SWAY = "p.x += (1.0 - v.y * 0.6) * wind(vec2(900.0, 600.0)) * 9.0; p.y += wind(vec2(700.0, 200.0)) * 4.0;";
    stage.painted(under, [580 + x, 30 + y, 900, 684], parallax, look, `${SWAY} p.x += 14.0;`);
    stage.painted(trunk, [640 + x, 420 + y, 600, 950], parallax, "bark");
    return () => stage.painted(crown, [580 + x, -10 + y, 900, 684], parallax, look, SWAY);
  }

  const BLADE = (() => {
    const shape = new T.BufferGeometry(), corners = [], index = [];
    for (let i = 0; i < 4; i++) { const up = i / 4, w = 1 - up ** 1.6; corners.push(-w, up, 0, w, up, 0); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    corners.push(0, 1, 0); index.push(6, 7, 8);
    shape.setAttribute("position", new T.Float32BufferAttribute(corners, 3)); shape.setIndex(index);
    return shape;
  })();
  const BEND = "float w = wind(a.xy), bend = a.z * (0.3 + 0.24 * w + 0.12 * sin(time * 6.0 + b.x * 40.0)) * up * up;";
  /** Grass on a hill whose edge is crest(x). from and to: how far down the hill, 0 to 1. */
  function grass(stage, crest, [from, to], count, seed, { parallax = 1.3, look = "grass", flowers = 4, bottom = 1990, tall = 1 } = {}) {
    const r = random(seed), list = Array.from({ length: count }, () => [mix(from, to, r()), r() * (W + 200) - 120]).sort((a, b) => a[0] - b[0]).map(([v, x]) => {
      const edge = crest(clamp(x, 0, W));
      return [x, edge + v * (bottom - edge) + 14, (26 + 150 * v) * (0.6 + r() * 0.7) * tall, 2.2 + 5.5 * v, r(), v, 0, 0];
    });
    stage.flock(list, {
      shape: BLADE, uniforms: { day: { value: hex(LOOKS[look][0]) }, night: { value: hex(LOOKS[look][1]) }, parallax: { value: parallax } },
      vertex: `uniform float parallax; varying float light; void main() { float up = position.y; ${BEND} light = up * 0.62 + b.x * 0.16 - b.y * 0.2 + 0.08 + smoothstep(0.3, 1.4, w) * up * 0.36; gl_Position = screen(a.xy + vec2(position.x * a.w + bend, -up * a.z + abs(bend) * 0.25) - cam * parallax); }`,
      fragment: "uniform vec3 day[4], night[4]; varying float light; void main() { gl_FragColor = vec4(mix(ramp(day, light), ramp(night, light), dusk), 1.0); }",
    });
    if (flowers) stage.flock(list.filter((_, i) => (i * 7919) % 100 < flowers), {
      uniforms: { parallax: { value: parallax } },
      vertex: `uniform float parallax; varying vec2 q; varying float kind; void main() { float up = 1.0; ${BEND} q = (position.xy - 0.5) * 2.0; kind = b.x; gl_Position = screen(a.xy + vec2(bend, -a.z * 1.05 + abs(bend) * 0.25) + q * (6.0 + 13.0 * b.y) - cam * parallax); }`,
      fragment: "varying vec2 q; varying float kind; void main() { float r = length(q), a = smoothstep(0.03, -0.03, r - 0.68 - 0.28 * cos(atan(q.y, q.x) * 5.0 + kind * 9.0)); vec3 c = kind < 0.4 ? vec3(1.0, 0.98, 0.94) : kind < 0.72 ? vec3(1.0, 0.56, 0.5) : vec3(1.0, 0.86, 0.36); c = mix(c, vec3(0.98, 0.7, 0.2), smoothstep(0.3, 0.24, r)); c *= mix(vec3(1.0), vec3(0.72, 0.56, 0.78), dusk); gl_FragColor = vec4(c * a, a); }",
    });
  }

  // The halo adds light, and the paper covers what is behind it.
  const LANTERN = `
    vec4 lantern(vec2 p, float warm, float ink) {
      vec2 q = p / vec2(0.5, 0.56); float body = pow(pow(abs(q.x), 3.2) + pow(abs(q.y), 3.2), 1.0 / 3.2), a = smoothstep(1.02, 0.98, body), up = p.y + 0.5;
      vec3 c = mix(vec3(1.0, 0.93, 0.66), vec3(0.98, 0.5, 0.22), smoothstep(0.95, 0.1, up + 0.16 * abs(q.x))) + 0.16 * smoothstep(0.55, 0.0, length(p - vec2(0.0, 0.3)));
      c *= 1.0 - 0.13 * smoothstep(0.42, 0.5, abs(fract(up * 7.0) - 0.5)); c = mix(c, vec3(0.62, 0.22, 0.2), smoothstep(0.88, 0.94, body) * 0.7);
      c = mix(c, vec3(0.36, 0.13, 0.2), ink); float halo = exp(-dot(p, p) * 3.4) * 0.55 * warm;
      return vec4(c * a + vec3(1.0, 0.55, 0.22) * halo * (1.0 - a), a); }`;
  /** Lanterns that rise by themselves, from start seconds on. */
  function lanterns(stage, count, seed, { size: [small, large], y: [low, high], parallax = 0.75, start = 0, left = 0, over = 3.4 }) {
    const r = random(seed), list = Array.from({ length: count }, () => { const far = r(); return [mix(left, W, r()), mix(low, high, r()), mix(small, large, far), mix(46, 120, far), start + r() ** 0.8 * over, r() * 6.28, 0, 0]; });
    stage.flock(list, {
      uniforms: { parallax: { value: parallax } },
      vertex: `uniform float parallax; varying vec2 p; varying float warm; void main() {
        float age = max(0.0, time - b.x), s = a.z * smoothstep(0.0, 0.7, age), tilt = sin(time * 1.7 + b.y) * 0.12; p = (position.xy - 0.5) * 2.6; warm = 0.85 + 0.15 * sin(time * 7.0 + b.y * 9.0);
        gl_Position = screen(vec2(a.x + age * 16.0 + sin(time * 0.9 + b.y) * 16.0, a.y - age * a.w) + mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p * s - cam * parallax); }`,
      fragment: `varying vec2 p; varying float warm; ${LANTERN} void main() { gl_FragColor = lantern(p, warm, 0.0); }`,
    });
  }

  // What the air is full of: [colours, size, fall, sideways, shape]. Shape 0 is a petal, 1 a maple leaf, 2 a round flake, 3 a glowing dot.
  const AIR = {
    petals: [["#ffc4d6", "#ffe3ea", "#f79bb9"], 15, 0.07, 0.16, 0], leaves: [["#e8562f", "#f5a03c", "#c93a35"], 21, 0.08, 0.12, 1], snow: [["#ffffff", "#e8f1ff", "#ffffff"], 8, 0.11, 0.03, 2],
    seeds: [["#ffffff", "#fff8dc", "#ffffff"], 5, -0.01, 0.1, 2], fireflies: [["#e6ff72", "#fff08a", "#c8ff7a"], 19, -0.015, 0.02, 3], bamboo: [["#a9d468", "#d9ec8c", "#6fb35c"], 17, 0.09, 0.07, 0], sparks: [["#ffd98a", "#ffb066", "#fff0c0"], 16, -0.05, 0.03, 3],
  };
  function air(stage, name, count, { seed = 71, parallax = 1.1 } = {}) {
    const [paints, size, fall, side, shape] = AIR[name], r = random(seed);
    stage.flock(Array.from({ length: count }, () => [r(), r(), size * (0.6 + r() * 0.9), r(), r() * 6.28, Math.floor(r() * 3), 0, 0]), {
      uniforms: { parallax: { value: parallax }, paints: { value: hex(paints) } },
      vertex: `uniform float parallax; uniform vec3 paints[3]; varying vec2 q; varying vec3 paint; varying float glow; void main() {
        q = (position.xy - 0.5) * 2.0; float z = 0.5 + a.w, turn = b.x + time * (1.0 + a.w * 2.0), flip = ${shape < 2 ? "0.35 + 0.65 * abs(sin(time * (2.0 + a.w * 2.0) + b.x))" : "1.0"};
        paint = b.y < 0.5 ? paints[0] : b.y < 1.5 ? paints[1] : paints[2]; glow = 0.5 + 0.5 * sin(time * 4.0 + b.x * 9.0);
        vec2 at = vec2(fract(a.x + time * ${side.toFixed(3)} * z) * 1240.0 - 80.0, fract(a.y + time * ${fall.toFixed(3)} * z) * 2080.0 - 80.0) + vec2(0.0, sin(time * (1.0 + a.w) + b.x) * 34.0);
        vec2 s = vec2(q.x * flip, q.y) * a.z; gl_Position = screen(at + ${shape < 2 ? "mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * s" : "s"} - cam * parallax * 0.2); }`,
      fragment: `varying vec2 q; varying vec3 paint; varying float glow; void main() { float r = length(q), an = atan(q.y, q.x);
        ${["float e = length(vec2(q.x * 1.75, q.y)) - 0.95 + 0.35 * smoothstep(0.25, 0.0, abs(q.x)) * step(0.6, q.y); float a = smoothstep(0.06, -0.06, e);", "float a = smoothstep(0.05, -0.05, r - 0.42 - 0.5 * pow(abs(cos(an * 2.5 + 0.8)), 1.6));", "float a = smoothstep(1.0, 0.7, r) * 0.95;", "float a = 0.0; vec3 g = paint * (exp(-r * r * 6.0) - 0.0025) * glow; gl_FragColor = vec4(max(g, 0.0), 0.0); return;"][shape]}
        vec3 c = evening(paint * (0.86 + 0.14 * q.y)); gl_FragColor = vec4(c * a, a); }`,
    });
  }

  /** Darkens the edges a little, so the eye stays in the middle. */
  const edges = (stage, strength = 1) => stage.quad([0, 0, W, H], 0, `void main() { vec2 q = v - 0.5; float a = mix(0.3, 0.42, dusk) * ${strength.toFixed(2)} * smoothstep(0.36, 0.85, length(q * vec2(0.9, 1.0))); gl_FragColor = vec4(mix(vec3(0.08, 0.16, 0.36), vec3(0.2, 0.07, 0.32), dusk) * a, a); }`);

  /** The seaside hill where the story starts and the lanterns rise. between() adds whatever stands in the grass. */
  const SEASONS = { summer: ["summer", "grass", "middle", "seeds", 60], spring: ["spring", "grass", "middle", "petals", 110], autumn: ["autumn", "straw", "straw", "leaves", 70], winter: ["winter", "frost", "frost", "snow", 260] };
  const crest = (x) => 1395 - 150 * ease((x - 180) / 900) + Math.sin(x * 0.009) * 14;
  function meadow(stage, season, between, { inFront = () => {} } = {}) {
    const [leaf, ground, slope, floating, amount] = SEASONS[season], woods = season === "winter" ? "winter" : season === "summer" ? "summer" : leaf;
    sky(stage, { sun: [830, 1060, 1000] });
    clouds(stage, "streak", [-300, 790, 1700], 0.42, { speed: 5 });
    clouds(stage, "tower", [-150, -90, 1300], 0.5);
    clouds(stage, "bank", [-560, 660, 1900], 0.58, { speed: 13 });
    birds(stage, [[180, 260, 70, 0], [270, 300, 54, 1.3], [120, 350, 46, 2.2], [350, 250, 42, 3.1]]);
    sea(stage, 1060, 330, 0.7);
    land(stage, "left", [-60, 975, 700], 0.72); land(stage, "right", [620, 1010, 520], 0.74);
    stage.painted(once("slope", () => hill(1240, 520, (x) => 70 + 85 * (x / 1240) + Math.sin(x * 0.006 + 0.6) * 38, { seed: 6, strokes: 2600, size: 17, from: 0.8, to: 0.25 })), [-80, 1105, 1240, 520], 0.85, slope);
    bush(stage, [660, 1050, 330, 210], 0.85, woods, 31, 7, 5200); bush(stage, [-60, 1050, 300, 200], 0.85, woods, 32, 7, 5200);
    cottage(stage, [500, 1010, 250, 217], 0.85);
    bush(stage, [420, 1130, 190, 140], 0.85, woods, 33, 5, 2400);
    stage.painted(once("near hill", () => hill(W, 700, (x) => crest(x) - 1230, { seed: 9, strokes: 1800, size: 26, from: 0.55, to: 0.1 })), [0, 1230, W, 700], 1.3, ground);
    const more = { look: ground, flowers: season === "winter" ? 0 : 4 };
    grass(stage, crest, [0, 0.1], 3200, 51, more);
    const crown = tree(stage, leaf, 1.3);
    between();
    grass(stage, crest, [0.06, 0.42], 5200, 52, more);
    crown();
    grass(stage, crest, [0.4, 1], 4200, 53, more);
    inFront();
    air(stage, floating, amount);
    edges(stage);
  }

  window.Stage = { W, H, HELP, LOOKS, LANTERN, create: createStage, sky, clouds, birds, sea, land, bush, tree, grass, lanterns, air, edges, meadow, hex, color, vec, mapOf };
})();
