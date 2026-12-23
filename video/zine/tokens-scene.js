// The Three.js part of the tokens scene: the month dots burst, drift in depth, then gather into digits.
// The shader works out every dot's place from the time alone, so any frame can be drawn on its own.
(() => {
  const W = 1080, H = 1920, COUNT = 9000;
  const LEFT = 120, WIDTH = 748, SPACING = -0.024;
  const font = window.HEADING_FONT;

  /** Size and baseline of the digits, in px. Long totals shrink to stay in the safe area. */
  function place(digits) {
    const size = Math.min(330, Math.floor(WIDTH / Ink.headingWidth(digits, 1, SPACING)));
    return { size, baseline: 724 - (330 - size) * 0.35 };
  }

  /** The solid red digits, printed slightly out of line with the blue dots like a cheap two-colour press. */
  function print(element, digits, sizedFor = digits) {
    const { size, baseline } = place(sizedFor), { ascent, descent } = font;
    element.textContent = digits;
    element.style.fontSize = `${size}px`;
    element.style.top = `${baseline + 18 - size * (ascent + (1 - ascent - descent) / 2)}px`;
  }

  /** Where the blue dots of the digits go, in px. */
  function dotsFor(digits, sizedFor = digits) {
    const { size, baseline } = place(sizedFor), spots = [];
    let pen = LEFT;
    for (const digit of digits) {
      const p = font.points[digit];
      for (let k = 0; k < p.length; k += 2) spots.push([pen + p[k] * size, baseline - p[k + 1] * size]);
      pen += (font.widths[digit] + SPACING) * size;
    }
    return spots;
  }

  function create(canvas, digits, months) {
    const { size } = place(digits);
    const random = Ink.random(20261222);
    const { spots } = window.monthDots(months);

    const goals = dotsFor(digits);

    // World units are pixels, with the origin in the middle of the frame and y pointing up.
    const begin = new Float32Array(COUNT * 3), loose = new Float32Array(COUNT * 3), goal = new Float32Array(COUNT * 3), mix = new Float32Array(COUNT * 4);
    const put = (array, i, x, y, z) => array.set([x - W / 2, H / 2 - y, z], i * 3);
    const area = spots.reduce((sum, s) => sum + s.r ** 2, 0);
    for (let i = 0; i < COUNT; i++) {
      // Start inside a month dot, with bigger months holding more.
      let pick = random() * area, s = 0;
      while (s < spots.length - 1 && (pick -= spots[s].r ** 2) > 0) s++;
      const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * (spots[s].r * 0.94 - 8);
      const x = spots[s].x + Math.cos(angle) * reach, y = spots[s].y + Math.sin(angle) * reach;
      put(begin, i, x, y, 0);
      put(loose, i, random() * 1500 - 210, random() * 2100 - 90, (random() - 0.5) * 1300);
      // Dots that are not part of a digit settle in the ink at the bottom. Most sit low.
      const digit = i < goals.length;
      const [gx, gy] = digit ? goals[i] : [random() * W, 1080 + random() ** 0.8 * 860];
      put(goal, i, gx, gy, 0);
      const settled = digit ? (size / font.grid) * 1.55 : i % 12 ? 0 : 8 + random() * 26 * ((gy - 1080) / 860);
      mix.set([random(), random(), settled, digit ? 0 : 1], i * 4);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(begin, 3));
    geometry.setAttribute("loose", new THREE.BufferAttribute(loose, 3));
    geometry.setAttribute("goal", new THREE.BufferAttribute(goal, 3));
    geometry.setAttribute("mixer", new THREE.BufferAttribute(mix, 4)); // two random numbers, final size, 1 if not in a digit

    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, depth: { value: 2600 } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending,
      vertexShader: `
        attribute vec3 loose, goal; attribute vec4 mixer;
        uniform float time, depth;
        varying float blue, radius;
        float ease(float p) { return p * p * p * (p * (p * 6.0 - 15.0) + 10.0); }
        void main() {
          float burst = 1.0 - pow(1.0 - clamp(time / (0.7 + mixer.x * 0.5), 0.0, 1.0), 4.0);
          float gather = ease(clamp((time - 0.85 - mixer.y * 0.45) / 0.8, 0.0, 1.0));
          float air = burst * (1.0 - gather);
          vec3 p = mix(mix(position, loose, burst), goal, gather);
          float turn = air * (0.25 + time * 0.3);
          p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
          // Everything keeps breathing a little. Loose dots drift more than digit dots.
          float sway = air * 22.0 + gather * mix(0.7, 12.0, mixer.w);
          p.xy += vec2(sin(time * 1.7 + mixer.y * 40.0), cos(time * 1.3 + mixer.x * 40.0)) * sway * burst;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          float airborne = 6.0 + mixer.x * mixer.x * 26.0;
          radius = 0.5 * mix(mix(17.0, airborne, burst), mixer.z, gather) * depth / -view.z;
          gl_PointSize = radius * 2.0 + 2.0;
          // Two inks only: each dot switches at once, never through a blend.
          blue = step(0.12 + mixer.y * 0.75, time);
        }`,
      fragmentShader: `
        varying float blue, radius;
        void main() {
          float d = length(gl_PointCoord - 0.5) * (radius * 2.0 + 2.0);
          float cover = clamp(radius - d + 0.5, 0.0, 1.0) * step(0.3, radius);
          if (cover <= 0.0) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.353, 0.235), vec3(0.122, 0.208, 0.722), blue), cover);
        }`,
    });

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    const depth = material.uniforms.depth.value;
    const camera = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / depth) * 180) / Math.PI, W / H, 10, 6000);
    camera.position.z = depth;
    const dots = new THREE.Points(geometry, material);
    dots.frustumCulled = false; // the shader moves dots outside the bounds Three.js works out
    const scene = new THREE.Scene();
    scene.add(dots);

    return (t) => {
      material.uniforms.time.value = t;
      renderer.render(scene, camera);
    };
  }

  window.tokensScene = { place, print, dotsFor, create };
})();
