// Plays the scenes one after another, following the schedule from shared/content.js. A new page soaks through at every cut.
(() => {
  const { T, ease, textWidth } = window.Paint, { W, H } = window.Stage;
  const FPS = 24;

  function createFilm(canvas, content) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(1); renderer.setSize(W * window.CHRONICLE.scale, H * window.CHRONICLE.scale, false);
    renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.autoClear = false;
    const screen = new T.OrthographicCamera(0, W, 0, H, -10, 10), page = window.Stage.page(), grain = window.Stage.grain();
    const scenes = content.schedule.map(({ id, start, seconds }, i, { length }) => ({ start, seconds, last: i === length - 1, ...window.CHRONICLE_SCENES[id](content[id], seconds) }));

    let drawn = -1;
    return (seconds) => {
      // The renderer asks for every frame three times, and drawing is the slow part.
      const frame = Math.round(seconds * FPS);
      if (frame === drawn) return;
      drawn = frame;
      const t = frame / FPS, i = Math.max(0, scenes.findLastIndex((s) => s.start <= t + 0.001)), now = scenes[i];
      if (!now.stage) { now.stage = window.Stage.create(now.seconds, now); now.build(now.stage); }
      now.stage.draw(t - now.start);

      const soaking = scenes.findIndex((s, k) => k && t > s.start - 0.3 && t < s.start + 0.6), [from, to] = soaking > 0 ? [scenes[soaking - 1], scenes[soaking]] : [now, now];
      page.u.spread.value = soaking > 0 ? ease((t - to.start + 0.3) / 0.9) : 1;
      page.u.nights.value.set(from.night ? 1 : 0, to.night ? 1 : 0);
      from.washes.forEach((c, k) => page.u.before.value[k].set(c)); to.washes.forEach((c, k) => page.u.after.value[k].set(c));

      renderer.clear(); renderer.render(page.scene, screen); renderer.clearDepth();
      if (now.stage.world) { renderer.render(now.stage.world.scene, now.stage.camera); renderer.clearDepth(); }
      renderer.render(now.stage.front, screen); renderer.render(grain, screen);
    };
  }

  function addWords(stage, timeline, content) {
    for (const { id, start, seconds } of content.schedule) {
      const scene = window.CHRONICLE_SCENES[id](content[id], seconds);
      for (const { text, top, left = 120, size, width = 768, lines = 1, at, note, hot, stays } of scene.words) {
        // Notes use a narrower font than the one that is measured.
        const { rows, fitted } = window.fitLines(text, size, note ? width * 1.2 : width, lines, textWidth), block = document.createElement(note ? "p" : "h1"), words = [];
        block.className = ["words", note && "note", hot && "hot", scene.night && "night"].filter(Boolean).join(" ");
        Object.assign(block.style, { top: `${top}px`, left: `${left}px`, fontSize: `${fitted}px` });
        for (const row of rows) {
          const line = document.createElement("span");
          line.className = "line";
          row.split(" ").forEach((word, i) => { const span = document.createElement("span"); span.className = "word"; span.textContent = word; line.append(i ? " " : "", span); words.push(span); });
          block.append(line);
        }
        stage.append(block);
        timeline.fromTo(words, { opacity: 0, y: 18, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.42, stagger: Math.min(0.08, 0.5 / words.length), ease: "power2.out" }, start + at);
        if (!stays) timeline.to(block, { opacity: 0, duration: 0.16, ease: "none" }, start + seconds - 0.3);
      }
    }
  }

  window.Film = { createFilm, addWords };
})();
