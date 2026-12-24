// The same blocks make every scene. Each scene is a list of places, and the graphics program flies
// every block from its place in one scene to its place in the next.
(() => {
  const { T, random } = window.Kit;
  const COUNT = 7000, HUB = -250, WHEEL_Y = 23.4;

  // How a block moves once it has landed.
  const KIND = { still: 0, orbit: 1, wheel: 2, stream: 3, exhaust: 4, rise: 5, head: 6, bob: 7, floor: 8, rain: 9 };
  // The shape of the swarm between two scenes.
  const TRAVEL = { burst: 0, tunnel: 1, helix: 2, fountain: 3, sphere: 4, ribbon: 5 };

  const color = (hex) => new T.Color(hex).toArray();
  const PAINT = Object.fromEntries(Object.entries({
    amber: "#ff9a3d", cream: "#ffdca6", coral: "#ff5a2b", pink: "#ff3f5e", teal: "#35c4b5", sky: "#7cc8ff", gold: "#ffb02e", slate: "#33415f",
  }).map(([name, hex]) => [name, color(hex)]));

  function lamp(next) {
    if (next() > 0.93) return color("#59dcf2");
    const [a, b] = [color("#ff6a22"), color("#ffd08a")], p = next();
    return a.map((v, i) => v + (b[i] - v) * p);
  }

  /** One place: position, size, colour, when it lands, how it moves and how bright it is. */
  const place = (x, y, z, size, paint, { delay = 0, kind = "still", a = 0, b = 0, power = 1 } = {}) => [x, y, z, size, ...paint, delay, KIND[kind], a, b, power];

  const sorted = (count, next) => {
    const list = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  };

  function table(formations) {
    const data = new Float32Array(COUNT * 4 * 3 * formations.length);
    formations.forEach(({ places, spare }, scene) => {
      const next = random(900 + scene), order = scene ? sorted(COUNT, next) : null;
      for (let i = 0; i < COUNT; i++) {
        const at = order ? order[i] : i, spot = places[at] ?? spare(next, at - places.length);
        for (let row = 0; row < 3; row++) data.set(spot.slice(row * 4, row * 4 + 4), ((scene * 3 + row) * COUNT + i) * 4);
      }
    });
    const texture = new T.DataTexture(data, COUNT, formations.length * 3, T.RGBAFormat, T.FloatType);
    texture.needsUpdate = true;
    return texture;
  }

  // Only the three faces turned to the camera are drawn, so a block costs 6 triangles.
  function threeFaces() {
    const position = [], normal = [], uv = [], index = [];
    [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(([out, across, up], face) => {
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[out] = 0.5; p[across] = s / 2; p[up] = t / 2; n[out] = 1;
        position.push(...p); normal.push(...n); uv.push(s, t);
      }
      index.push(...[0, 1, 2, 0, 2, 3].map((corner) => face * 4 + corner));
    });
    const geometry = new T.InstancedBufferGeometry();
    geometry.instanceCount = COUNT;
    geometry.setIndex(index);
    geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return geometry;
  }

  function create(formations, births, shared, common) {
    const geometry = threeFaces(), next = random(5), dice = Float32Array.from({ length: COUNT * 2 }, next);
    geometry.setAttribute("born", new T.InstancedBufferAttribute(births, 4)); // where the block split off, and when
    geometry.setAttribute("dice", new T.InstancedBufferAttribute(dice, 2));
    const uniforms = {
      ...shared, film: { value: table(formations) }, from: { value: 0 }, to: { value: 0 }, since: { value: 0 }, flight: { value: 1 }, travel: { value: 0 },
      // Turn of the wheel, height of the rocket, turn of the head, wink.
      was: { value: new T.Vector4() }, now: { value: new T.Vector4() },
    };

    const material = (flip) => new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { ...uniforms, flip: { value: flip } },
      vertexShader: `
        precision highp sampler2D;
        attribute vec4 born; attribute vec2 dice;
        uniform sampler2D film; uniform int from, to, travel; uniform float since, flight, flip; uniform vec4 was, now;
        varying vec3 world, paint; varying vec2 face; varying float shade, power;
        ${common}
        const float HUB = ${HUB}.0, WHEEL = ${WHEEL_Y};
        struct Spot { vec3 at; float size; vec3 paint; float delay; vec2 turn; float power; };

        Spot spot(int scene, vec4 pose) {
          vec4 a = texelFetch(film, ivec2(gl_InstanceID, scene * 3), 0), b = texelFetch(film, ivec2(gl_InstanceID, scene * 3 + 1), 0), c = texelFetch(film, ivec2(gl_InstanceID, scene * 3 + 2), 0);
          Spot s = Spot(a.xyz, a.w, b.rgb, b.w, vec2(0.0), c.w);
          int kind = int(c.x + 0.5);
          if (kind == ${KIND.orbit}) { float angle = a.x + time * c.y; s.at = vec3(c.z + cos(angle) * a.z, a.y, HUB + sin(angle) * a.z); }
          if (kind == ${KIND.wheel}) { float co = cos(pose.x), si = sin(pose.x); vec2 arm = a.xy - vec2(0.0, WHEEL); s.at.xy = vec2(0.0, WHEEL) + vec2(arm.x * co - arm.y * si, arm.x * si + arm.y * co); s.turn.x = c.y + pose.x; }
          if (kind == ${KIND.stream}) { float along = fract(a.x + time * c.y); s.at.x = mix(c.z, 17.0, along); s.size *= smoothstep(0.0, 0.06, along); }
          if (kind == ${KIND.exhaust}) { float fall = fract(a.x + time * c.y); float wide = 1.5 + fall * a.z; s.at = vec3(cos(c.z) * wide, max(0.4, a.y + pose.y - fall * 34.0), HUB + sin(c.z) * wide); s.size *= (1.0 - fall) * smoothstep(0.0, 1.5, pose.y + 0.35); s.power *= 1.6 - fall; }
          if (kind == ${KIND.rise}) s.at.y += pose.y;
          if (kind == ${KIND.head}) { float co = cos(pose.z), si = sin(pose.z); vec2 arm = vec2(a.x, a.z - HUB); s.at.xz = vec2(arm.x * co + arm.y * si, HUB - arm.x * si + arm.y * co); s.at.y += sin(time * 2.1) * 0.5; s.turn.y = pose.z; s.power = mix(s.power, 0.1, c.y * pose.w); }
          if (kind == ${KIND.bob}) s.at.y += sin(time * 1.7 + c.y) * 0.28;
          if (kind == ${KIND.floor}) {
            float h = 0.5 + 0.5 * sin(length(a.xz - vec2(0.0, HUB)) * 0.34 - time * 6.2832);
            if (c.z > 0.5) h = 0.5 + 0.5 * sin(a.x * 0.2 + time * 3.1416) * sin(a.z * 0.26 - time * 3.1416);
            if (c.z > 1.5) { float bar = fract(sin(floor(a.x / 4.6) * 12.99) * 437.5); h = abs(sin(time * (2.0 + bar * 3.0) + bar * 6.28)) * (0.55 + 0.45 * pulse) * smoothstep(-22.0, 26.0, HUB + 42.0 - a.z); }
            s.at.y += h * c.y; s.power = mix(0.12, s.power, h * h);
          }
          if (kind == ${KIND.rain}) { float fall = fract(a.y + time * c.y); s.at.y = mix(58.0, -1.0, fall); s.at.x += sin(time * 1.6 + c.z) * 1.6; s.turn = vec2(time * 2.2 + c.z, time * 1.7 + c.z * 2.0); }
          return s;
        }

        float glide(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }

        vec3 swarm(vec3 p, float e, float r, float q) {
          float around = r * 6.2832;
          if (travel == ${TRAVEL.burst}) return p + vec3((r - 0.5) * 26.0, 10.0 + q * 20.0, 0.0) * e;
          if (travel == ${TRAVEL.tunnel}) { around += time * 3.2; return mix(p, vec3(cos(around) * (12.0 + q * 13.0), 16.0 + sin(around) * (10.0 + q * 10.0), p.z), e * 0.92); }
          if (travel == ${TRAVEL.helix}) { around += time * 2.6; float wide = 16.0 + 14.0 * q; return mix(p, vec3(cos(around) * wide, p.y, HUB + sin(around) * wide), e * 0.85); }
          if (travel == ${TRAVEL.fountain}) return p + vec3((r - 0.5) * 46.0, 14.0 + q * 28.0, (fract(r * 7.7) - 0.6) * 40.0) * e;
          if (travel == ${TRAVEL.sphere}) { around += time * 1.8; float up = q * 2.0 - 1.0, wide = sqrt(1.0 - up * up); return mix(p, vec3(0.0, 21.0, HUB) + vec3(cos(around) * wide, up, sin(around) * wide) * 17.0, e * 0.93); }
          float along = r * 5.0 + time * 1.3; vec3 ribbon = vec3(sin(along) * 24.0, 21.0 + sin(along * 1.6) * 13.0, HUB + cos(along * 0.8) * 22.0);
          return mix(p, ribbon + (vec3(q, fract(q * 7.0), fract(q * 13.0)) - 0.5) * 8.0, e * 0.93);
        }

        mat3 spin(vec3 axis, float angle) {
          float c = cos(angle), s = sin(angle);
          return mat3(c) + (1.0 - c) * outerProduct(axis, axis) + s * mat3(0.0, axis.z, -axis.y, -axis.z, 0.0, axis.x, axis.y, -axis.x, 0.0);
        }

        void main() {
          float r = dice.x, q = dice.y;
          Spot a = spot(from, was), b = spot(to, now);
          float split = 1.0;
          if (from == 0) { split = clamp((time - born.w) / 0.13, 0.0, 1.0); split = 1.0 - (1.0 - split) * (1.0 - split); a.at = mix(born.xyz, a.at, split); a.size *= step(born.w, time) * mix(0.5, 1.0, split); }
          float k = from == to ? 1.0 : glide((since - b.delay - r * 0.18) / flight), e = from == to ? 0.0 : sin(3.14159 * k);
          if (from == 0 && to == 0) k = 0.0;

          vec3 centre = swarm(mix(a.at, b.at, k), e, r, q);
          float size = mix(a.size, b.size, k);
          vec2 turn = mix(a.turn, b.turn, k);
          mat3 pose = spin(vec3(0.0, 1.0, 0.0), turn.y) * spin(vec3(0.0, 0.0, 1.0), turn.x);
          if (e > 0.0) pose = spin(normalize(vec3(r - 0.5, q - 0.4, 0.35)), 6.28318 * floor(1.0 + r * 3.0) * k) * pose;
          vec3 toEye = (vec3(eye.x, eye.y * flip, eye.z) - centre) * pose, side = vec3(toEye.x < 0.0 ? -1.0 : 1.0, toEye.y < 0.0 ? -1.0 : 1.0, toEye.z < 0.0 ? -1.0 : 1.0);
          world = centre + pose * (position * side * size);
          vec3 out3 = pose * (normal * side);
          world.y = max(world.y, 0.02) * flip;
          face = uv;
          shade = 0.2 + 0.75 * abs(out3.z) + 0.3 * max(out3.y, 0.0);
          paint = mix(a.paint, b.paint, clamp(k * 3.0, 0.0, 1.0));
          float wave = pulse * (0.5 + 0.5 * sin(centre.y * 0.35 - time * 9.0 + r));
          power = mix(a.power, b.power, k) * (1.0 + 0.45 * wave) + e * 0.25 + (1.0 - split) * 2.0;
          if (abs(out3.y) > 0.8) power *= 0.4;
          gl_Position = size < 0.01 ? vec4(0.0, 0.0, -9.0, 1.0) : projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: `
        varying vec3 world, paint; varying vec2 face; varying float shade, power;
        ${common}
        void main() {
          vec2 a = abs(face), w = fwidth(face) * 0.8, edge = 1.0 - smoothstep(vec2(0.8) - w, vec2(0.8) + w, a);
          float pane = mix(edge.x * edge.y, 0.64, clamp(max(w.x, w.y) * 1.6 - 0.2, 0.0, 1.0));
          vec3 c = vec3(0.018, 0.022, 0.034) + paint * (0.05 + pane * power * shade * (1.0 - 0.25 * length(face)));
          gl_FragColor = vec4(haze(c, world) * (world.y < 0.0 ? 0.7 : 1.0), 1.0);
        }`,
    });

    const blocks = new T.Mesh(geometry, material(1)), mirrored = new T.Mesh(geometry, material(-1));
    blocks.frustumCulled = mirrored.frustumCulled = false;
    return { blocks, mirrored, uniforms };
  }

  window.Blocks = { COUNT, HUB, WHEEL_Y, TRAVEL, PAINT, lamp, place, create };
})();
