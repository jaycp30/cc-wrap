(() => {
  const T = window.THREE;
  const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
  const mix = (a, b, p) => a + (b - a) * p;
  const ease = (x) => { const p = clamp(x); return p * p * p * (p * (p * 6 - 15) + 10); };

  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // prepare.mjs saves the outline of every letter the film needs.
  const glyph = (char) => window.GLYPHS[char] ?? window.GLYPHS["?"];
  const textWidth = (words, size) => [...words].reduce((sum, char) => sum + glyph(char).width, 0) * size;
  const fit = (words, most, width) => Math.min(most, width / textWidth(words, 1));

  function outline(char) {
    const path = new T.ShapePath();
    for (const [command, ...points] of glyph(char).path) path[command]?.(...points);
    return path;
  }

  function lettering(words, size, depth = 0.3) {
    const shapes = [];
    let pen = 0;
    for (const char of words) {
      for (const shape of outline(char).toShapes()) {
        const move = (points) => points.map((p) => new T.Vector2((p.x + pen) * size, p.y * size));
        const { shape: edge, holes } = shape.extractPoints(6);
        const moved = new T.Shape(move(edge));
        moved.holes = holes.map((hole) => new T.Path(move(hole)));
        shapes.push(moved);
      }
      pen += glyph(char).width;
    }
    return new T.ExtrudeGeometry(shapes, { depth, bevelEnabled: false });
  }

  /** The centres of the square cells that fall inside the letters, from the left edge and the baseline. */
  function cells(words, size, step) {
    const found = [];
    let pen = 0;
    for (const char of words) {
      const edges = outline(char).subPaths.map((path) => path.getPoints(8)), wide = glyph(char).width * size;
      const inside = (x, y) => {
        let odd = false;
        for (const edge of edges) {
          for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
            const a = edge[i], b = edge[j];
            if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
          }
        }
        return odd;
      };
      for (let y = step / 2; y < size; y += step) for (let x = step / 2; x < wide; x += step) if (inside(x / size, y / size)) found.push([pen + x, y]);
      pen += wide;
    }
    return found;
  }

  const plain = (color, power = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });

  // Draws the scene, then adds glow, focus and grading in one full-size pass.
  function pipeline(canvas, camera, look) {
    const { scale, samples } = window.CINEMA, W = Math.round(1080 * scale), H = Math.round(1920 * scale);
    const renderer = new T.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.toneMapping = T.NoToneMapping;

    const target = (w, h, options = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...options });
    const full = target(W, H, { samples, depthBuffer: true, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
    const w4 = W >> 2, h4 = H >> 2, w8 = W >> 3, h8 = H >> 3;
    const soft = [target(w4, h4), target(w4, h4)], glow = [target(w8, h8), target(w8, h8)];

    const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new T.Mesh(new T.PlaneGeometry(2, 2)), stage = new T.Scene();
    stage.add(sheet);
    const pass = (uniforms, body) => new T.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 v; ${body}`,
    });
    const shrink = pass({ map: { value: null }, texel: { value: new T.Vector2() }, cut: { value: 0 } }, `
      uniform sampler2D map; uniform vec2 texel; uniform float cut;
      void main() {
        vec3 c = min(texture2D(map, v + texel).rgb, 12.0) + min(texture2D(map, v - texel).rgb, 12.0);
        c = (c + min(texture2D(map, v + texel * vec2(1, -1)).rgb, 12.0) + min(texture2D(map, v + texel * vec2(-1, 1)).rgb, 12.0)) * 0.25;
        gl_FragColor = vec4(c * (cut > 0.0 ? smoothstep(cut, cut * 2.0, max(c.r, max(c.g, c.b))) : 1.0), 1.0);
      }`);
    const blur = pass({ map: { value: null }, stride: { value: new T.Vector2() } }, `
      uniform sampler2D map; uniform vec2 stride;
      void main() {
        vec3 c = texture2D(map, v).rgb * 0.227;
        c += (texture2D(map, v + stride * 1.385).rgb + texture2D(map, v - stride * 1.385).rgb) * 0.316;
        c += (texture2D(map, v + stride * 3.231).rgb + texture2D(map, v - stride * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`);
    const grade = pass({
      map: { value: full.texture }, depth: { value: full.depthTexture }, soft: { value: soft[0].texture }, glow: { value: glow[0].texture },
      near: { value: camera.near }, far: { value: camera.far }, focus: { value: 50 }, seed: { value: 0 }, shade: { value: new T.Vector2() },
      ...Object.fromEntries(Object.entries(look).map(([name, value]) => [name, { value }])),
    }, `
      uniform sampler2D map, depth, soft, glow;
      uniform vec2 shade;
      uniform float near, far, focus, seed, focusRange, mostBlur, glowPower, vignette, grain, exposure;
      vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        float d = texture2D(depth, v).r, z = near * far / (far - d * (far - near));
        float away = clamp((abs(z - focus) - focusRange * 0.35) / focusRange, 0.0, mostBlur);
        vec3 c = mix(texture2D(map, v).rgb, texture2D(soft, v).rgb, away) + texture2D(glow, v).rgb * glowPower;
        c *= 1.0 - vignette * smoothstep(0.15, 0.75, length((v - 0.5) * vec2(0.8, 1.0)));
        // Darker behind the headline and the caption, so the words stay readable.
        c *= 1.0 - shade.x * smoothstep(0.68, 0.78, v.y) * (1.0 - 0.5 * smoothstep(0.88, 1.0, v.y));
        c *= 1.0 - shade.y * smoothstep(0.32, 0.36, v.y) * (1.0 - smoothstep(0.4, 0.45, v.y));
        c = pow(film(c * exposure), vec3(1.0 / 2.2));
        gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + seed) - 0.5) * grain, 1.0);
      }`);

    const run = (material, to) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(stage, flat); };
    const smaller = (from, to, w, h, cut) => { shrink.uniforms.map.value = from.texture; shrink.uniforms.texel.value.set(1 / w, 1 / h); shrink.uniforms.cut.value = cut; run(shrink, to); };
    const smear = ([a, b], w, h, times) => {
      for (let i = 1; i <= times; i++) {
        blur.uniforms.map.value = a.texture; blur.uniforms.stride.value.set(i / w, 0); run(blur, b);
        blur.uniforms.map.value = b.texture; blur.uniforms.stride.value.set(0, i / h); run(blur, a);
      }
    };

    return (scene, frame, focus, shade) => {
      renderer.setRenderTarget(full);
      renderer.render(scene, camera);
      smaller(full, soft[0], W, H, 0);
      smaller(soft[0], glow[0], w4, h4, 0.8);
      smear(soft, w4, h4, 1);
      smear(glow, w8, h8, 3);
      grade.uniforms.focus.value = focus;
      grade.uniforms.seed.value = (frame % 97) * 17;
      grade.uniforms.shade.value.set(...shade);
      run(grade, null);
    };
  }

  window.Kit = { T, clamp, mix, ease, random, textWidth, fit, lettering, cells, plain, pipeline };
})();
