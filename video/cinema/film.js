// Joins the scenes into one unbroken shot, following the schedule from shared/content.js.
(() => {
  const { T, clamp, mix, ease, textWidth, pipeline } = window.Kit;
  const FPS = 24;

  function createFilm(canvas, content) {
    const camera = new T.PerspectiveCamera(48, 1080 / 1920, 0.5, 900), scene = new T.Scene();
    const draw = pipeline(canvas, camera, { focusRange: 240, mostBlur: 0.55, glowPower: 0.6, vignette: 0.55, grain: 0.006, exposure: 0.92 });
    const shared = { time: { value: 0 }, pulse: { value: 0 }, eye: { value: camera.position } };
    for (const name of ["skyLow", "skyMiddle", "skyHigh", "sun"]) shared[name] = { value: new T.Vector3() };

    const scenes = content.schedule.map(({ id, start, seconds }) => ({ id, start, seconds, end: start + seconds, stay: 0.05, shade: [0.62, 0.3], pose: () => [0, 0, 0, 0], ...window.SCENE_MAKERS[id](content[id], seconds) }));
    const find = (id) => scenes.find((s) => s.id === id), tower = find("models");
    const { blocks, mirrored, uniforms } = window.Blocks.create(scenes, scenes[0].births, shared, window.City.COMMON);
    scene.add(blocks, mirrored);
    const city = window.City.create(scene, shared, { opening: scenes[1].start, months: scenes[1].end + 1.2, tower: tower && { height: tower.height, from: tower.start, till: tower.end + 0.5 } });
    for (const { group } of scenes) if (group) scene.add(group);

    const path = scenes.flatMap(({ start, path: keys }) => keys.map(([at, ...rest]) => [start + at, ...rest]));
    path.unshift([-0.5, ...path[0].slice(1)]);
    const last = path.at(-1);
    path.push([last[0] + 1, ...last.slice(1)], [last[0] + 2, ...last.slice(1)]);
    // A smooth curve through the camera's stops, however far apart they are in time.
    function along(t, k) {
      const i = clamp(path.findLastIndex((stop) => stop[0] <= t), 1, path.length - 3), [a, b, c, d] = path.slice(i - 1, i + 3), span = c[0] - b[0], x = clamp((t - b[0]) / span);
      const leave = ((c[k] - a[k]) / (c[0] - a[0])) * span, arrive = ((d[k] - b[k]) / (d[0] - b[0])) * span;
      return (2 * x ** 3 - 3 * x ** 2 + 1) * b[k] + (x ** 3 - 2 * x ** 2 + x) * leave + (3 * x ** 2 - 2 * x ** 3) * c[k] + (x ** 3 - x ** 2) * arrive;
    }

    const hits = scenes.filter((s) => s.hit).map(({ start, hit: [at, x, z] }) => ({ at: start + at, x, z })), target = new T.Vector3();
    let drawn = -1;

    return (seconds) => {
      // The renderer asks for every frame three times, and drawing is the slow part.
      const frame = Math.round(seconds * FPS);
      if (frame === drawn) return;
      drawn = frame;
      const t = frame / FPS, i = Math.max(0, scenes.findLastIndex((s) => s.start <= t + 0.001)), now = scenes[i], before = scenes[Math.max(0, i - 1)], since = t - now.start;

      shared.time.value = t;
      shared.pulse.value = i ? Math.exp(-(t % 0.5) * 7) : 0;
      uniforms.from.value = Math.max(0, i - 1); uniforms.to.value = i; uniforms.since.value = since;
      uniforms.flight.value = now.flight ?? 1; uniforms.travel.value = window.Blocks.TRAVEL[now.travel] ?? 0;
      uniforms.was.value.set(...before.pose(before.seconds)); uniforms.now.value.set(...now.pose(since));

      const hit = hits.findLast((h) => h.at <= t), jolt = hit ? Math.exp(-(t - hit.at) * 7) : 0;
      camera.position.set(along(t, 1) + Math.sin(t * 61) * jolt * 0.45, along(t, 2) + Math.sin(t * 73) * jolt * 0.55, along(t, 3));
      target.set(along(t, 4), along(t, 5), along(t, 6));
      camera.lookAt(target);
      camera.rotateZ(along(t, 7));

      const low = camera.position.y < 48;
      mirrored.visible = low;
      city.paint(before.sky, now.sky, ease(since / 2));
      city.splash(hit ? t - hit.at : 9, hit?.x ?? 0, hit?.z ?? 0);
      city.fly(before.drones, now.drones, since);
      city.draw(t, low);
      for (const s of scenes) {
        if (!s.group) continue;
        s.group.visible = t >= s.start && t < s.end + s.stay;
        if (s.group.visible) s.draw(t - s.start, t, camera);
      }
      const p = ease(since / 0.6);
      draw(scene, frame, camera.position.distanceTo(target), [0, 1].map((k) => mix(before.shade[k], now.shade[k], p)));
    };
  }

  // One line if it fits at 72% of the size or more, otherwise lines of even length.
  function lines(text, size, width, most) {
    const words = text.split(" "), wide = (row) => textWidth(row, 1);
    const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
    // A break after a sentence may be a little less even.
    const uneven = (rows) => Math.max(...rows.map(wide)) * (/[.!?]$/.test(rows[0]) ? 0.8 : 1);
    halves.sort((a, b) => uneven(a) - uneven(b));
    const fits = (rows) => Math.min(size, width / Math.max(...rows.map(wide)));
    const rows = most > 1 && halves.length && fits([text]) < size * 0.72 ? halves[0] : [text];
    return { rows, fitted: Math.floor(fits(rows)) };
  }

  function addWords(stage, timeline, content) {
    for (const { id, start, seconds } of content.schedule) {
      for (const { text, top, left = 120, size, width = 760, lines: most, at, note, hot, stays, plate } of window.SCENE_MAKERS[id](content[id], seconds).words) {
        const { rows, fitted } = lines(text, size, width, most), block = document.createElement(note ? "p" : "h1"), words = [];
        block.className = ["words", note && "note", hot && "hot", plate && "plate"].filter(Boolean).join(" ");
        Object.assign(block.style, { top: `${top}px`, left: `${left}px`, fontSize: `${fitted}px` });
        for (const row of rows) {
          const line = document.createElement("span");
          line.className = "line";
          row.split(" ").forEach((word, i) => { const span = document.createElement("span"); span.className = "word"; span.textContent = word; line.append(i ? " " : "", span); words.push(span); });
          block.append(line);
        }
        stage.append(block);
        if (plate) timeline.fromTo(block, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "none" }, start + at);
        timeline.fromTo(words, { opacity: 0, y: fitted * 0.45, scale: 1.2 }, { opacity: 1, y: 0, scale: 1, duration: 0.22, stagger: Math.min(0.08, 0.5 / words.length), ease: "power4.out" }, start + at);
        if (!stays) timeline.to(block, { opacity: 0, duration: 0.12, ease: "none" }, start + seconds - 0.14);
      }
    }
  }

  window.Film = { createFilm, addWords };
})();
