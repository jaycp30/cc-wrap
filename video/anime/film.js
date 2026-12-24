// Plays the scenes one after another, following the schedule from shared/content.js. Clouds sweep past at every cut.
(() => {
  const { T, textWidth } = window.Paint, { W, H, HELP, color } = window.Stage;
  const FPS = 24, SWEEP = 0.34;

  function createFilm(canvas, content) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(1); renderer.setSize(W * window.ANIME.scale, H * window.ANIME.scale, false);
    renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.autoClear = false;
    const camera = new T.OrthographicCamera(0, W, 0, H, -10, 10);
    const scenes = content.schedule.map(({ id, start, seconds }) => ({ start, seconds, ...window.ANIME_SCENES[id](content[id], seconds) }));

    const sweep = window.Stage.create(), curtain = sweep.quad([0, 0, W, H], 0, `
      uniform float at; uniform vec3 low, high;
      void main() {
        vec2 p = place / 240.0; float slope = (place.y + place.x * 0.45) / 2406.0, lumps = 0.0, size = 1.0;
        for (int i = 0; i < 3; i++) { vec2 q = p * size + vec2(at * 1.6, float(i) * 7.0), cell = floor(q); float near = 1.0; for (int k = 0; k < 9; k++) { vec2 c = cell + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0); near = min(near, length(q - c - 0.5 - (vec2(hash(c), hash(c + 5.0)) - 0.5) * 0.7)); } lumps += (1.0 - near) / size; size *= 2.1; }
        float middle = 0.5 - at * 1.35, inside = 0.95 - abs(slope - middle) + (lumps - 1.1) * 0.16 - 0.24, a = smoothstep(0.0, 0.012, inside);
        float light = lumps * 0.55 + (0.5 - fract(slope)) * 0.2 + smoothstep(0.16, 0.0, inside) * 0.12; vec3 c = mix(low, high, smoothstep(0.5, 0.56, light) * 0.6 + smoothstep(0.7, 0.76, light) * 0.4);
        gl_FragColor = vec4(c * a, a);
      }`, { at: { value: 0 }, low: color("#aecbea"), high: color("#fffdf6") }).material.uniforms;

    let drawn = -1;
    return (seconds) => {
      // The renderer asks for every frame three times, and drawing is the slow part.
      const frame = Math.round(seconds * FPS);
      if (frame === drawn) return;
      drawn = frame;
      const t = frame / FPS, i = Math.max(0, scenes.findLastIndex((s) => s.start <= t + 0.001)), now = scenes[i];
      // A scene is painted when it is first needed.
      if (!now.stage) { now.stage = window.Stage.create(now.seconds); now.draw = now.build(now.stage); }
      now.draw(t - now.start, t);
      renderer.clear();
      renderer.render(now.stage.scene, camera);
      const cut = scenes.slice(1).find((s) => Math.abs(t - s.start) < SWEEP);
      if (!cut) return;
      const p = (t - cut.start) / SWEEP;
      curtain.at.value = Math.sign(p) * Math.abs(p) ** 1.3;
      cut.sweep.forEach((c, k) => curtain[["low", "high"][k]].value.set(c));
      sweep.move(t);
      renderer.render(sweep.scene, camera);
    };
  }

  function addWords(stage, timeline, content) {
    for (const { id, start, seconds } of content.schedule) {
      for (const { text, top, left = 120, size, width = 768, lines = 1, at, note, hot, ink, stays } of window.ANIME_SCENES[id](content[id], seconds).words) {
        const { rows, fitted } = window.fitLines(text, size, width, lines, textWidth), block = document.createElement(note ? "p" : "h1"), words = [];
        block.className = ["words", note && "note", hot && "hot", ink && "ink"].filter(Boolean).join(" ");
        Object.assign(block.style, { top: `${top}px`, left: `${left}px`, fontSize: `${fitted}px` });
        for (const row of rows) {
          const line = document.createElement("span");
          line.className = "line";
          row.split(" ").forEach((word, i) => { const span = document.createElement("span"); span.className = "word"; span.textContent = word; line.append(i ? " " : "", span); words.push(span); });
          block.append(line);
        }
        stage.append(block);
        timeline.fromTo(words, { opacity: 0, y: fitted * 0.5, scale: 0.7, rotation: -4 }, { opacity: 1, y: 0, scale: 1, rotation: 0, duration: 0.34, stagger: Math.min(0.07, 0.45 / words.length), ease: "back.out(2.2)" }, start + at);
        if (!stays) timeline.to(block, { opacity: 0, duration: 0.12, ease: "none" }, start + seconds - 0.2);
      }
    }
  }

  window.Film = { createFilm, addWords };
})();
