// A stage is one tiled map, the labels that follow it, and the page behind them.
(() => {
  const { T, clamp, mix, ease, random, board, once } = window.Paint;
  const { createWorld, foliage, N, STEP, vec } = window.World;
  const W = 1080, H = 1920, INK = "#3a2a1a", RISE = 1.15, SINK = 0.36;
  const out = (x) => 1 - (1 - clamp(x)) ** 3;
  const kept = new Map();
  const smooth = (canvas) => { if (kept.has(canvas)) return kept.get(canvas); const map = new T.CanvasTexture(canvas); map.flipY = false; map.colorSpace = T.NoColorSpace; map.generateMipmaps = false; map.minFilter = T.LinearFilter; kept.set(canvas, map); return map; };
  const flat = new T.PlaneGeometry(1, 1);

  /** Paints with an ink outline. shape(fill, path, line) fills a path and draws round it. */
  function draw(w, h, paint) {
    const [canvas, pen] = board(w, h);
    pen.lineJoin = pen.lineCap = "round"; pen.lineWidth = 5; pen.strokeStyle = INK;
    paint(pen, (fill, path, line = true) => { pen.beginPath(); path(pen); pen.fillStyle = fill; pen.fill(); if (line) pen.stroke(); });
    return canvas;
  }

  function create(seconds, { night = false, last = false } = {}) {
    const front = new T.Scene(), sprites = [], moves = [], camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const stage = { seconds, front, camera, night, world: null };

    stage.map = (config, view) => { stage.world = createWorld(config); stage.view = { el: 31, x: 510, y: 1100, rise: RISE, ...view }; stage.world.shared.dusk.value = night ? 1 : 0; return stage.world; };
    stage.each = (move) => moves.push(move);

    /** A flat picture in front of the map. `follow` is a place on the map that it stays with. */
    stage.sprite = (canvas, wide, { x = 0, y = 0, follow, at = 0.5, rise = 22, order = 1, stays = false } = {}) => {
      const body = new T.Mesh(flat, new T.MeshBasicMaterial({ map: smooth(canvas), transparent: true, side: T.DoubleSide, depthTest: false }));
      body.renderOrder = order; body.scale.set(wide, (wide * canvas.height) / canvas.width, 1); front.add(body);
      const sprite = { body, x, y, follow, at, rise, stays, grow: 1, wide, tall: (wide * canvas.height) / canvas.width };
      sprites.push(sprite);
      return sprite;
    };
    /** A list that is written from the top down. */
    stage.scroll = (canvas, wide, { x, y, at = 0.4, long = 1.6 }) => {
      const tall = (wide * canvas.height) / canvas.width, u = { map: { value: smooth(canvas) }, shown: { value: 0 } };
      const body = new T.Mesh(new T.PlaneGeometry(wide, tall).translate(x + wide / 2, y + tall / 2, 0), new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthTest: false, uniforms: u, vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D map; uniform float shown; varying vec2 v; void main() { vec4 c = texture2D(map, v); if (v.y > shown) discard; gl_FragColor = c; }" }));
      body.renderOrder = 1; front.add(body);
      moves.push((t, leave) => { u.shown.value = 1.001 * (1 - (1 - clamp((t - at) / long)) ** 2) * (1 - ease(leave)); });
      return { tall, shown: u.shown };
    };

    stage.hero = (wide, pose, { late = 0 } = {}) => {
      const [canvas, pen] = board(520, 520), card = stage.world.card(canvas, [0, 0, 0], wide, { late, leanX: 0.115 });
      moves.push((t) => {
        const { at, lift = 0, show = 1, lit = night ? 0.45 : 0, ...rest } = pose(t), big = wide * show;
        card.mesh.visible = show > 0.02; card.u.wide.value = big; card.u.tall.value = big * 1.18; card.u.lit.value = lit;
        card.u.at.value.set(at.x, at.y - big * 0.182 + lift, at.z);
        window.drawSquire(pen, t, { look: 1, ...rest }); card.map.needsUpdate = true;
      });
      return card;
    };

    /** Sparks and letters of light that float up. */
    stage.motes = ({ at, count = 160, wide = 2.2, high = 4.6, power = () => 1, tint = ["#ffb347", "#fff2bf"], size = 1 }) => {
      const next = random(count + 7), seeds = Float32Array.from({ length: count * 4 }, next), dust = new T.InstancedBufferGeometry();
      for (const n of ["position", "uv"]) dust.setAttribute(n, flat.getAttribute(n)); dust.setIndex(flat.index); dust.setAttribute("seed", new T.InstancedBufferAttribute(seeds, 4));
      const u = { ...stage.world.shared, power: { value: 0 }, base: { value: at }, reach: { value: new T.Vector3(wide, high, size) }, low: { value: new T.Color(tint[0]) }, light: { value: new T.Color(tint[1]) } };
      const body = new T.Mesh(dust, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: u, vertexShader: "attribute vec4 seed; uniform float time, turn, power; uniform vec3 base, reach; varying vec2 v; varying float a; void main() { v = uv - 0.5; float life = fract(time * (0.22 + seed.z * 0.3) + seed.w), r = 0.3 + (reach.x - 0.3) * sqrt(seed.x), an = seed.y * 6.283 + time * 0.5 + life * 1.3; r *= 1.0 - life * 0.45; vec3 p = base + vec3(cos(an) * r, life * reach.y, sin(an) * r); vec3 side = vec3(cos(turn), 0.0, -sin(turn)); float s = (0.07 + 0.13 * seed.z) * (1.0 - life * 0.6) * reach.z; a = power * smoothstep(0.0, 0.1, life) * (1.0 - life); gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * s + vec3(0.0, position.y * s * 1.18, 0.0), 1.0); }", fragmentShader: "uniform vec3 low, light; varying vec2 v; varying float a; void main() { vec2 q = abs(v) * 2.0; float star = max(0.0, 1.0 - q.x - q.y) + 0.5 * exp(-dot(v, v) * 26.0); gl_FragColor = vec4(mix(low, light, clamp(star, 0.0, 1.0)) * star * a * 1.5, 1.0); }" }));
      body.frustumCulled = false; body.renderOrder = 5; stage.world.scene.add(body);
      moves.push((t, leave) => { u.power.value = power(t) * (1 - leave); });
    };
    stage.beam = ({ at, wide = 4.4, high = 7, power }) => {
      const u = { ...stage.world.shared, power: { value: 0 }, base: { value: at }, reach: { value: new T.Vector2(wide, high) } };
      const body = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: u, vertexShader: "uniform float turn; uniform vec3 base; uniform vec2 reach; varying vec2 v; void main() { v = uv; vec3 p = base + vec3(cos(turn), 0.0, -sin(turn)) * position.x * reach.x + vec3(0.0, position.y * reach.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }", fragmentShader: `${N} uniform float time, power; varying vec2 v; void main() { float x = v.x * 2.0 - 1.0, ray = smoothstep(0.35, 0.8, soft(vec2(v.x * 11.0, time * 0.9))) * 0.7 + 0.3; gl_FragColor = vec4(vec3(1.0, 0.72, 0.34) * ray * pow(clamp(1.0 - v.y, 0.0, 1.0), 1.6) * (1.0 - x * x) * 0.3 * power, 1.0); }` }));
      body.frustumCulled = false; body.renderOrder = 4; stage.world.scene.add(body);
      moves.push((t, leave) => { u.power.value = power(t) * (1 - leave); });
    };
    /** Petals, leaves or snow drifting over the page. They shrink away next to the words, which end at `clear`. */
    stage.drift = (colors, count, clear = 480) => {
      const next = random(count * 3 + 1), leaf = colors.map((c) => draw(40, 40, (pen, shape) => { pen.lineWidth = 2.5; shape(c, (p) => { p.moveTo(6, 30); p.quadraticCurveTo(6, 6, 34, 8); p.quadraticCurveTo(34, 32, 6, 30); }); }));
      const list = Array.from({ length: count }, (_, i) => { const sprite = stage.sprite(leaf[i % leaf.length], 14 + next() * 16, { at: 0, rise: 0, order: 3 }); return { sprite, x: next(), y: next(), pace: 60 + next() * 70, turn: next() * 6 }; });
      moves.push((t) => { for (const { sprite, x, y, pace, turn } of list) { const fall = (y * 2100 + t * pace) % 2100; sprite.x = ((x * 1240 + fall * 0.22 + Math.sin(t * 1.3 + turn) * 26) % 1240) - 80; sprite.y = fall - 90; sprite.grow = clamp(Math.max(100 - sprite.x, sprite.x - 900, 270 - sprite.y, sprite.y - clear) / 40); sprite.body.rotation.z = turn + Math.sin(t * 1.7 + turn) * 0.9; } });
    };

    const right = new T.Vector3(), above = new T.Vector3();
    const project = (p) => [stage.view.x + stage.zoom * p.dot(right), stage.view.y - stage.zoom * p.dot(above)];
    stage.draw = (t) => {
      const leave = last ? 0 : clamp((t - (seconds - SINK)) / (SINK - 0.02));
      if (stage.world) {
        const { turn, zoom, el, x, y, rise } = stage.view, { shared } = stage.world;
        const az = ((mix(turn[0], turn[1], ease((t - 0.2) / 2.6)) + Math.min(t, 8) * 0.7) * Math.PI) / 180, up = (el * Math.PI) / 180;
        stage.zoom = mix(zoom[0], zoom[1], ease(t / 4));
        Object.assign(camera, { left: -x / stage.zoom, right: (W - x) / stage.zoom, top: y / stage.zoom, bottom: -(H - y) / stage.zoom });
        camera.position.set(Math.sin(az) * Math.cos(up) * 60, Math.sin(up) * 60, Math.cos(az) * Math.cos(up) * 60); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
        right.set(Math.cos(az), 0, -Math.sin(az)); above.set(-Math.sin(az) * Math.sin(up), Math.cos(up), -Math.cos(az) * Math.sin(up));
        shared.turn.value = az; shared.time.value = t; shared.up.value = clamp(t / rise) * (1 - leave);
      }
      for (const move of moves) move(t, leave);
      for (const s of sprites) {
        const p = out((t - s.at) / 0.4), shown = p * (s.stays ? 1 : 1 - ease(leave * 1.6)), [fx, fy] = s.follow ? project(s.follow) : [0, 0];
        s.body.visible = shown > 0.01; s.body.material.opacity = shown;
        s.body.position.set(fx + s.x, fy + s.y + (1 - p) * s.rise, 0); s.body.scale.set(s.wide * s.grow, s.tall * s.grow, 1);
      }
    };
    return stage;
  }

  const tree = (season, i) => once(`tree ${season} ${i % 4}`, () => foliage(window.World.TREES[season][i % 2], 5 + (i % 4)));
  /** Trees are [x, z, width] in tiles. */
  const plant = (world, season, trees) => trees.forEach(([x, z, wide], i) => { const s = world.spot(x, z); world.card(tree(season, i), [s.x, s.y - 0.04, s.z], wide, { sway: 0.025 }); });

  const tuft = (flower, blade = "#7d9560") => once(`tuft ${flower} ${blade}`, () => { const [c, pen] = board(90, 80); pen.lineCap = "round"; for (const [tone, w] of [[INK, 8], [blade, 4.5]]) { pen.strokeStyle = tone; pen.lineWidth = w; for (const [x, h] of [[-24, 40], [-11, 58], [3, 64], [16, 52], [28, 36]]) { pen.beginPath(); pen.moveTo(45 + x * 0.35, 76); pen.quadraticCurveTo(45 + x * 0.5, 76 - h * 0.6, 45 + x, 76 - h); pen.stroke(); } } if (flower) for (const [x, y] of [[24, 28], [50, 16], [70, 34]]) { pen.beginPath(); pen.arc(x, y, 8, 0, 7); pen.fillStyle = flower; pen.strokeStyle = INK; pen.lineWidth = 3; pen.fill(); pen.stroke(); } return c; });
  const TUFTS = { spring: [[], ["#c97b76"], ["#f0e4c0"]], summer: [[], ["#e0b34f"], ["#f0e4c0"]], autumn: [["", "#b08a48"], ["#b56a4c", "#b08a48"], ["", "#94763c"]], winter: [["", "#a9b6ac"], ["", "#8fa0a0"], ["", "#b9b39c"]] };
  function scatter(world, types, season, count, seed, free = () => true) {
    const next = random(seed), kinds = TUFTS[season].map((k) => tuft(...k));
    for (let i = 0; i < count; i++) { const x = Math.floor(next() * types[0].length), z = Math.floor(next() * types.length), dx = (next() - 0.5) * 0.7, dz = (next() - 0.5) * 0.7; if (types[z][x] !== window.World.GROUND[season] || !free(x, z)) continue; const s = world.spot(x, z); world.card(kinds[i % 3], [s.x + dx, s.y, s.z + dz], 0.4, { sway: 0.05, late: 0.9 }); }
  }

  /** The old page. While a scene changes, the next page soaks through from the middle. */
  function page() {
    const scene = new T.Scene(), map = smooth(pageArt()), set = () => ["#8fa882", "#c8a35c", "#7e96a8"].map((c) => new T.Color(c));
    const u = { art: { value: map }, spread: { value: 1 }, nights: { value: new T.Vector2() }, middle: { value: new T.Vector2(540, 1080) }, before: { value: set() }, after: { value: set() } };
    scene.add(new T.Mesh(new T.PlaneGeometry(W, H).translate(W / 2, H / 2, 0), new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, uniforms: u, vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: `${N} uniform sampler2D art; uniform float spread; uniform vec2 middle, nights; uniform vec3 before[3], after[3]; varying vec2 p;
      void main() { vec2 q = p / 1080.0; float fibre = rough(p / 7.0) * 0.5 + rough(vec2(p.x / 60.0, p.y / 5.0)) * 0.5;
        float far = length((p - middle) / vec2(1.0, 1.25)) / 1080.0 + (rough(q * 4.0) - 0.5) * 0.5 + (rough(q * 17.0) - 0.5) * 0.1, reach = spread * 1.75 - 0.3, wet = smoothstep(reach, reach - 0.05, far), rim = smoothstep(0.1, 0.0, abs(far - reach + 0.02)) * step(0.01, spread) * (1.0 - smoothstep(0.85, 1.0, spread)), night = mix(nights.x, nights.y, wet);
        vec3 c = mix(${vec("#dcc99f")}, ${vec("#f6eed9")}, 0.45 + 0.55 * rough(q * 3.2)); c -= (fibre - 0.5) * 0.05;
        float a = smoothstep(0.75, 0.1, length((q - vec2(0.05, 0.2)) * vec2(1.0, 1.3)) + (rough(q * 5.0) - 0.5) * 0.5), b = smoothstep(0.7, 0.1, length(q - vec2(1.0, 0.75)) + (rough(q * 5.0 + 9.0) - 0.5) * 0.5), d = smoothstep(0.7, 0.1, length(q - vec2(0.1, 1.6)) + (rough(q * 5.0 + 19.0) - 0.5) * 0.5);
        c = mix(c, mix(before[0], after[0], wet), a * 0.3); c = mix(c, mix(before[1], after[1], wet), b * 0.3); c = mix(c, mix(before[2], after[2], wet), d * 0.3);
        vec2 edge = min(p, vec2(1080.0, 1920.0) - p); float burn = smoothstep(120.0, 0.0, min(edge.x, edge.y) + (rough(p / 60.0) - 0.5) * 90.0); c = mix(c, ${vec("#a37c4c")}, burn * 0.5);
        vec3 dark = mix(${vec("#27305c")}, ${vec("#5a5480")}, clamp(rough(q * 3.0 + 4.0) * 1.3 - 0.3, 0.0, 1.0)); dark = mix(dark, ${vec("#b0705a")}, smoothstep(0.62, 0.0, length((p - middle) / 1080.0)) * 0.45); dark -= (fibre - 0.5) * 0.06;
        c = mix(c, dark, night * 0.94); c = mix(c, mix(after[1] * 0.75, ${vec("#2a2750")}, nights.y), rim * mix(0.55, 0.4, nights.y));
        vec4 ink = texture2D(art, p / vec2(1080.0, 1920.0)); c = mix(c, mix(${vec("#3a2a1a")}, ${vec("#e8c98c")}, night), ink.a * mix(1.0, 0.7, night)); gl_FragColor = vec4(c, 1.0); }` })));
    return { scene, u };
  }
  function grain() {
    const scene = new T.Scene();
    scene.add(new T.Mesh(new T.PlaneGeometry(W, H).translate(W / 2, H / 2, 0), new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: T.MultiplyBlending, premultipliedAlpha: true, vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: `${N} varying vec2 p; void main() { float g = rough(p / 3.2) * 0.6 + rough(p / 11.0) * 0.4, pool = rough(p / 170.0); gl_FragColor = vec4(vec3(0.90 + g * 0.17 + (pool - 0.5) * 0.07), 1.0); }` })));
    return scene;
  }

  function pageArt() {
    const [canvas, pen] = board(W, H), next = random(12);
    pen.strokeStyle = INK; pen.lineCap = "round"; pen.lineJoin = "round";
    pen.globalAlpha = 0.55; pen.lineWidth = 3; pen.strokeRect(34, 34, W - 68, H - 68); pen.globalAlpha = 0.3; pen.lineWidth = 1.6; pen.strokeRect(46, 46, W - 92, H - 92);
    pen.globalAlpha = 0.34; pen.lineWidth = 2.6;
    const peak = (x, y, s) => { pen.beginPath(); pen.moveTo(x - s, y); pen.quadraticCurveTo(x - s * 0.3, y - s * 0.8, x, y - s * 1.15); pen.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y); pen.stroke(); for (let i = 1; i < 5; i++) { pen.beginPath(); pen.moveTo(x + s * i * 0.14, y - s * (1.05 - i * 0.2)); pen.lineTo(x + s * (i * 0.14 - 0.1), y - s * (0.6 - i * 0.12)); pen.stroke(); } };
    for (let i = 0; i < 9; i++) peak(110 + i * 38 + next() * 18, 1690 + next() * 60, 26 + next() * 20);
    for (let i = 0; i < 5; i++) peak(800 + i * 40 + next() * 10, 180 + next() * 50, 22 + next() * 16);
    pen.setLineDash([3, 15]); pen.beginPath(); pen.moveTo(150, 1610); pen.bezierCurveTo(320, 1480, 560, 1800, 820, 1610); pen.stroke(); pen.setLineDash([]);
    for (let k = 0; k < 4; k++) { pen.globalAlpha = 0.3 - k * 0.065; pen.beginPath(); for (let x = 46; x < 420; x += 12) { const y = 250 - k * 13 + Math.sin(x * 0.021) * 34 - x * 0.32 + Math.sin(x * 0.09) * 7; pen[x === 46 ? "moveTo" : "lineTo"](x, y); } pen.stroke(); }
    pen.save(); pen.translate(870, 1720); pen.globalAlpha = 0.46; pen.lineWidth = 2.4;
    for (const r of [96, 88, 52]) { pen.beginPath(); pen.arc(0, 0, r, 0, 7); pen.stroke(); }
    for (let i = 0; i < 16; i++) { const r = i % 4 === 0 ? 128 : i % 2 === 0 ? 86 : 52; pen.save(); pen.rotate((i * Math.PI) / 8); pen.beginPath(); pen.moveTo(0, -r); pen.lineTo(-11, -20); pen.lineTo(0, 0); pen.closePath(); pen.stroke(); pen.fillStyle = INK; pen.beginPath(); pen.moveTo(0, -r); pen.lineTo(11, -20); pen.lineTo(0, 0); pen.closePath(); pen.fill(); pen.restore(); }
    pen.restore();
    return canvas;
  }

  window.Stage = { W, H, INK, STEP, create, draw, plant, scatter, page, grain, out };
})();
