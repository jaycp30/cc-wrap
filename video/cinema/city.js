// Everything around the blocks: sky, water, buildings, trains, traffic, cranes and drones.
(() => {
  const { T, ease, clamp, random, plain } = window.Kit, { HUB } = window.Blocks;
  const DRONES = { none: 0, galaxy: 1, helix: 2, fireworks: 3, ring: 4, flock: 5, sparks: 6 };

  // The night passes during the film. Colours: at the horizon, above it, overhead, and the sun.
  const SKIES = {
    dark: [[0.07, 0.018, 0.006], [0.012, 0.004, 0.008], [0.0006, 0.002, 0.004], [0.02, 0.008, 0.002]],
    sunset: [[1.0, 0.25, 0.09], [0.17, 0.06, 0.12], [0.008, 0.028, 0.055], [0.3, 0.126, 0.036]],
    dusk: [[0.62, 0.13, 0.12], [0.1, 0.04, 0.12], [0.006, 0.014, 0.045], [0.1, 0.03, 0.02]],
    night: [[0.05, 0.13, 0.24], [0.018, 0.035, 0.09], [0.003, 0.007, 0.022], [0, 0, 0]],
    dawn: [[1.0, 0.4, 0.26], [0.3, 0.15, 0.26], [0.025, 0.06, 0.15], [0.45, 0.22, 0.09]],
  };

  const COMMON = `
    uniform float time, pulse; uniform vec3 eye, skyLow, skyMiddle, skyHigh, sun;
    vec3 sky(vec3 d) {
      float h = max(d.y, 0.0), s = max(dot(d, vec3(0.0, 0.04994, -0.99875)), 0.0), s2 = s * s;
      vec3 c = mix(mix(skyLow, skyMiddle, smoothstep(0.0, 0.16, h)), skyHigh, smoothstep(0.08, 0.45, h));
      return c * mix(0.3, 1.0, s2 * s2) + sun * pow(s, 80.0);
    }
    vec3 haze(vec3 c, vec3 p) { vec3 d = p - eye; float l = length(d); d.y = abs(d.y); return mix(c, sky(d / l) * 0.75, 1.0 - exp(-l * l * 0.0000085)); }
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`;

  function create(scene, shared, { opening, months, tower }) {
    const next = random(11), M = new T.Matrix4(), spot = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3(), euler = new T.Euler();
    const endless = (mesh) => { mesh.frustumCulled = false; scene.add(mesh); return mesh; };

    // Windows fade to their average brightness far away, so they don't flicker.
    const building = (flip) => new T.ShaderMaterial({
      side: flip < 0 ? T.BackSide : T.FrontSide, uniforms: { ...shared, flip: { value: flip } },
      vertexShader: `
        attribute vec4 info; uniform float time, flip; varying vec3 world, out3, wall; varying vec4 kind;
        void main() {
          kind = info; out3 = normal;
          vec4 w = instanceMatrix * vec4(position, 1.0);
          w.y *= 1.0 - pow(1.0 - clamp((time - info.z) / 0.9, 0.0, 1.0), 4.0);
          wall = w.xyz; w.y *= flip; world = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        varying vec3 world, out3, wall; varying vec4 kind; ${COMMON}
        void main() {
          vec3 a = abs(out3);
          vec2 g = (a.x > a.z ? wall.zy : wall.xy) / vec2(1.5, 2.1), room = floor(g + 0.001), f = fract(g), w = fwidth(g);
          vec2 pane = smoothstep(vec2(0.16, 0.2) - w, vec2(0.16, 0.2) + w, f) * (1.0 - smoothstep(vec2(0.84, 0.72) - w, vec2(0.84, 0.72) + w, f));
          float r = hash(vec3(room, floor(kind.y * 91.0) + (a.x > 0.5 ? 7.0 : 0.0)));
          float lit = mix(pane.x * pane.y * step(r, kind.x), 0.36 * kind.x, smoothstep(0.35, 0.9, max(w.x, w.y))) * step(a.y, 0.5);
          vec3 lamp = mix(vec3(1.0, 0.4, 0.1), vec3(1.0, 0.74, 0.42), fract(r * 37.0));
          vec3 c = vec3(0.012, 0.018, 0.03) + vec3(1.0, 0.34, 0.09) * exp(-wall.y * 0.3) * 0.08 + lamp * lit * 0.75 * (1.0 + 0.5 * pulse);
          gl_FragColor = vec4(haze(c, world) * (world.y < 0.0 ? 0.7 : 1.0), 1.0);
        }`,
    });
    const houses = [], build = (x, z, w, h) => { if (Math.hypot(x, z - HUB) > 104) houses.push({ x, z, w, h, d: 7 + next() * 4, lit: 0.12 + next() * 0.32, at: opening + 0.1 + Math.max(0, -z) * 0.008 + next() * 0.5 }); };
    for (let z = 24; z > -470; z -= 13) for (let row = 0; row < 11; row++) for (const side of [-1, 1]) build(side * (31 + row * 12.5 + next() * 4), z + next() * 4, 7 + next() * 4, 5 + next() ** 2.4 * 42 + (z < -340 ? 14 : 0));
    for (let x = -30; x < 31; x += 11) for (let z = -358; z > -450; z -= 24) build(x + next() * 4, z, 9, 10 + next() ** 2 * 46);
    houses.sort((a, b) => b.z - a.z);
    const box = new T.BoxGeometry(1, 1, 1), house = box.clone().translate(0, 0.5, 0);
    const info = new Float32Array(houses.length * 4), city = endless(new T.InstancedMesh(house, building(1), houses.length)), mirrored = endless(new T.InstancedMesh(house, building(-1), houses.length));
    houses.forEach(({ x, z, w, h, d, lit, at }, i) => { M.makeScale(w, h, d).setPosition(x, 0, z); city.setMatrixAt(i, M); mirrored.setMatrixAt(i, M); info.set([lit, next(), at, 0], i * 4); });
    house.setAttribute("info", new T.InstancedBufferAttribute(info, 4));

    const carriage = new T.ShaderMaterial({
      uniforms: shared,
      vertexShader: "varying vec3 wall, world, out3; void main() { wall = position; out3 = normal; vec4 w = instanceMatrix * vec4(position, 1.0); world = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `
        varying vec3 wall, world, out3; ${COMMON}
        void main() {
          float side = step(abs(out3.y), 0.5), along = fract((abs(out3.x) > 0.5 ? wall.z : wall.x) * 5.0 + 0.5);
          float pane = step(0.16, along) * step(along, 0.84) * step(-0.08, wall.y) * step(wall.y, 0.3) * side, stripe = step(-0.3, wall.y) * step(wall.y, -0.2) * side;
          gl_FragColor = vec4(haze(vec3(0.05, 0.055, 0.07) + vec3(1.0, 0.86, 0.62) * pane * 1.5 + vec3(0.2, 0.9, 0.75) * stripe * 1.8, world), 1.0);
        }`,
    });
    // [position along the avenue, height, direction, speed]
    const LINES = [[-52, 11, 1, 34], [-82, 12, -1, 42], [-120, 7, 1, 38], [HUB - 58, 12, -1, 30], [HUB - 72, 25, 1, 36]], CARS = 9;
    const RINGS = [[18, 0.26, 1.6], [22, 0.5, -1.3], [18, 0.72, 1.8], [24, 0.9, -1.5]], RING_CARS = 12;
    const trains = endless(new T.InstancedMesh(box, carriage, LINES.length * CARS + RINGS.length * RING_CARS)), rails = new T.Group(), hoops = new T.Group();
    for (const [z, y] of LINES) { const rail = new T.Mesh(new T.BoxGeometry(260, 0.5, 3), plain("#241a1c")); rail.position.set(0, y - 1.5, z); rails.add(rail); }
    for (const [radius, up] of RINGS) { const hoop = new T.Mesh(new T.TorusGeometry(radius, 0.16, 5, 72), plain("#35c4b5", 1.1)); hoop.rotation.x = Math.PI / 2; hoop.position.set(0, up * (tower?.height ?? 0) - 1.3, HUB); hoops.add(hoop); }
    scene.add(rails, hoops);

    const cars = Array.from({ length: 170 }, () => ({ side: next() < 0.5 ? -1 : 1, from: next() * 200, speed: 22 + next() * 18, lane: next() }));
    const traffic = endless(new T.InstancedMesh(new T.BoxGeometry(0.26, 0.14, 4.2), new T.MeshBasicMaterial(), cars.length));
    cars.forEach(({ side }, i) => traffic.setColorAt(i, new T.Color(side < 0 ? "#ffd9a8" : "#ff2a12").multiplyScalar(2.6)));

    const steel = plain("#3a1c14"), beacon = plain("#ff2a12", 4);
    const cranes = Array.from({ length: 9 }, (_, i) => {
      const { x, z, h } = houses[Math.floor((0.06 + i * 0.075) * houses.length)], crane = new T.Group();
      for (const [w, tall, d, px, py, paint = steel] of [[0.7, 13, 0.7, 0, 6.5], [22, 0.6, 0.6, 6, 12.4], [2.4, 1.6, 1.6, -4, 11.8], [0.12, 7, 0.12, 13, 8.8], [0.5, 0.5, 0.5, 17, 13, beacon]]) {
        const part = new T.Mesh(box, paint);
        part.scale.set(w, tall, d); part.position.set(px, py, 0); crane.add(part);
      }
      crane.position.set(x, h, z);
      crane.userData = { turn: next() * 6, speed: (next() < 0.5 ? -1 : 1) * (0.25 + next() * 0.4) };
      scene.add(crane);
      return crane;
    });

    const COUNT = 2600, dots = new T.BufferGeometry();
    dots.setAttribute("position", new T.BufferAttribute(new Float32Array(COUNT * 3), 3));
    dots.setAttribute("seed", new T.BufferAttribute(Float32Array.from({ length: COUNT * 4 }, next), 4));
    const swarm = { modeFrom: { value: 0 }, modeTo: { value: 0 }, modeSince: { value: 0 } };
    const drones = endless(new T.Points(dots, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...shared, ...swarm, unit: { value: 1920 * window.CINEMA.scale } },
      vertexShader: `
        attribute vec4 seed; uniform float unit, modeSince; uniform int modeFrom, modeTo; varying vec3 light; ${COMMON}
        const float HUB = ${HUB}.0;
        vec4 fly(int mode) {
          float turn = seed.x * 6.2832, half2 = step(0.45, seed.x);
          if (mode == ${DRONES.galaxy}) { float wide = 8.0 + seed.y * 62.0, a = floor(seed.x * 4.0) * 1.5708 + wide * 0.09 + time * 0.55 + (seed.z - 0.5) * 0.35; return vec4(cos(a) * wide, 52.0 + sin(a) * wide * 0.42 + (seed.w - 0.5) * 5.0, HUB - 24.0 + sin(a) * wide * 0.9, 1.0); }
          if (mode == ${DRONES.helix}) { float up = seed.y * ${((tower?.height ?? 100) * 1.12).toFixed(1)}, a = up * 0.085 + time * 1.5 + half2 * 3.1416 + (seed.z - 0.5) * 0.25; return vec4(cos(a) * 29.0, up, HUB + sin(a) * 29.0, 1.0); }
          if (mode == ${DRONES.fireworks}) {
            float shell = floor(seed.x * 6.0), clock = time * 0.5 + shell / 6.0, shot = floor(clock), p = fract(clock), up = seed.y * 2.0 - 1.0, a = seed.z * 6.2832, wide = sqrt(1.0 - up * up), reach = (1.0 - pow(1.0 - p, 3.0)) * (13.0 + 7.0 * hash(vec3(shell, shot, 3.0)));
            vec3 heart = vec3((hash(vec3(shell, shot, 1.0)) - 0.5) * 62.0, 42.0 + hash(vec3(shell, shot, 2.0)) * 22.0, HUB - 28.0);
            return vec4(heart + vec3(cos(a) * wide, up, sin(a) * wide) * reach - vec3(0.0, p * p * 6.0, 0.0), (1.0 - p) * 1.6);
          }
          if (mode == ${DRONES.ring}) { float a = turn + time * 0.5, wide = 34.0 + (seed.y - 0.5) * 3.0; return vec4(cos(a) * wide, 26.0 + sin(a * 3.0 + time * 2.0) * 3.0 + sin(a) * 14.0 + (seed.w - 0.5) * 2.0, HUB - 12.0 + sin(a) * 26.0, 1.0); }
          if (mode == ${DRONES.flock}) { float a = time * 0.8 + seed.x * 2.6; vec3 lead = vec3(sin(a) * 38.0, 48.0 + sin(a * 2.3) * 9.0, HUB - 34.0 + cos(a * 0.7) * 16.0); return vec4(lead + (seed.yzw - 0.5) * vec3(13.0, 11.0, 13.0) * (1.0 + 0.6 * sin(a * 3.1)), 0.9); }
          if (mode == ${DRONES.sparks}) { float p = fract(seed.y + time * (0.12 + seed.w * 0.2)); return vec4((seed.x - 0.5) * 130.0 + sin(time + seed.z * 9.0) * 3.0, p * 75.0, HUB - 45.0 + seed.z * 60.0, sin(p * 3.1416)); }
          return vec4((seed.x - 0.5) * 90.0, 40.0 + seed.y * 30.0, HUB, 0.0);
        }
        void main() {
          vec4 p = mix(fly(modeFrom), fly(modeTo), smoothstep(0.0, 1.0, (modeSince - seed.w * 0.6) / 1.4)), v = viewMatrix * vec4(p.xyz, 1.0);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(unit * 0.55 / -v.z * (0.5 + seed.z), 1.5, 14.0 * unit / 1920.0);
          light = mix(vec3(0.35, 0.9, 1.0), vec3(1.0, 0.55, 0.22), step(0.45, seed.x)) * (0.6 + 0.4 * sin(time * 7.0 + seed.w * 40.0)) * (0.8 + pulse) * p.w;
        }`,
      fragmentShader: "varying vec3 light; void main() { float d = 1.0 - smoothstep(0.12, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(light * d * d * 1.5, 1.0); }",
    })));

    const dome = endless(new T.Mesh(new T.SphereGeometry(850, 24, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: shared,
      vertexShader: "varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }",
      fragmentShader: `varying vec3 d; ${COMMON} void main() { vec3 q = normalize(d); gl_FragColor = vec4(sky(vec3(q.x, abs(q.y), q.z)), 1.0); }`,
    })));
    dome.renderOrder = 4;
    const water = new T.Mesh(new T.PlaneGeometry(1000, 1200), new T.ShaderMaterial({
      transparent: true, uniforms: { ...shared, ring: { value: 1 }, ringAt: { value: new T.Vector2() } },
      vertexShader: "varying vec3 world; void main() { vec4 w = modelMatrix * vec4(position, 1.0); world = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `
        varying vec3 world; uniform float ring; uniform vec2 ringAt; ${COMMON}
        float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1, 0), 1.0)), f.x), mix(hash(vec3(i + vec2(0, 1), 1.0)), hash(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
        void main() {
          float ripple = noise(world.xz * vec2(0.5, 0.16) + time * 0.3), graze = 1.0 - clamp(normalize(eye - world).y * 2.0, 0.0, 1.0);
          float wave = exp(-pow((length(world.xz - ringAt) - ring * 95.0) * 0.32, 2.0)) * (1.0 - ring);
          float cover = mix(0.9, 0.42, graze) + (ripple - 0.5) * 0.3 - wave * 0.3;
          gl_FragColor = vec4(haze(vec3(0.008, 0.013, 0.022), world) + vec3(1.0, 0.5, 0.2) * wave * 1.6, clamp(cover, 0.2, 0.97));
        }`,
    }));
    water.rotation.x = -Math.PI / 2; water.position.z = -300; water.renderOrder = 5; scene.add(water);

    function train(i, x, y, z, angle, length, on) {
      trains.setMatrixAt(i, M.compose(spot.set(x, y, z), turn.setFromEuler(euler.set(0, angle, 0)), on ? size.set(length, length > 6 ? 2.6 : 1.7, length > 6 ? 2.5 : 1.6) : size.set(0, 0, 0)));
    }

    return {
      paint(from, to, p) { ["skyLow", "skyMiddle", "skyHigh", "sun"].forEach((name, i) => shared[name].value.fromArray(SKIES[from][i]).lerp(spot.fromArray(SKIES[to][i]), p)); },
      splash(age, x, z) { water.material.uniforms.ring.value = clamp(age / 1.5); water.material.uniforms.ringAt.value.set(x, z); },
      fly(from, to, since) { swarm.modeFrom.value = DRONES[from]; swarm.modeTo.value = DRONES[to]; swarm.modeSince.value = since; drones.visible = Boolean(DRONES[from] || DRONES[to]); },
      draw(t, low) {
        const awake = t > opening, avenue = awake && t < months, ringing = tower && t > tower.from + 1.4 && t < tower.till;
        city.visible = awake; mirrored.visible = awake && low; rails.visible = trains.visible = t > opening + 0.6; hoops.visible = Boolean(ringing);
        rails.children.forEach((rail, i) => { rail.visible = avenue || i > 2; });
        let i = 0;
        LINES.forEach(([z, y, way, speed], line) => { for (let car = 0; car < CARS; car++) train(i++, way * ((((t - opening - 0.4) * speed + 440 - car * 10.4) % 200) - 100), y, z, 0, 9.8, avenue || line > 2); });
        RINGS.forEach(([radius, up, speed]) => { for (let car = 0; car < RING_CARS; car++) { const a = t * speed + car * (4.4 / radius) + (car > 5 ? Math.PI * 0.7 : 0); train(i++, Math.sin(a) * radius, up * (tower?.height ?? 0), HUB + Math.cos(a) * radius, a, 4.1, ringing); } });
        trains.instanceMatrix.needsUpdate = true;
        traffic.visible = t > opening + 0.4 && t < months + 2;
        cars.forEach(({ side, from, speed, lane }, car) => traffic.setMatrixAt(car, M.makeTranslation(side * (1.5 + lane * 5), 0.5, 20 - ((((from - side * speed * t) % 200) + 200) % 200))));
        traffic.instanceMatrix.needsUpdate = true;
        cranes.forEach((crane) => { crane.visible = t > opening + 1.3; crane.rotation.y = crane.userData.turn + t * crane.userData.speed; });
      },
      sky: ease,
    };
  }

  window.City = { COMMON, create };
})();
