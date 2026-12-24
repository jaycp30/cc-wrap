// A tiled map in ink and watercolour that rises out of an old page. Heights are in steps, and null leaves a hole.
(() => {
  const { T, clamp, mix, ease, random, rough, lumps, leaves, board } = window.Paint;
  const N = `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
    float rough(vec2 p) { return soft(p) * 0.55 + soft(p * 2.1 + 3.7) * 0.3 + soft(p * 4.3 + 9.1) * 0.15; }`;
  const STEP = 0.42, PAGE = -1.1;
  const uploads = new Map();
  /** Many cards show the same picture, and sending each picture to the renderer once saves a lot of time. */
  const upload = (canvas) => { if (!uploads.has(canvas)) { const map = new T.CanvasTexture(canvas); map.colorSpace = T.NoColorSpace; map.generateMipmaps = false; map.minFilter = T.LinearFilter; uploads.set(canvas, map); } return uploads.get(canvas); };
  const color = (hex) => new T.Color(hex);
  const vec = (hex) => { const c = color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(3)).join(",")})`; };

  // dark, middle, light
  const PAINTS = {
    grass: ["#6f8a5a", "#93a873", "#b9c08a"], path: ["#a5814f", "#c9a872", "#e3cd9e"], stone: ["#8d8678", "#b3ab97", "#d3cbb4"], water: ["#4e6f85", "#7597a5", "#a9c1be"],
    wood: ["#7a5234", "#a4754b", "#c79c6c"], crop: ["#a98436", "#cfae58", "#e8d28c"], earth: ["#6d4a35", "#94684a", "#b98f68"], brick: ["#7d766b", "#a49b89", "#c5bba4"], plaster: ["#c4ab84", "#e2d0ab", "#f3e8cb"], dais: ["#66708a", "#8d97a8", "#b9c0c2"],
    dry: ["#a07c3c", "#c9a457", "#e6cd8c"], snow: ["#a9b6c2", "#d5dcdc", "#f1efe4"], gold: ["#a97a2e", "#d9ac4c", "#f3dc93"], rust: ["#84442f", "#b56a4c", "#d99a78"], sage: ["#5c7552", "#8ba37c", "#b9c8a0"], blue: ["#486479", "#7793a6", "#abc0c6"],
  };
  const KINDS = Object.keys(PAINTS), kind = (name) => KINDS.indexOf(name);
  const PALETTE = `vec3 tone(float kind, float light) { vec3 a, b, c; ${KINDS.map((name, i) => `${i ? "else " : ""}if (kind < ${i}.5) { a = ${vec(PAINTS[name][0])}; b = ${vec(PAINTS[name][1])}; c = ${vec(PAINTS[name][2])}; }`).join(" ")} return mix(mix(a, b, smoothstep(0.24, 0.44, light)), c, smoothstep(0.58, 0.78, light)); }`;

  // How the hour colours everything: a cool wash at dusk, and warm light around the spell.
  const HOUR = `uniform float dusk, glow; uniform vec3 lamp; vec3 hour(vec3 c, vec3 at) { vec3 night = c * vec3(0.40, 0.44, 0.72) + vec3(0.02, 0.02, 0.07); float near = exp(-dot(at - lamp, at - lamp) * 0.085) * glow; night += c * vec3(0.95, 0.62, 0.28) * near; return mix(c, night, dusk); }`;

  function createWorld({ types, heights, boxes = [], casters = [], marks = [], markFrom = 1, markTill = 3, sun = [-0.55, 0.75, 0.38] }) {
    const scene = new T.Scene(), deep = heights.length, broad = heights[0].length, shared = { time: { value: 0 }, dusk: { value: 0 }, glow: { value: 0 }, lamp: { value: new T.Vector3() }, turn: { value: 0 }, up: { value: 1 }, span: { value: new T.Vector2(broad, deep) }, markTime: { value: new T.Vector2(markFrom, markTill) }, sunlight: { value: new T.Vector3(...sun).normalize() } };
    const halfX = broad / 2, halfZ = deep / 2, high = (x, z) => (heights[z]?.[x] ?? -9) * STEP;
    const spot = (x, z) => new T.Vector3(x + 0.5 - halfX, high(Math.floor(x), Math.floor(z)), z + 0.5 - halfZ);

    // Shadows are worked out once, by walking from every point on the ground towards the sun.
    const FINE = 14, W = broad * FINE, D = deep * FINE, field = new Float32Array(W * D), shade = new Uint8Array(W * D * 4);
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / FINE - halfX, z = (j + 0.5) / FINE - halfZ;
      let h = high(Math.floor(i / FINE), Math.floor(j / FINE));
      for (const b of boxes) if (x > b.x && x < b.x + b.w && z > b.z && z < b.z + b.d) h = Math.max(h, b.y + b.h);
      for (const [cx, cz, r, top] of casters) { const far = Math.hypot(x - cx, z - cz) + (rough(x * 5, z * 5) - 0.5) * 0.4; if (far < r) h = Math.max(h, top - far * 0.7); }
      field[j * W + i] = h;
    }
    const s = shared.sunlight.value, flat = Math.hypot(s.x, s.z), climb = s.y / flat / FINE;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const from = high(Math.floor(i / FINE), Math.floor(j / FINE));
      let dark = 0;
      for (let k = 2; k < 90; k++) { const x = Math.round(i + (s.x / flat) * k), z = Math.round(j + (s.z / flat) * k); if (x < 0 || z < 0 || x >= W || z >= D) break; if (field[z * W + x] > from + climb * k + 0.04) { dark = 1; break; } }
      let hollow = 0;
      for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if ((field[clamp(j + b, 0, D - 1) * W + clamp(i + a, 0, W - 1)] ?? 0) > from + 0.1) hollow += 0.3;
      shade.set([dark * 255, Math.min(1, hollow) * 255, 0, 255], (j * W + i) * 4);
    }
    const shadows = new T.DataTexture(shade, W, D); shadows.minFilter = shadows.magFilter = T.LinearFilter; shadows.needsUpdate = true;

    const cells = [], push = (x, y, z, w, h, d, top, side, edge, mark = -1, late) => cells.push({ late, at: [x, y, z], size: [w, h, d], look: [kind(top), kind(side), 0, mark], edge });
    for (let z = 0; z < deep; z++) for (let x = 0; x < broad; x++) {
      const h = high(x, z), drop = (a, b) => (high(a, b) < h - 0.01 ? 1 : high(a, b) > h + 0.01 ? 0.5 : 0), step = marks.findIndex(([a, b]) => a === x && b === z), top = types[z][x];
      if (heights[z][x] === null) continue;
      push(x - halfX, PAGE, z - halfZ, 1, h - PAGE, 1, top, top === "gold" ? "gold" : ["stone", "dais", "plaster"].includes(top) ? "brick" : "earth", [drop(x - 1, z), drop(x + 1, z), drop(x, z - 1), drop(x, z + 1)], step);
    }
    for (const b of boxes) push(b.x, b.y, b.z, b.w, b.h, b.d, b.top, b.side, [1, 1, 1, 1], -1, b.late);

    const shape = new T.InstancedBufferGeometry(), cube = new T.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
    for (const name of ["position", "normal", "uv"]) shape.setAttribute(name, cube.getAttribute(name)); shape.setIndex(cube.index);
    const put = (name, n, pick) => shape.setAttribute(name, new T.InstancedBufferAttribute(Float32Array.from(cells.flatMap(pick)), n));
    put("at", 3, (c) => c.at); put("size", 3, (c) => c.size); put("look", 4, (c) => c.look); put("edge", 4, (c) => c.edge);
    const next = random(broad * 31 + deep); put("late", 1, (c) => [c.late ?? Math.hypot(c.at[0] + 0.5, c.at[2] + 0.5) * (0.6 / Math.hypot(halfX, halfZ)) + next() * 0.12 + (c.at[1] > PAGE ? 0.45 : 0)]);
    const RISE = `uniform float up; float risen(float late) { float x = clamp((up * 1.75 - late) / 0.62, 0.0, 1.0); float k = x - 1.0; return 1.0 + k * k * (2.2 * k + 1.2); }`;
    const blocks = new T.Mesh(shape, new T.ShaderMaterial({
      transparent: true, uniforms: { ...shared, shadows: { value: shadows } },
      vertexShader: `${RISE} attribute vec3 at, size; attribute vec4 look, edge; attribute float late; varying vec3 p, n, q, big; varying vec4 l, e; varying float grown;
        void main() { p = position * size + at; big = size; q = position * size; n = normal; l = look; e = edge; grown = risen(late); p.y -= (1.0 - grown) * (size.y + at.y - (${PAGE.toFixed(2)}) + 0.4); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `${N}${PALETTE}${HOUR} uniform float time; uniform vec2 span, markTime; uniform vec3 sunlight; uniform sampler2D shadows; varying vec3 p, n, q, big; varying vec4 l, e; varying float grown;
        float line(float d, float wide) { float f = fwidth(d) + 0.002; return 1.0 - smoothstep(wide - f, wide + f, d); }
        void main() {
          if (p.y < ${PAGE.toFixed(2)}) discard;
          bool top = n.y > 0.5; vec2 u = top ? p.xz : vec2(abs(n.x) > 0.5 ? p.z : p.x, p.y); float kind = top ? l.x : l.y, ink = 0.0, seed = l.x * 7.0 + floor(p.x) * 3.1 + floor(p.z) * 5.7;
          vec2 shake = (vec2(rough(u * 3.0 + 5.0), rough(u * 3.0 + 25.0)) - 0.5) * 0.055; vec2 w = u + shake;
          float light = 0.6 + (rough(u * 1.1 + 40.0) - 0.5) * 0.9 + (rough(u * 5.0) - 0.5) * 0.45 + (hash(vec2(seed, 1.0)) - 0.5) * 0.16;
          if (top) {
            vec2 c = q.xz + shake; vec4 d = vec4(c.x, big.x - c.x, c.y, big.z - c.y);
            for (int i = 0; i < 4; i++) { ink = max(ink, line(d[i], e[i] > 0.7 ? 0.034 : 0.012) * (e[i] > 0.7 ? 0.95 : 0.42)); light += e[i] > 0.7 ? 0.22 * smoothstep(0.16, 0.05, d[i]) : 0.0; }
            if (kind < 0.5 || abs(kind - 10.0) < 0.5) { vec2 g = u * 7.0, k = floor(g); vec2 f = fract(g) - 0.5; float blade = step(0.62, hash(k)) * line(abs(f.x + f.y * 0.25 * (hash(k + 3.0) - 0.5) * 4.0), 0.035) * step(abs(f.y), 0.26); ink = max(ink, blade * 0.28); }
            if (kind > 0.5 && kind < 1.5) { vec2 g = u * 4.0, k = floor(g); float r = length(fract(g) - 0.3 - 0.4 * vec2(hash(k), hash(k + 4.0))); ink = max(ink, step(0.7, hash(k + 9.0)) * line(abs(r - 0.1), 0.02) * 0.4); }
            if (kind > 1.5 && kind < 2.5 || abs(kind - 9.0) < 0.5) { vec2 g = w * vec2(2.0, 2.0); g.x += step(1.0, mod(g.y, 2.0)) * 0.5; vec2 f = min(fract(g), 1.0 - fract(g)); ink = max(ink, line(min(f.x, f.y), 0.022) * 0.45); light += (hash(floor(g)) - 0.5) * 0.3; }
            if (kind > 2.5 && kind < 3.5) { float r = rough(vec2(u.x * 1.4 + u.y * 0.7, u.y * 4.0 - time * 0.9)); light = 0.42 + (r - 0.5) * 0.9; ink = line(abs(r - 0.62), 0.012) * 0.5; light += 0.5 * smoothstep(0.68, 0.72, r); }
            if (kind > 3.5 && kind < 4.5) { float f = fract(w.x * 4.0); ink = max(ink, line(min(f, 1.0 - f), 0.05) * 0.6); light += (hash(vec2(floor(w.x * 4.0), 2.0)) - 0.5) * 0.35; }
            if (kind > 4.5 && kind < 5.5) { float f = abs(fract(w.y * 4.0) - 0.5); light += (f - 0.25) * 1.5; ink = max(ink, line(f, 0.05) * 0.45); }
            vec4 dark = texture2D(shadows, p.xz / span + 0.5); light -= dark.g * 0.16 * grown;
          } else {
            float x = u.x - floor(u.x); vec2 b = vec2(w.x * 2.0, w.y * 4.2);
            if (kind > 6.5 && kind < 7.5 || abs(kind - 9.0) < 0.5 || kind > 11.5) { b.x += step(1.0, mod(b.y, 2.0)) * 0.5; vec2 f = min(fract(b), 1.0 - fract(b)); ink = line(min(f.x * 1.0, f.y * 0.5), 0.022) * 0.55; light += (hash(floor(b)) - 0.5) * 0.4; }
            else if (kind > 7.5 && kind < 8.5) { float v = q.y; vec2 s = abs(n.x) > 0.5 ? vec2(q.z, big.z) : vec2(q.x, big.x); float beam = max(max(step(s.x, 0.12), step(s.y - 0.12, s.x)), max(step(big.y - 0.13, v), max(step(abs(v - big.y * 0.45), 0.055), step(v, 0.1)))); float mid = abs(s.x - s.y * 0.5); beam = max(beam, step(mid, 0.05));
              vec2 a = vec2(abs(mid - s.y * 0.25) - 0.17, abs(v - big.y * 0.72) - 0.17); float win = max(a.x, a.y); if (beam > 0.5) { kind = 4.0; light -= 0.25; } if (win < 0.0) { kind = 3.0; light = 0.15; ink = max(line(abs(a.x + 0.17), 0.018), line(abs(a.y + 0.17), 0.018)); } ink = max(ink, line(abs(win), 0.022) * 0.9); }
            else if (kind > 3.5 && kind < 4.5) { float f = fract(w.x * 4.0); ink = line(min(f, 1.0 - f), 0.05) * 0.6; }
            else { float s = rough(vec2(u.x * 0.8, u.y * 3.4 + 3.0)); ink = line(abs(s - 0.52), 0.01) * 0.45; light += (s - 0.5) * 0.5; }
            ink = max(ink, line(min(x, 1.0 - x), 0.012) * 0.3); light -= 0.12;
          }
          float sunny = top ? 1.0 - texture2D(shadows, p.xz / span + 0.5).r * grown * step(${(PAGE + 0.02).toFixed(2)}, p.y) : clamp(dot(n, sunlight) * 1.6 + 0.35, 0.0, 1.0);
          if (top && q.y != big.y) sunny = 1.0; if (big.x < 0.99 || big.x > 1.01) sunny = top ? 1.0 : sunny;
          vec3 c = tone(kind, light);
          float hatch = line(abs(fract((u.x + u.y * (top ? 1.0 : 0.6)) * 7.0 + shake.x * 8.0) - 0.5), 0.055) * smoothstep(0.35, 0.6, rough(u * 1.7 + 11.0) + 0.12);
          c = mix(c * vec3(0.66, 0.65, 0.76), c, smoothstep(0.3, 0.55, sunny)); ink = max(ink, hatch * 0.3 * (1.0 - smoothstep(0.3, 0.55, sunny)));
          float shown = l.w < 0.0 ? 0.0 : smoothstep(0.0, 0.25, time - markTime.x - l.w * 0.05) * (1.0 - smoothstep(0.0, 0.3, time - markTime.y));
          if (top && shown > 0.0) { vec2 c2 = min(q.xz, 1.0 - q.xz); float in_ = smoothstep(0.05, 0.09, min(c2.x, c2.y) + shake.x * 0.5); c = mix(c, mix(${vec("#3f7fb0")}, ${vec("#a6d4e2")}, 0.35 + 0.35 * sin(time * 4.0 + p.x + p.z) + (light - 0.5) * 0.6), 0.86 * in_ * shown); }
          c = mix(c, ${vec("#3a2a1a")}, ink); c = hour(c, p);
          float low = p.y - ${PAGE.toFixed(2)}, a = top ? 1.0 : smoothstep(0.0, 0.75, low + (rough(u * 2.2) - 0.5) * 0.9);
          gl_FragColor = vec4(c, a); }`,
    }));
    blocks.frustumCulled = false; scene.add(blocks);

    // Trees, tufts and people are flat paintings that always face the reader.
    const CARD = `${RISE} uniform float turn, time, sway, wide, tall, late, leanX; uniform vec3 at; varying vec2 v;  varying vec3 p;
      void main() { v = uv; float g = risen(late); vec3 side = vec3(cos(turn), 0.0, -sin(turn)); vec2 k = vec2(position.x + leanX, position.y); k.x += sin(time * 1.7 + at.x * 2.0 + at.z) * sway * k.y * k.y; p = at + side * k.x * wide * g + vec3(0.0, k.y * tall * g, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
    const plane = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    function card(canvas, at, wide, { sway = 0, late = 0.7, sink = 0, leanX = 0, lit = 0 } = {}) {
      const map = upload(canvas);
      // Height is stretched to undo the camera looking down.
      const u = { ...shared, map: { value: map }, at: { value: new T.Vector3(...at) }, wide: { value: wide }, tall: { value: ((wide * canvas.height) / canvas.width) * 1.18 }, sway: { value: sway }, late: { value: late }, leanX: { value: leanX }, lit: { value: lit }, sinkV: { value: sink } };
      const mesh = new T.Mesh(plane, new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, uniforms: u, vertexShader: CARD, fragmentShader: `${HOUR} uniform sampler2D map; uniform float lit, sinkV; varying vec2 v; varying vec3 p; void main() { vec4 c = texture2D(map, v); if (c.a < 0.35 || v.y < sinkV) discard; vec3 k = hour(c.rgb, p); gl_FragColor = vec4(mix(k, c.rgb, lit), smoothstep(0.35, 0.75, c.a)); }` }));
      mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
      return { mesh, map, u };
    }
    function solid(geometry, texture, { late = 1 } = {}) {
      geometry.computeVertexNormals();
      const map = upload(texture);
      const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...shared, map: { value: map }, move: { value: new T.Vector3() }, late: { value: late } }, vertexShader: `${RISE} uniform float late; uniform vec3 move; varying vec2 v; varying vec3 n, p; void main() { v = uv; n = normal; p = position + move; p.y -= (1.0 - risen(late)) * 10.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: `${HOUR} uniform sampler2D map; uniform vec3 sunlight; varying vec2 v; varying vec3 n, p; void main() { if (p.y < ${PAGE.toFixed(2)}) discard; vec3 c = texture2D(map, v).rgb; float s = dot(normalize(n) * (n.y < 0.0 ? -1.0 : 1.0), sunlight); c *= mix(vec3(0.62, 0.6, 0.74), vec3(1.06), smoothstep(0.25, 0.6, s)); gl_FragColor = vec4(hour(c, p), 1.0); }` }));
      mesh.frustumCulled = false; scene.add(mesh);
      return mesh;
    }
    return { scene, shared, card, solid, spot, high, halfX, halfZ };
  }

  /** Leaves painted as brightness, then tinted, with an ink edge. */
  function foliage(tones, seed, { trunk = "#7a5a42", w = 300, h = 360 } = {}) {
    const next = random(seed), balls = [], [canvas, pen] = board(w, h);
    lumps(next, w * 0.5, h * 0.42, w * 0.24, 1, balls); lumps(next, w * 0.33, h * 0.5, w * 0.17, 1, balls); lumps(next, w * 0.68, h * 0.49, w * 0.17, 1, balls);
    pen.lineCap = pen.lineJoin = "round";
    for (const [tone, wide] of [["#3a2a1a", 34], [trunk, 26]]) { pen.strokeStyle = tone; for (const [x, y] of [[0.5, 0.45], [0.36, 0.56], [0.65, 0.55]]) { pen.lineWidth = x === 0.5 ? wide : wide * 0.55; pen.beginPath(); pen.moveTo(w * 0.5, h - 6); pen.quadraticCurveTo(w * 0.5, h * 0.72, w * x, h * y); pen.stroke(); } }
    const crown = leaves(w, h, balls, { strokes: 5200, size: 8, seed }), ink = crown.getContext("2d"), image = ink.getImageData(0, 0, w, h), px = image.data, rgb = tones.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    for (let i = 0; i < px.length; i += 4) { const l = clamp(px[i] / 255) * (tones.length - 1), k = Math.min(tones.length - 2, Math.floor(l)), f = ease((l - k - 0.3) / 0.4); for (let j = 0; j < 3; j++) px[i + j] = mix(rgb[k][j], rgb[k + 1][j], f); }
    ink.putImageData(image, 0, 0);
    const [edge, e] = board(w, h); e.drawImage(crown, 0, 0); e.globalCompositeOperation = "source-in"; e.fillStyle = "#4a3524"; e.fillRect(0, 0, w, h);
    for (let a = 0; a < 8; a++) pen.drawImage(edge, Math.cos(a * 0.785) * 2.6, Math.sin(a * 0.785) * 2.6);
    pen.drawImage(crown, 0, 0);
    return canvas;
  }

  const shingles = (tones) => { const [canvas, pen] = board(256, 256), next = random(77); pen.fillStyle = tones[1]; pen.fillRect(0, 0, 256, 256); pen.strokeStyle = "#3a2a1a"; for (let y = 7; y >= 0; y--) for (let x = -1; x < 9; x++) { pen.fillStyle = tones[Math.floor(next() * 3)]; pen.globalAlpha = 0.85; pen.lineWidth = 2; pen.beginPath(); pen.roundRect(x * 32 + (y % 2) * 16, y * 32, 32, 38, [0, 0, 13, 13]); pen.fill(); pen.globalAlpha = 0.6; pen.stroke(); } pen.globalAlpha = 1; pen.lineWidth = 9; pen.strokeRect(0, 0, 256, 256); return canvas; };
  function gable(x0, x1, z0, z1, y, rise, over = 0.24) {
    const g = new T.BufferGeometry(), m = (z0 + z1) / 2, a = x0 - over, b = x1 + over, c = z0 - over, d = z1 + over, low = y - over * rise / ((z1 - z0) / 2);
    const quad = (p, q, r, s) => [p, q, r, p, r, s], points = [...quad([a, low, d], [b, low, d], [b, y + rise, m], [a, y + rise, m]), ...quad([b, low, c], [a, low, c], [a, y + rise, m], [b, y + rise, m]), [x1, y, z1], [x1, y, z0], [x1, y + rise * 0.96, m], [x0, y, z0], [x0, y, z1], [x0, y + rise * 0.96, m]];
    const uv = [...quad([0, 0], [1, 0], [1, 1], [0, 1]), ...quad([0, 0], [1, 0], [1, 1], [0, 1]), [0.1, 0.1], [0.9, 0.1], [0.5, 0.9], [0.1, 0.1], [0.9, 0.1], [0.5, 0.9]];
    g.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv.flat(), 2));
    return g;
  }
  const spire = (x, z, y, wide, rise) => { const g = new T.ConeGeometry(wide * 0.78, rise, 4).toNonIndexed(); g.rotateY(Math.PI / 4); g.translate(x, y + rise / 2, z); return g; };

  const TREES = { spring: [["#8f5a62", "#c98d8f", "#e5b9b0", "#f6dfd0"], ["#4f6a46", "#7b9464", "#a9b878", "#d2d49a"]], summer: [["#3f6242", "#64875a", "#94ab6c", "#c9cf90"], ["#4f6a46", "#7b9464", "#a9b878", "#d2d49a"]], autumn: [["#83402b", "#b5653c", "#d6964f", "#eccb84"], ["#8d6a2c", "#bd9440", "#dab865", "#f0dda0"]], winter: [["#7f8fa0", "#aebac4", "#d6dbdb", "#f4f1e6"], ["#4b6058", "#74887c", "#a9b6ac", "#eceade"]] };
  const GROUND = { spring: "grass", summer: "grass", autumn: "dry", winter: "snow" };

  window.World = { TREES, GROUND, createWorld, foliage, shingles, gable, spire, N, STEP, PAGE, vec, color };
})();
