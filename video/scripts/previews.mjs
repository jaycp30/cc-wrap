// Makes the short clips behind the play buttons. The Dockerfile runs this.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "../shared/content.js";
import { compose, SONGS } from "../shared/music/index.js";
import { RATE, toWav } from "../shared/music/sound.js";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), previews = join(root, "previews");
mkdirSync(previews, { recursive: true });
const { schedule } = CCWrap.buildContent(JSON.parse(readFileSync(join(root, "../fixtures/demo.json"), "utf8")));
for (const song of SONGS) {
  const clip = compose(song, schedule).map((side) => side.subarray(12 * RATE, 28 * RATE));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "-", "-af", "afade=t=in:d=0.05,afade=t=out:st=14.5:d=1.5",
    "-c:a", "aac", "-b:a", "160k", join(previews, `${song}.m4a`)], { input: toWav(clip), stdio: ["pipe", "ignore", "inherit"] });
}
