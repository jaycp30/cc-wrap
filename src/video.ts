import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Facts, Lines, Slot } from "./captions.ts";
import { mixes, VIDEO_DIR, type Mix } from "./mixes.ts";
import type { Stats } from "./types.ts";

const RENDERER = join(VIDEO_DIR, "node_modules", ".bin", "hyperframes");
// The container draws 3D without a graphics card, so this film has fewer frames. The bitrate limit keeps the file easy to share.
const FILM = ["--fps", "24", "--workers", "3", "--max-bitrate", "8M"];

export function videoProblem(videoDir = VIDEO_DIR): string | null {
  if (!existsSync(join(videoDir, "index.html"))) return "The video needs the full cc-wrap repository, not just the app.";
  if (!existsSync(join(videoDir, "node_modules", ".bin", "hyperframes"))) return "The video needs its own packages. Install them once with: npm run setup";
  return null;
}

async function content(): Promise<any> {
  await import(pathToFileURL(join(VIDEO_DIR, "shared", "content.js")).href);
  return (globalThis as any).CCWrap;
}

export async function videoText(stats: Stats): Promise<{ slots: Slot[]; facts: Facts }> {
  const { slots, facts } = await content();
  return { slots: slots(stats), facts: facts(stats) };
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { cwd: VIDEO_DIR, env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const keep = (chunk: Buffer) => { output = (output + chunk).slice(-4000); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done() : fail(new Error(`The video could not be made.\n${output.trim()}`))));
  });
}

/** `pictures` holds earlier videos of the same stats, so a new song doesn't need a new render. */
export const pictureFor = (pictures: string | undefined, { design }: Mix) => {
  const file = pictures && join(pictures, `${design}.mp4`);
  return file && existsSync(file) ? file : undefined;
};

export async function renderVideo(stats: Stats, lines: Lines, target: string, mix: Mix, pictures?: string): Promise<void> {
  const problem = videoProblem();
  if (problem) throw new Error(problem);
  const work = mkdtempSync(join(tmpdir(), "cc-wrap-"));
  // Renamed at the end, so a failed run leaves no half video.
  const unfinished = target.replace(/\.mp4$/, ".unfinished.mp4");
  try {
    const made = join(work, "video.mp4"), lists = await mixes(), film = lists.isFilm(mix.design);
    const addSong = async (picture: string) => {
      const sound = join(work, "score.wav");
      writeFileSync(sound, lists.wav(mix.music, (await content()).buildContent(stats).schedule));
      await run("ffmpeg", ["-v", "error", "-i", picture, "-i", sound, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", made]);
    };
    const earlier = pictureFor(pictures, mix);
    if (earlier) await addSong(earlier);
    else {
      const variables = join(work, "variables.json");
      writeFileSync(variables, JSON.stringify({ stats: JSON.stringify(stats), lines: JSON.stringify(lines) }));
      const profile = join(work, "stats.json");
      writeFileSync(profile, JSON.stringify(stats));
      // A copy per render, so two runs can't clash and the app folder can be read-only.
      const project = join(work, "video"), rendered = film ? join(work, "silent.mp4") : made;
      await run(process.execPath, [join("scripts", "prepare.mjs"), profile, project, mix.design, mix.music]);
      await run(RENDERER, ["render", project, "--strict-variables", "--variables-file", variables, ...(film ? FILM : []), "--output", rendered]);
      if (pictures) copyFileSync(rendered, join(pictures, `${mix.design}.mp4`));
      // With sound in the page, the renderer first seeks through the whole film, and drawing it in 3D takes too long.
      if (film) await addSong(rendered);
    }
    copyFileSync(made, unfinished);
    renameSync(unfinished, target);
  } finally {
    rmSync(work, { recursive: true, force: true });
    rmSync(unfinished, { force: true });
  }
}
