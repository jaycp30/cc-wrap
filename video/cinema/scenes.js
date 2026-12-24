// One function per scene. Each returns where the blocks go, the camera's path, the words, and what else moves.
// Times are in seconds from the start of the scene. The hub is where every scene after the avenue happens.
(() => {
  const { T, ease, clamp, mix, random, textWidth, fit, lettering, cells, plain } = window.Kit;
  const { COUNT, HUB, WHEEL_Y, PAINT, lamp, place } = window.Blocks;
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const KANJI = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
  const FULL_VIEW = 2 * Math.tan((24 * Math.PI) / 180);

  // Turns pixels in the finished frame into places in the city, for a camera that looks straight ahead.
  function front(distance, height) {
    const unit = 1920 / (FULL_VIEW * distance);
    return { unit, x: (px) => (px - 540) / unit, y: (py) => height + (960 - py) / unit, camera: (at, dx = 0, dy = 0, dz = 0) => [at, dx, height + dy, HUB + distance + dz, dx * 0.4, height + dy * 0.4, HUB, 0] };
  }

  // Blocks that a scene doesn't need become a dance floor on the water, or confetti.
  const PITCH = 2.35, TILES = [];
  for (let x = -29; x <= 29; x++) for (let z = -4; z <= 28; z++) TILES.push([x * PITCH, z * PITCH]);
  TILES.sort((a, b) => Math.hypot(a[0], (a[1] - 22) * 1.2) - Math.hypot(b[0], (b[1] - 22) * 1.2));
  const WAVES = { rings: 0, swell: 1, bars: 2 };
  const nowhere = place(0, -9, HUB, 0, PAINT.slate);
  function floor(wave, high, paints, keep = () => true) {
    const tiles = TILES.filter(([x, z]) => keep(x, z)), stack = wave === "bars" ? 3 : 1;
    return (next, n) => {
      const [x, z] = tiles[Math.floor(n / stack)] ?? [];
      if (x === undefined) return nowhere;
      const y = 0.4 - (n % stack) * 2, paint = paints[Math.abs(Math.round(x / 4.6) + Math.round(z / 4.6)) % paints.length];
      return place(x, y, HUB + z, 1.95, paint, { kind: "floor", a: high, b: WAVES[wave], delay: next() * 0.3, power: 1.25 });
    };
  }
  const confetti = (paints, count = 1000) => (next, n) => n > count ? nowhere : place((next() - 0.5) * 96, next(), HUB - 52 + next() * 36, 0.4 + next() * 0.45, paints[n % paints.length], { kind: "rain", a: 0.12 + next() * 0.1, b: next() * 6.283, power: 1.5 });

  function frame(left, right, bottom, top, z, size, paint, options = {}) {
    const places = [], wide = Math.max(1, Math.round((right - left) / size)), tall = Math.max(1, Math.round((top - bottom) / size));
    for (let i = 0; i <= wide; i++) for (const y of [bottom, top]) places.push(place(mix(left, right, i / wide), y, z, size * 0.92, paint, options));
    for (let i = 1; i < tall; i++) for (const x of [left, right]) places.push(place(x, mix(bottom, top, i / tall), z, size * 0.92, paint, options));
    return places;
  }

  /** Signs and lettering inside the city. They flip up when their moment comes. */
  function signs() {
    const group = new T.Group(), items = [];
    const add = (mesh, at, move) => { mesh.visible = false; group.add(mesh); items.push({ mesh, at, move, y: mesh.position.y }); return mesh; };
    return {
      group, add,
      write(words, { x, y, z = 0, size, width = Infinity, right = false, middle = false, color = "#fff1dc", power = 1.15, at = 0, lean = 0, bob, plate }) {
        const fitted = fit(words, size, width), long = textWidth(words, fitted), mesh = new T.Mesh(lettering(words, fitted, fitted * 0.08), plain(color, power));
        mesh.position.set(right ? x - long : middle ? x - long / 2 : x, y, HUB + z);
        mesh.userData.lean = lean;
        if (plate) this.glass(mesh.position.x - size * 0.4, mesh.position.x + long + size * 0.4, y - size * 0.35, y + size * 1.1, z - 0.1, at, bob);
        return add(mesh, at, bob);
      },
      disc(x, y, z, radius, at) {
        const mesh = new T.Mesh(new T.CircleGeometry(radius, 48), plain("#050912"));
        mesh.position.set(x, y, HUB + z);
        return add(mesh, at);
      },
      glass(left, right, bottom, top, z, at, bob) {
        const mesh = new T.Mesh(new T.PlaneGeometry(right - left, top - bottom), plain("#050912"));
        mesh.position.set((left + right) / 2, (bottom + top) / 2, HUB + z);
        return add(mesh, at, bob);
      },
      draw(t, clock) {
        for (const { mesh, at, move, y } of items) {
          const p = ease((t - at) / 0.35);
          mesh.visible = p > 0.01;
          mesh.rotation.x = mesh.userData.lean ?? 0;
          mesh.scale.y = Math.max(0.01, p);
          mesh.position.y = y + (move === undefined ? 0 : Math.sin(clock * 1.7 + move) * 0.28);
        }
      },
    };
  }

  const title = (text, more = {}) => ({ text, top: 300, size: 128, lines: 2, at: 0.3, ...more });
  const note = (text, more = {}) => ({ text, top: 1130, size: 50, width: 660, lines: 2, at: 1.2, note: true, plate: true, ...more });

  // Wooden clappers in the techno songs hit at these moments. The block doubles on each one.
  const CLACKS = [];
  for (let at = 0.02, gap = 0.52; at < 2.45; at += gap, gap = Math.max(0.055, gap * 0.8)) CLACKS.push(at);
  const DOUBLED = 2 ** (CLACKS.length - 1);

  function start({ headline }) {
    const next = random(1), side = (n) => (n % 2 ? (n + 1) / 2 : -n / 2) * 1.06, births = new Float32Array(COUNT * 4), places = [];
    const spot = (i) => {
      const at = [0, 0, 0];
      for (let bit = 0; bit < 12; bit++) if (i & (1 << bit)) at[bit % 3] += 1 << Math.floor(bit / 3);
      return [side(at[0]), at[1] * 1.06 + 0.5, side(at[2])];
    };
    for (let i = 0; i < COUNT; i++) {
      const real = i < DOUBLED, own = real ? i : Math.floor(next() * DOUBLED), bit = own ? Math.floor(Math.log2(own)) : -1;
      places.push(place(...spot(own), real ? 1 : 0, lamp(next)));
      births.set([...spot(own ? own - 2 ** bit : 0), real ? CLACKS[bit + 1] : 2.9], i * 4);
    }
    return {
      places, births, sky: "dark", drones: "none", words: [title(headline.replace("\u00a0", " "), { at: 0.5 })],
      path: [[0, 3, 1.3, 6.5, 0, 0.6, 0, 0], [0.9, 3.6, 2.6, 10, 0.2, 1, 0, 0.03], [1.7, -2, 5, 20, 0, 2.6, 0, 0.05], [2.4, -13, 11, 45, 0, 9, 0, -0.03], [3, -7, 15, 56, 0, 10, -8, 0]],
    };
  }

  function journey({ months, biggest, activeDays, headlineFor, caption }) {
    const next = random(2), places = [], most = Math.max(...months.map((m) => m.days)), group = new T.Group(), hot = plain("#ff5a1f", 1.9), cool = plain("#5fe3e0", 1.4), names = [];
    // Many busy months need larger blocks, or the last towers would run out of them.
    const levelsOf = (days, wide) => Math.round(((9 + 34 * (days / most)) * wide) / 10);
    const needed = (wide) => months.reduce((sum, m) => sum + levelsOf(m.days, wide) * (wide * 4 - 4) + (wide - 2) ** 2, 0);
    const wide = [8, 7, 6, 5].find((n) => needed(n) <= COUNT) ?? 4, step = 10 / wide;
    months.forEach(({ name, days }, i) => {
      const x = i % 2 ? 15.5 : -15.5, z = -34 - i * 15, levels = levelsOf(days, wide), at = 0.05 + i * (1.45 / Math.max(8, months.length));
      for (let y = 0; y < levels; y++) for (let a = 0; a < wide; a++) for (let b = 0; b < wide; b++) {
        if (a && b && a < wide - 1 && b < wide - 1 && y < levels - 1) continue;
        places.push(place(x + (a - (wide - 1) / 2) * step, (y + 0.5) * step, z + (b - (wide - 1) / 2) * step, step * 0.93, i === biggest ? PAINT.coral : lamp(next), { delay: at + (y / levels) * 0.55, power: next() < 0.58 ? 1 : 0.12 }));
      }
      const sign = new T.Group(), top = levels * step, short = name.slice(0, 3).toUpperCase(), label = new T.Mesh(lettering(short, 4.4), hot);
      label.position.set(-textWidth(short, 4.4) / 2, top + 0.5, 4.6);
      sign.add(label);
      [...KANJI[LONG.indexOf(name)]].forEach((char, k) => { const mesh = new T.Mesh(lettering(char, 3.3), cool); mesh.position.set((x < 0 ? 6.9 : -6.9) - textWidth(char, 3.3) / 2, top - 5 - k * 3.7, 4.6); sign.add(mesh); });
      sign.position.set(x, 0, z);
      group.add(sign);
      names.push({ sign, at: at + 0.75 });
    });
    return {
      places, group, sky: "sunset", drones: "galaxy", travel: "burst", flight: 0.85, hit: [0, 0, 0],
      spare: (r) => place((r() < 0.5 ? -1 : 1) * (6 + r() * 4), 3 + r() * 26, 10 - r() * 190, 0.28, lamp(r), { delay: r() * 2 }),
      words: [title(headlineFor(activeDays), { at: 0.5 }), note(caption, { at: 1.6 })],
      path: [[0.9, 5, 33, 34, 0, 12, -70, -0.06], [2, -3, 25, -18, 1, 11, -100, 0.07], [3, 3.5, 19, -66, 0, 12, -140, -0.08], [4, 0, 16, -112, 0, 16, -200, 0.02]],
      stay: 0.15,
      // The neon flickers as it comes on.
      draw(t) { for (const { sign, at } of names) { const p = clamp((t - at) / 0.25); sign.visible = p > 0 && Math.sin(t * 90 + sign.position.z) > 0.9 - p * 2.2; } },
    };
  }

  const numeral = (digits, { size, width, step, layers, bottom, z, paint, power, delay }) => {
    const fitted = Math.min(size, width / textWidth(digits, 1)), left = -textWidth(digits, fitted) / 2, front2 = cells(digits, fitted, step), places = [];
    for (let layer = 0; layer < layers; layer++) for (const [x, y] of front2) places.push(place(left + x, bottom + y, HUB + z - layer * step, step * 0.93, paint(y / fitted), { power, delay: delay(x, y) }));
    return places;
  };

  function tokens({ headline, digits, unit, caption }) {
    const next = random(3), warm = () => { const [r, g, b] = lamp(next); return [mix(r, 1, 0.6), mix(g, 0.66, 0.6), mix(b, 0.32, 0.6)]; };
    const count = cells(digits, Math.min(26, 35 / textWidth(digits, 1)), 0.66).length;
    return {
      places: numeral(digits, { size: 26, width: 35, step: 0.66, layers: clamp(Math.floor((COUNT * 0.72) / count), 1, 6), bottom: 11.4, z: 2, paint: warm, power: 1.7, delay: () => -0.05 + next() * 0.55 }),
      spare: floor("rings", 2.2, [PAINT.amber, PAINT.cream, PAINT.amber, PAINT.coral]), sky: "sunset", drones: "galaxy", travel: "tunnel", flight: 1.35, hit: [2, 0, HUB],
      words: [title(headline, { at: 0.4 }), ...(unit ? [title(unit, { top: 1050, size: 92, lines: 1, at: 2 })] : []), note(caption, { top: unit ? 1150 : 1070, at: 2.4 })],
      path: [[1, -1.5, 15, -136, 0, 15, -240, 0.1], [2, 0, 11, -151, 0, 14, HUB, 0], [3.5, -7, 9, -154, 0, 14, HUB, 0.02], [4.7, -13, 8, -158, 0, 14, HUB, 0.02]],
    };
  }

  function models({ headline, blocks }, seconds) {
    const next = random(4), step = 1.32, days = blocks.reduce((sum, b) => sum + b.days, 0), places = [], labels = [], group = new T.Group(), spot = new T.Vector3();
    const paints = [PAINT.coral, PAINT.cream, PAINT.teal, PAINT.pink, PAINT.sky, PAINT.gold];
    let level = 0;
    blocks.forEach(({ name, days: own, label }, i) => {
      const tall = Math.max(9, Math.round((own / days) * 92)), wide = 12 - i, from = level;
      for (let y = 0; y < tall; y++, level++) for (let a = 0; a < wide; a++) for (let b = 0; b < wide; b++) {
        if (a && b && a < wide - 1 && b < wide - 1 && y < tall - 1) continue;
        places.push(place((a - (wide - 1) / 2) * step, level * step + 0.66, HUB + (b - (wide - 1) / 2) * step, step * (y === tall - 1 ? 0.96 : 0.9), paints[i % 6], { delay: (level / 92) * 1.4 + next() * 0.12 }));
      }
      const pivot = new T.Group(), upper = name.toUpperCase(), size = fit(upper, 5.2, 19), z = (wide * step) / 2 + 2.2, y = ((from + level) / 2) * step - 1;
      const under = fit(label, 2.3, 17), big = new T.Mesh(lettering(upper, size, 0.02), plain("#fff1dc", 1.2)), small = new T.Mesh(lettering(label, under, 0.02), plain("#ffd9a8", 1));
      const half = Math.max(textWidth(upper, size), textWidth(label, under)) / 2 + 0.9, plate = new T.Mesh(new T.PlaneGeometry(half * 2, size * 0.8 + 5.2), plain("#050912"));
      big.position.set(-textWidth(upper, size) / 2, y, z); small.position.set(-textWidth(label, under) / 2, y - 3, z); plate.position.set(0, y + (size * 0.8 - 3.2) / 2, z);
      // Always in front of the trains and loose blocks.
      [plate, big, small].forEach((mesh, order) => { mesh.renderOrder = 10 + order; mesh.material.depthTest = false; mesh.material.transparent = true; });
      plate.material.opacity = 0.86;
      pivot.add(plate, big, small); pivot.position.z = HUB; group.add(pivot);
      labels.push({ pivot, top: new T.Vector3(0, y + size, HUB), parts: [[plate, 0.86], [big, 1], [small, 1]], at: ((from + level) / 2 / 92) * 1.4 + 0.9 });
    });
    const height = level * step, path = [];
    for (let t = 0.4; t <= seconds - 0.3; t += 0.4) {
      const p = t / seconds, a = -0.3 + p * 5.9, wide = 60 - 6 * Math.sin(p * 3), y = 10 + (height - 14) * ease(p * 0.95 + 0.02);
      path.push([t, Math.sin(a) * wide, y, HUB + Math.cos(a) * wide, 0, y * 0.95 + 4, HUB, 0.05 * Math.sin(p * 6)]);
    }
    return {
      places, group, path, height, sky: "dusk", drones: "helix", travel: "helix", flight: 1, hit: [0, 0, HUB], stay: 0.2,
      spare: (r) => place(r() * 6.283, r() * height, 17 + r() * 20, 0.4, paints[Math.floor(r() * 6)], { kind: "orbit", a: 0.5 + r() * 0.7, delay: r() }),
      words: [title(headline)],
      draw(t, clock, camera) {
        camera.updateMatrixWorld();
        for (const { pivot, top, parts, at } of labels) {
          // Names fade out before they slide behind the headline.
          const clear = ease(((1 - spot.copy(top).project(camera).y) * 960 - 520) / 60);
          pivot.visible = t > at && clear > 0;
          pivot.rotation.y = Math.atan2(camera.position.x, camera.position.z - HUB) + (1 - ease((t - at) / 0.6)) * 1.6;
          for (const [mesh, full] of parts) mesh.material.opacity = full * clear;
        }
      },
    };
  }

  function guests({ headline, badges, caption }, seconds) {
    const view = front(90, 14), city = signs(), places = [], pitch = Math.min(108, 610 / badges.length), paints = [PAINT.teal, PAINT.pink, PAINT.gold, PAINT.sky, PAINT.coral, PAINT.cream];
    badges.forEach(({ name, label }, i) => {
      const middle = 790 + (i - (badges.length - 1) / 2) * pitch, half = pitch * 0.38, at = 0.25 + i * 0.16, bob = i * 1.3, low = view.y(middle + half), high = view.y(middle - half), tall = high - low;
      places.push(...frame(view.x(130), view.x(876), low, high, HUB, 0.62, paints[i], { kind: "bob", a: bob, delay: at, power: 1.5 }), ...frame(view.x(130), view.x(876), low, high, HUB - 0.8, 0.62, paints[i], { kind: "bob", a: bob, delay: at + 0.1, power: 0.6 }));
      city.glass(view.x(130), view.x(876), low, high, -0.2, at + 0.7, bob);
      city.write(name, { x: view.x(158), y: low + tall * 0.27, z: 0.2, size: tall * 0.62, width: view.x(690) - view.x(158), at: at + 0.85, bob });
      city.write(label, { x: view.x(850), y: low + tall * 0.31, z: 0.2, size: tall * 0.42, right: true, color: "#ffc07a", at: at + 0.95, bob });
    });
    return {
      places, spare: floor("bars", 7, paints.slice(0, Math.max(3, badges.length))), ...city, sky: "dusk", drones: "flock", travel: "fountain", flight: 0.9, hit: [0, 0, HUB],
      words: [title(headline), note(caption)],
      path: [[1, -26, 22, HUB + 78, 0, 18, HUB, 0.08], view.camera(1.8, -5, 1), view.camera(seconds - 0.2, 4, 0, -3)],
    };
  }

  function biggestDay({ headline, digits, unit, caption, squares }, seconds) {
    const next = random(6), city = signs(), { before, days, isMarked } = squares, pitch = 4.6, places = [];
    places.push(...numeral(digits, { size: 21, width: 30, step: 0.7, layers: 4, bottom: 11.8, z: -8, paint: () => PAINT.coral, power: 1.6, delay: (x, y) => 0.15 + (y / 21) * 0.5 + next() * 0.2 }));
    for (let day = 1; day <= days; day++) {
      const cell = before + day - 1, x = ((cell % 7) - 3) * pitch, z = 13 + Math.floor(cell / 7) * pitch, marked = isMarked(day), one = marked && days > 1 && !isMarked(day === 1 ? 2 : 1), high = one ? 5 : 1;
      for (let y = 0; y < high; y++) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) places.push(place(x + (a - 1.5) * 0.98, 0.5 + y * 0.98, HUB + z + (b - 1.5) * 0.98, 0.9, marked ? PAINT.coral : PAINT.sky, { delay: 0.1 + cell * 0.022 + (one ? 0.7 + y * 0.06 : 0), power: marked ? 2 : 0.5 }));
    }
    const wide = Math.min(30, textWidth(unit.toUpperCase(), 6.4));
    city.write(unit.toUpperCase(), { x: 0, y: 5.4, z: -5, size: 6.4, width: wide, middle: true, at: 1.2 });
    return {
      places, spare: confetti([PAINT.gold, PAINT.coral, PAINT.pink, PAINT.cream]), ...city, sky: "night", drones: "fireworks", travel: "ribbon", flight: 1, hit: [1.5, 0, HUB],
      words: [title(headline), note(caption)],
      path: [[0.9, 30, 40, HUB + 70, 0, 12, HUB, -0.08], [1.9, 7, 29, HUB + 84, 0, 9.5, HUB, 0], [seconds - 0.2, -7, 25, HUB + 80, 0, 9.5, HUB, 0.01]],
    };
  }

  function rhythm({ headline, caption, center, bars, marked, top, bottom }, seconds) {
    const view = front(100, 13.4), city = signs(), places = [], next = random(7), step = 0.76, inner = 6.2, reach = 7, outer = 14.4, most = Math.max(...bars), across = Math.max(1, Math.floor(((2 * Math.PI * inner) / bars.length) * 0.95 / step));
    const put = (radius, sideways, z, angle, paint, options) => places.push(place(Math.cos(angle) * radius - Math.sin(angle) * sideways, WHEEL_Y + Math.sin(angle) * radius + Math.cos(angle) * sideways, HUB + z, step * 0.92, paint, { kind: "wheel", a: angle, ...options }));
    bars.forEach((value, i) => {
      const angle = Math.PI / 2 - (i / bars.length) * Math.PI * 2, long = value ? Math.max(1, Math.round(((value / most) * reach) / step)) : 0, hot = marked.includes(i);
      for (let r = 0; r < long; r++) for (let a = 0; a < across; a++) for (let z = 0; z < 2; z++) put(inner + 0.9 + r * step, (a - (across - 1) / 2) * step, z * step, angle, hot ? PAINT.coral : PAINT.sky, { delay: 0.1 + r * 0.05 + next() * 0.1, power: hot ? 2 : 0.8 });
    });
    for (const [radius, count] of [[inner, 48], [outer, 118]]) for (let i = 0; i < count; i++) for (let z = 0; z < 2; z++) put(radius, 0, z * step, (i / count) * Math.PI * 2, PAINT.gold, { delay: 0.1 + (i / count) * 0.5, power: 0.9 });
    for (const side of [-1, 1]) for (let y = 0; y < 26; y++) for (const z of [-3, 4]) places.push(place(side * (12 - y * 0.45), y * step, HUB + z, step, PAINT.slate, { delay: 0.2 + y * 0.012, power: 1.4 }));
    city.disc(0, WHEEL_Y, 1.9, inner - 0.7, 1);
    city.write(center, { x: 0, y: WHEEL_Y - 1.7, z: 5, size: 4.6, width: 9.4, middle: true, at: 1.7 });
    city.write(top, { x: 0, y: WHEEL_Y + outer - 1.9, z: 5, size: 2.1, middle: true, color: "#ffc07a", at: 2, plate: true });
    city.write(bottom, { x: 0, y: WHEEL_Y - outer - 0.8, z: 5, size: 2.1, middle: true, color: "#ffc07a", at: 2, plate: true });
    return {
      places, spare: floor("rings", 2.6, [PAINT.sky, PAINT.teal, PAINT.sky, PAINT.gold]), ...city, sky: "night", drones: "ring", travel: "helix", flight: 0.9, hit: [0, 0, HUB],
      pose: (t) => [-3.4 * (1 - clamp(t / 2.5)) ** 3, 0, 0, 0],
      words: [title(headline, { lines: 1 }), note(caption)],
      path: [[0.9, 36, 9, HUB + 74, 0, 20, HUB, 0.1], [2, 9, 12, HUB + 99, 2, 13.4, HUB, 0], view.camera(seconds - 0.2, -5)],
    };
  }

  function tools({ headline, caption, lanes }, seconds) {
    const city = signs(), places = [], next = random(8), pitch = 5.5, base = 25, step = 1.05, longest = 46, paints = [PAINT.coral, PAINT.gold, PAINT.teal, PAINT.sky, PAINT.pink];
    lanes.forEach(({ name, uses, label }, i) => {
      const x = (i - (lanes.length - 1) / 2) * pitch, long = Math.max(2, Math.round(((uses / lanes[0].uses) * longest) / step)), done = 0.35 + ((long * step) / longest) * 1.7;
      for (let z = 0; z < long; z++) for (let a = 0; a < 4; a++) for (let y = 0; y < 3; y++) places.push(place(x + (a - 1.5) * step, 0.55 + y * step, HUB + base - z * step, step * 0.92, paints[i], { delay: 0.1 + ((z * step) / longest) * 1.7 + next() * 0.05, power: z === long - 1 ? 2.4 : 1 }));
      city.write(name, { x, y: 0.4, z: base + 4.4, size: 2.3, width: pitch - 0.7, middle: true, at: 0.5 + i * 0.08, lean: -0.75 });
      city.write(label, { x, y: 4.2, z: base - long * step + 1, size: 2.9, width: pitch - 0.6, middle: true, color: "#ffd9a0", at: done + 0.75, lean: -0.4 });
    });
    return {
      places, spare: floor("bars", 6, paints, (x, z) => Math.abs(x) > 18 || z > 36), ...city, sky: "night", drones: "sparks", travel: "fountain", flight: 0.8, hit: [2, 0, HUB - 20],
      words: [title(headline), note(caption)],
      path: [[0.8, -20, 12, HUB + 66, 0, 4, HUB + 10, -0.1], [2.1, -4, 38, HUB + 72, 0, 1, HUB + 5, 0], [seconds - 0.2, 3, 44, HUB + 70, 0, 0, HUB + 4, 0]],
    };
  }

  // Ten rows with a bar under each name, as on a departure board.
  function skills({ headline, note: small, strips }, seconds) {
    const view = front(90, 15), city = signs(), places = [], most = strips[0].uses, pitch = Math.min(84, 740 / strips.length), first = 885 - ((strips.length - 1) * pitch) / 2, left = view.x(140), right = view.x(790), step = 0.42;
    const low = view.y(first + (strips.length - 0.5) * pitch), high = view.y(first - pitch * 0.95);
    for (let layer = 0; layer < 3; layer++) places.push(...frame(left - 0.9 - layer * 0.1, right + 0.9 + layer * 0.1, low, high, HUB - layer * 0.8, 0.74, PAINT.gold, { delay: layer * 0.12, power: layer ? 0.5 : 1.3 }));
    city.glass(left - 0.9, right + 0.9, low, high, -0.6, 0.6);
    strips.forEach(({ rank, name, uses, label }, i) => {
      const y = view.y(first + i * pitch), size = (pitch * 0.66) / view.unit, at = 0.75 + i * 0.13, hot = i === 0, count = Math.max(1, Math.round(((uses / most) * (right - left)) / step));
      for (let b = 0; b < count; b++) for (let z = 0; z < 2; z++) places.push(place(left + (b + 0.5) * step, y - size * 0.32, HUB + 0.3 - z * step, step * 0.9, hot ? PAINT.coral : PAINT.teal, { delay: at - 0.4 + (b / count) * 0.5, power: 1.5 }));
      city.write(String(rank), { x: left, y, z: 0.1, size, color: hot ? "#ff7a45" : "#6fe0d6", at });
      city.write(name, { x: left + 3.1, y, z: 0.1, size, width: right - left - 9.4, at: at + 0.05 });
      city.write(label, { x: right, y, z: 0.1, size, right: true, color: "#ffc07a", at: at + 0.1 });
    });
    return {
      places, spare: floor("swell", 3, [PAINT.teal, PAINT.sky, PAINT.teal, PAINT.gold]), ...city, sky: "night", drones: "flock", travel: "sphere", flight: 1, hit: [0, 0, HUB],
      words: [title(headline, { size: 112, lines: 1 }), note(small, { top: 416, size: 42, lines: 1, width: 760, at: 0.5, plate: false })],
      path: [[0.9, 22, 34, HUB + 72, 0, 18, HUB, 0.06], view.camera(1.8, 3, 1), view.camera(seconds - 0.2, -3, 0, -2)],
    };
  }

  // Every name is wired into a spinning tower, and blocks run along the cables.
  function mcp({ headline, note: small, cables }, seconds) {
    const view = front(90, 15), city = signs(), places = [], next = random(10), pitch = Math.min(84, 740 / cables.length), first = 885 - ((cables.length - 1) * pitch) / 2, left = view.x(140), right = view.x(770), tower = 17.4;
    const low = view.y(first + (cables.length - 0.5) * pitch), high = view.y(first - pitch * 0.95);
    places.push(...frame(left - 0.9, right + 0.9, low, high, HUB - 0.4, 0.62, PAINT.teal, { power: 1.1 }));
    city.glass(left - 0.9, right + 0.9, low, high, -0.6, 0.45);
    for (let y = 0; y < 48; y++) for (let a = 0; a < 18; a++) places.push(place((a / 18) * 6.283 + y * 0.12, 0.5 + y * 0.84, 3 + (y % 8 === 0 ? 0.9 : 0), 0.78, y % 8 === 0 ? PAINT.teal : PAINT.coral, { kind: "orbit", a: 0.9, b: tower, delay: y * 0.018, power: y % 8 === 0 ? 2 : 0.8 }));
    cables.forEach(({ rank, name, label }, i) => {
      const y = view.y(first + i * pitch), size = (pitch * 0.66) / view.unit, at = 0.6 + i * 0.13, wire = new T.Mesh(new T.BoxGeometry(tower - left, 0.09, 0.09), plain("#35c4b5", 0.9));
      wire.position.set((left + tower) / 2, y - size * 0.34, HUB + 0.1);
      city.add(wire, at);
      for (let b = 0; b < 26; b++) places.push(place(b / 26 + next() * 0.02, y - size * 0.34, HUB + 0.2, i ? 0.36 : 0.5, i ? PAINT.cream : PAINT.coral, { kind: "stream", a: 0.24 + next() * 0.015, b: left, delay: at + next() * 0.3, power: 2 }));
      city.write(String(rank), { x: left, y, z: 0.1, size, color: i ? "#6fe0d6" : "#ff7a45", at });
      city.write(name, { x: left + 3.1, y, z: 0.1, size, width: right - left - 9.4, at: at + 0.05 });
      city.write(label, { x: right, y, z: 0.1, size, right: true, color: "#ffc07a", at: at + 0.1 });
    });
    return {
      places, spare: floor("swell", 3, [PAINT.coral, PAINT.gold, PAINT.coral, PAINT.pink]), ...city, sky: "night", drones: "galaxy", travel: "ribbon", flight: 1, hit: [0, 0, HUB],
      words: [title(headline, { size: 112, lines: 1 }), note(small, { top: 416, size: 42, lines: 1, width: 760, at: 0.5, plate: false })],
      path: [[0.9, 44, 20, HUB + 58, 8, 18, HUB, -0.07], view.camera(1.8, 4, 1), view.camera(seconds - 0.2, -3, 0, -2)],
    };
  }

  // A rocket with one lit pane for each commit, up to 400.
  function shipped({ headline, total, unit, caption, lines }, seconds) {
    const places = [], next = random(12), step = 1.05, launch = seconds - 2.1, body = [];
    for (let y = 0; y < 30; y++) {
      const wide = y < 21 ? 5.2 : 5.2 * Math.sqrt(Math.max(0, 1 - ((y - 21) / 9.4) ** 2)), around = Math.max(4, Math.round((wide * 6.283) / step));
      for (let a = 0; a < around; a++) body.push({ y, x: Math.cos((a / around) * 6.283) * wide, z: Math.sin((a / around) * 6.283) * wide });
    }
    const lit = new Set(Array.from({ length: body.length }, (_, i) => i).sort((a, b) => body[b].z - body[a].z || a - b).slice(0, lines));
    body.forEach(({ x, y, z }, i) => places.push(place(x, 4.5 + y * step, HUB + z, step * 0.96, lit.has(i) ? PAINT.teal : y > 20 ? PAINT.coral : PAINT.cream, { kind: "rise", delay: 0.1 + y * 0.025, power: lit.has(i) ? 1.8 : 0.35 })));
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let y = 0; y < 9; y++) for (let r = 0; r < Math.ceil((9 - y) / 2); r++) places.push(place(dx * (6 + r * step), 3 + y * step, HUB + dz * (6 + r * step), step * 0.94, PAINT.coral, { kind: "rise", delay: 0.4, power: 1.2 }));
    for (let i = 0; i < 1900; i++) places.push(place(next(), 4, 1 + next() * 9, 0.5 + next() * 0.9, next() < 0.5 ? PAINT.gold : PAINT.coral, { kind: "exhaust", a: 1.1 + next() * 0.9, b: next() * 6.283, delay: 0.3, power: 1.7 }));
    const lift = (t) => 9.5 * Math.max(0, t - launch) ** 2, look = (t) => 17 + lift(t) * 0.8;
    return {
      places, sky: "night", drones: "sparks", travel: "helix", flight: 0.9, hit: [launch, 0, HUB], pose: (t) => [0, lift(t), 0, 0],
      spare: (r) => place(r() * 6.283, 0.4 + r() ** 3 * 4, 8 + r() * 20, 0.35 + r() * 0.75, r() < 0.5 ? PAINT.amber : PAINT.cream, { kind: "orbit", a: 0.15 + r() * 0.35, delay: r() * 0.5, power: 0.55 }),
      words: [title(headline, { size: 100, lines: 1 }), title(total.toLocaleString("en-US"), { top: 405, size: 230, lines: 1, at: 0.6, hot: true }), title(unit, { top: 620, size: 92, lines: 1, at: 0.8 }), note(caption)],
      path: [[0.9, -24, 5, HUB + 62, -4, 17, HUB, -0.06], [Math.max(1.6, launch), -9, 5, HUB + 68, -5, look(launch), HUB, 0], [launch + 0.8, -7, 7, HUB + 70, -5, look(launch + 0.8), HUB, 0.02], [seconds - 0.1, -4, 12, HUB + 74, -4, look(Math.min(seconds - 0.1, launch + 2.1)), HUB, 0.03]],
    };
  }

  // The blocks become a little robot with headphones, and it winks.
  function personality({ kicker, name, reason }, seconds) {
    const view = front(92, 17), places = [], step = 1.22, W = 18, H = 15, D = 13, middle = view.y(872), next = random(13);
    const eye = (a, y) => y >= 6 && y <= 10 && ((a >= 4 && a <= 6) || (a >= 11 && a <= 13)), mouth = (a, y) => (y === 3 && a >= 7 && a <= 10) || (y === 4 && (a === 6 || a === 11));
    for (let a = 0; a < W; a++) for (let y = 0; y < H; y++) for (let b = 0; b < D; b++) {
      if (a && y && b && a < W - 1 && y < H - 1 && b < D - 1) continue;
      const screen = b === D - 1 && a > 1 && a < W - 2 && y > 1 && y < H - 2, bright = screen && (eye(a, y) || mouth(a, y)), winks = bright && a >= 11 && y >= 6 && y !== 8;
      places.push(place((a - (W - 1) / 2) * step, middle + (y - (H - 1) / 2) * step, HUB + (b - (D - 1) / 2) * step, step * 0.94, bright ? PAINT.sky : screen ? PAINT.slate : PAINT.coral, { kind: "head", a: winks ? 1 : 0, delay: next() * 0.4 + (y / H) * 0.3, power: bright ? 2.4 : screen ? 0.12 : 0.85 }));
    }
    for (const side of [-1, 1]) for (let y = -4; y <= 4; y++) for (let b = -4; b <= 4; b++) for (let a = 0; a < 2; a++) if (y * y + b * b < 18) places.push(place(side * (W / 2 + 0.6 + a) * step, middle + y * step, HUB + b * step, step * 0.94, a ? PAINT.gold : PAINT.slate, { kind: "head", delay: 0.6, power: 1.3 }));
    for (let i = 0; i <= 40; i++) for (let b = -1; b <= 1; b++) { const angle = (i / 40) * Math.PI; places.push(place(Math.cos(angle) * 12.2, middle + 4 + Math.sin(angle) * 7.4, HUB + b * step, step * 0.9, PAINT.gold, { kind: "head", delay: 0.7, power: 1.1 })); }
    const wink = (t) => Math.max(...[2.6, seconds - 1.5].map((at) => ease((t - at) / 0.1) * (1 - ease((t - at - 0.4) / 0.12))));
    return {
      places, spare: floor("rings", 3.4, [PAINT.pink, PAINT.coral, PAINT.gold, PAINT.coral]), sky: "dawn", drones: "ring", travel: "sphere", flight: 1, hit: [0, 0, HUB],
      pose: (t) => [0, 0, 2.2 * (1 - ease(t / 2)) + 0.16 * Math.sin(t * 1.4), wink(t)],
      words: [title(kicker, { size: 58, lines: 1, note: true }), title(name, { top: 366, size: 112, at: 0.9 }), note(reason, { at: 1.8 })],
      path: [[0.9, -34, 10, HUB + 66, 0, 18, HUB, 0.07], view.camera(2, -4, 1), view.camera(seconds - 0.2, 4, 0, -3)],
    };
  }

  function card({ headline, tiles, name, line, small }, seconds) {
    const view = front(90, 26), city = signs(), places = [], next = random(14), box = (l, r, b, t, z, size, paint, options) => places.push(...frame(view.x(l), view.x(r), view.y(b), view.y(t), HUB + z, size, paint, options));
    for (let layer = 0; layer < 4; layer++) box(82, 926, 1216, 262, -layer * 0.95, 0.98, layer ? PAINT.gold : PAINT.coral, { delay: 0.05 + layer * 0.1, power: layer ? 0.7 : 1.5 });
    city.glass(view.x(82), view.x(926), view.y(1216), view.y(262), -0.6, 0.85);
    const words = [title(headline, { size: 84, lines: 1, width: 700, at: 0.5 })];
    tiles.forEach(({ value, label }, i) => {
      const left = 128 + (i % 2) * 382, top = 430 + Math.floor(i / 2) * 214, at = 0.6 + i * 0.12;
      box(left, left + 352, top + 184, top, 0, 0.5, [PAINT.teal, PAINT.sky, PAINT.gold, PAINT.pink][i], { delay: 0.3 + next() * 0.1, power: 1.2 });
      words.push(title(value, { left: left + 24, top: top + 18, size: 98, width: 304, lines: 1, at }), title(label, { left: left + 24, top: top + 118, size: 42, width: 304, lines: 1, at: at + 0.05, note: true }));
    });
    const under = 430 + Math.ceil(tiles.length / 2) * 214 + 16;
    words.push(title(name, { top: under, size: 96, lines: 1, width: 720, at: 1.1, hot: true }), title(line, { top: under + 112, size: 50, lines: 1, width: 720, at: 1.25, note: true }), title(small, { top: 1136, size: 34, lines: 1, width: 720, at: 1.35, note: true }));
    return {
      places, ...city, words: words.map((word) => ({ ...word, stays: true })), sky: "dawn", drones: "fireworks", travel: "ribbon", flight: 0.8, hit: [0, 0, HUB], shade: [0, 0],
      spare: confetti([PAINT.gold, PAINT.coral, PAINT.teal, PAINT.pink, PAINT.sky], 2200),
      path: [view.camera(1, 0, 0, 1.2), view.camera(2, 0, 0, 0.4), view.camera(seconds, 0, 0, 0)],
    };
  }

  window.SCENE_MAKERS = { start, journey, tokens, models, guests, "biggest-day": biggestDay, rhythm, tools, skills, mcp, shipped, personality, card };
})();
