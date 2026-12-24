// Draws the small pictures on the design buttons. Run it after changing a design: node scripts/stills.mjs [design...]
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DESIGNS } from "../shared/designs.js";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), stills = join(root, "stills");
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
mkdirSync(stills, { recursive: true });

const chosen = process.argv.slice(2);
for (const design of chosen.length ? chosen : Object.keys(DESIGNS)) {
  const { film } = DESIGNS[design];
  const work = mkdtempSync(join(tmpdir(), "cc-wrap-still-")), project = join(work, "video"), shots = join(work, "shots");
  run(process.execPath, ["scripts/prepare.mjs", "../fixtures/demo.json", project, design]);
  run("node_modules/.bin/hyperframes", ["snapshot", project, "--no-end", "--at", film === "anime" || film === "chronicle" ? "2.7" : film ? "51.7" : "53", "--output", shots]);
  const shot = readdirSync(shots).find((name) => name.endsWith(".png"));
  run("ffmpeg", ["-v", "error", "-y", "-i", join(shots, shot), "-vf", `crop=1060:1060:10:${film === "anime" ? 640 : film === "chronicle" ? 400 : film ? 500 : 860},scale=360:-1`, "-q:v", "3", join(stills, `${design}.jpg`)]);
  rmSync(work, { recursive: true, force: true });
}
