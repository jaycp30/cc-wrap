// Usage: node prepare.mjs [stats.json] [folder] [design] [music]
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as fontkit from "fontkit";
import "../shared/content.js";
import { DESIGNS, printed } from "../shared/designs.js";
import { compose } from "../shared/music/index.js";
import { toWav } from "../shared/music/sound.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[3] ? resolve(process.argv[3]) : root;
const design = DESIGNS[process.argv[4] ?? "pink"], music = process.argv[5] ?? "original";
const at = (...parts) => join(root, ...parts);
const to = (...parts) => join(target, ...parts);
const demo = JSON.parse(readFileSync(at("../fixtures/demo.json"), "utf8"));
const stats = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : demo;
const FONTS = "node_modules/@expo-google-fonts";

if (target !== root) {
  const film = design.film ?? "zine";
  mkdirSync(target, { recursive: true });
  for (const part of ["shared", film]) cpSync(at(part), to(part), { recursive: true });
  copyFileSync(at(design.film ? `${film}/index.html` : "index.html"), to("index.html"));
}
for (const dir of ["vendor", "generated"]) {
  rmSync(to(dir), { recursive: true, force: true });
  mkdirSync(to(dir));
}

copyFileSync(at("node_modules/gsap/dist/gsap.min.js"), to("vendor/gsap.min.js"));
const heading = "node_modules/@expo-google-fonts/bowlby-one/400Regular/BowlbyOne_400Regular.ttf";
copyFileSync(at(heading), to("vendor/BowlbyOne_400Regular.ttf"));
copyFileSync(at("node_modules/@expo-google-fonts/courier-prime/700Bold/CourierPrime_700Bold.ttf"), to("vendor/CourierPrime_700Bold.ttf"));

// Scenes set up synchronously, so Three.js has to be a plain script.
await build({
  stdin: {
    contents: design.film ? "export * from 'three';" : "export { BufferAttribute, BufferGeometry, NormalBlending, PerspectiveCamera, Points, Scene, ShaderMaterial, WebGLRenderer } from 'three';",
    resolveDir: root,
  },
  bundle: true, minify: true, format: "iife", globalName: "THREE", legalComments: "inline",
  outfile: to("vendor/three.global.min.js"),
});

writeFileSync(to("generated/design.js"), `window.DESIGN = ${JSON.stringify(design)};\n`);
writeFileSync(to("generated/design.css"), `:root { ${Object.entries(printed(design)).map(([name, color]) => `--${name}: ${color};`).join(" ")} }\n`);

const round = (n) => Number(n.toFixed(4));

// The films draw their own letters, so they need the outlines. The first font that has a letter is used.
// A font can be limited to some letters, and can have OpenType features switched on.
const FILM_FONTS = {
  cinema: ["big-shoulders/900Black/BigShoulders_900Black.ttf", "dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf"],
  anime: ["mochiy-pop-one/400Regular/MochiyPopOne_400Regular.ttf"],
  chronicle: [["cormorant-garamond/700Bold/CormorantGaramond_700Bold.ttf", "0123456789.,", ["lnum"]], "im-fell-english-sc/400Regular/IMFellEnglishSC_400Regular.ttf", "mochiy-pop-one/400Regular/MochiyPopOne_400Regular.ttf"],
};
if (design.film) {
  const glyphs = {}, chars = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "一二三四五六七八九十月" + JSON.stringify(stats));
  for (const [file, only, features] of FILM_FONTS[design.film].map((font) => [font].flat())) {
    const font = fontkit.openSync(at(FONTS, file)), em = font.unitsPerEm;
    for (const char of chars) {
      const code = char.codePointAt(0);
      if (glyphs[char] || (only && !only.includes(char)) || !font.hasGlyphForCodePoint(code)) continue;
      const { advanceWidth, path } = features ? font.layout(char, features).glyphs[0] : font.glyphForCodePoint(code);
      glyphs[char] = { width: round(advanceWidth / em), path: path.commands.map(({ command, args }) => [command, ...args.map((n) => round(n / em))]) };
    }
    copyFileSync(at(FONTS, file), to("vendor", basename(file)));
  }
  if (design.film === "chronicle") copyFileSync(at(FONTS, "cormorant-garamond/700Bold_Italic/CormorantGaramond_700Bold_Italic.ttf"), to("vendor/CormorantGaramond_700Bold_Italic.ttf"));
  writeFileSync(to("generated/glyphs.js"), `window.GLYPHS = ${JSON.stringify(glyphs)};\n`);
}

const GRID = 56; // points per em, across and down
const font = fontkit.openSync(at(heading));
const em = font.unitsPerEm;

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

writeFileSync(to("generated/demo-stats.js"), `window.DEMO_STATS = ${JSON.stringify(demo)};\n`);

// The film gets its song after it is drawn.
if (!design.film) writeFileSync(to("generated/score.wav"), toWav(compose(music, CCWrap.buildContent(stats).schedule)));

const counts = Object.entries(points).map(([char, p]) => `${char}:${p.length / 2}`).join(" ");
console.log(`Prepared vendor/ and generated/. Points per digit: ${counts}`);
