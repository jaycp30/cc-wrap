// Copies everything the video needs into the project, so a render never touches the network.
//   vendor/    third-party code and fonts, unmodified
//   generated/ data made from the font and the made-up demo profile, and the soundtrack
// Both folders are rebuilt from pinned npm packages, so neither is committed.
// Usage: node prepare.mjs [stats.json] [folder]. The soundtrack follows that profile's scenes, or the demo's.
// The folder is where vendor/ and generated/ go, for a render that works in its own copy of the project.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as fontkit from "fontkit";
import "../shared/content.js";
import { compose, toWav } from "../shared/score.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[3] ? resolve(process.argv[3]) : root;
const at = (...parts) => join(root, ...parts);
const to = (...parts) => join(target, ...parts);
for (const dir of ["vendor", "generated"]) {
  rmSync(to(dir), { recursive: true, force: true });
  mkdirSync(to(dir));
}

copyFileSync(at("node_modules/gsap/dist/gsap.min.js"), to("vendor/gsap.min.js"));
const heading = "node_modules/@expo-google-fonts/bowlby-one/400Regular/BowlbyOne_400Regular.ttf";
copyFileSync(at(heading), to("vendor/BowlbyOne_400Regular.ttf"));
copyFileSync(at("node_modules/@expo-google-fonts/courier-prime/700Bold/CourierPrime_700Bold.ttf"), to("vendor/CourierPrime_700Bold.ttf"));

// Three.js ships as modules only. Our scenes must set up synchronously, so wrap the parts
// we use as one plain script that defines window.THREE.
await build({
  stdin: {
    contents: "export { BufferAttribute, BufferGeometry, NormalBlending, PerspectiveCamera, Points, Scene, ShaderMaterial, WebGLRenderer } from 'three';",
    resolveDir: root,
  },
  bundle: true, minify: true, format: "iife", globalName: "THREE", legalComments: "inline",
  outfile: to("vendor/three.global.min.js"),
});

// A script cannot wait for a font to load, so text is measured from widths baked here.
// Digits are also baked as a grid of points, which the tokens scene gathers its dots into.
const GRID = 56; // points per em, across and down
const font = fontkit.openSync(at(heading));
const em = font.unitsPerEm;
const round = (n) => Number(n.toFixed(4));

/** Flattens curves into straight segments, one closed polygon per contour. */
function contours(path) {
  const shapes = [];
  let shape = [], x = 0, y = 0;
  for (const { command, args: a } of path.commands) {
    if (command === "moveTo") shapes.push((shape = [[a[0], a[1]]]));
    else if (command === "lineTo") shape.push([a[0], a[1]]);
    else if (command === "quadraticCurveTo") {
      for (let i = 1; i <= 10; i++) {
        const t = i / 10, u = 1 - t;
        shape.push([u * u * x + 2 * u * t * a[0] + t * t * a[2], u * u * y + 2 * u * t * a[1] + t * t * a[3]]);
      }
    } else if (command === "bezierCurveTo") {
      for (let i = 1; i <= 10; i++) {
        const t = i / 10, u = 1 - t;
        shape.push([
          u ** 3 * x + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t ** 3 * a[4],
          u ** 3 * y + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t ** 3 * a[5],
        ]);
      }
    }
    if (a.length) [x, y] = a.slice(-2);
  }
  return shapes;
}

/** Non-zero winding test, the fill rule fonts use. */
function inside(shapes, px, py) {
  let winding = 0;
  for (const shape of shapes) {
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const [x1, y1] = shape[j], [x2, y2] = shape[i];
      const side = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1);
      if (y1 <= py && y2 > py && side > 0) winding++;
      else if (y1 > py && y2 <= py && side < 0) winding--;
    }
  }
  return winding !== 0;
}

const widths = {}, points = {};
for (let code = 32; code < 127; code++) {
  const char = String.fromCharCode(code);
  widths[char] = round(font.glyphForCodePoint(code).advanceWidth / em);
}
for (const char of "0123456789.,") {
  const { path } = font.glyphForCodePoint(char.codePointAt(0));
  const shapes = contours(path), { minX, maxX, minY, maxY } = path.bbox, step = em / GRID;
  points[char] = [];
  for (let y = minY + step / 2; y < maxY; y += step) {
    for (let x = minX + step / 2; x < maxX; x += step) {
      if (inside(shapes, x, y)) points[char].push(round(x / em), round(y / em));
    }
  }
}
widths["\u00a0"] = widths[" "];
const metrics = { grid: GRID, ascent: round(font.ascent / em), descent: round(-font.descent / em), widths, points };
writeFileSync(to("generated/heading-font.js"), `window.HEADING_FONT = ${JSON.stringify(metrics)};\n`);

const demo = JSON.parse(readFileSync(at("../fixtures/demo.json"), "utf8"));
writeFileSync(to("generated/demo-stats.js"), `window.DEMO_STATS = ${JSON.stringify(demo)};\n`);

const stats = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : demo;
writeFileSync(to("generated/score.wav"), toWav(compose(CCWrap.buildContent(stats).schedule)));

const counts = Object.entries(points).map(([char, p]) => `${char}:${p.length / 2}`).join(" ");
console.log(`Prepared vendor/ and generated/. Points per digit: ${counts}`);
