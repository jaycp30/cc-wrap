// Turns stats into video.mp4 by running the template in video/. The template has its own packages
// (a renderer and a browser), so people who only want the card don't have to install them.

import { spawn } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Facts, Lines, Slot } from "./captions.ts";
import type { Stats } from "./types.ts";

const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "video");
const RENDERER = join(VIDEO_DIR, "node_modules", ".bin", "hyperframes");
/** The parts of the template a render reads. Everything else is made by scripts/prepare.mjs. */
const TEMPLATE = ["index.html", "shared", "zine"];

/** Why the video can't be made here, or null if it can. */
export function videoProblem(videoDir = VIDEO_DIR): string | null {
  if (!existsSync(join(videoDir, "index.html"))) return "The video needs the full cc-wrap repository, not just the app.";
  if (!existsSync(join(videoDir, "node_modules", ".bin", "hyperframes"))) return "The video needs its own packages. Install them once with: npm run setup";
  return null;
}

/** The lines of this person's video that can be replaced, and the facts a new line may use. */
export async function videoText(stats: Stats): Promise<{ slots: Slot[]; facts: Facts }> {
  // The template is plain JavaScript for the browser, so it adds itself to the global scope.
  await import(pathToFileURL(join(VIDEO_DIR, "shared", "content.js")).href);
  const { slots, facts } = (globalThis as any).CCWrap;
  return { slots: slots(stats), facts: facts(stats) };
}

/** Runs a program and keeps its output, which is only worth showing when it fails. */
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

export async function renderVideo(stats: Stats, lines: Lines, target: string): Promise<void> {
  const problem = videoProblem();
  if (problem) throw new Error(problem);
  const work = mkdtempSync(join(tmpdir(), "cc-wrap-"));
  // Copied under another name and renamed at the end, so a failed run never leaves half a video.
  const unfinished = target.replace(/\.mp4$/, ".unfinished.mp4");
  try {
    const variables = join(work, "variables.json");
    // The template takes text variables only, so both travel as JSON inside a string.
    writeFileSync(variables, JSON.stringify({ stats: JSON.stringify(stats), lines: JSON.stringify(lines) }));
    // The soundtrack is made before the render, so it needs the stats too: skipped scenes move the cuts.
    const profile = join(work, "stats.json");
    writeFileSync(profile, JSON.stringify(stats));
    // Every render gets its own copy of the template. Two runs can't disturb each other, and the
    // app's own folder is never written to, so it can be read-only in a container.
    const project = join(work, "video");
    for (const part of TEMPLATE) cpSync(join(VIDEO_DIR, part), join(project, part), { recursive: true });
    await run(process.execPath, [join("scripts", "prepare.mjs"), profile, project]);
    await run(RENDERER, ["render", project, "--strict-variables", "--variables-file", variables, "--output", join(work, "video.mp4")]);
    // The renderer keeps its working files beside its output, so the target folder only gets the result.
    copyFileSync(join(work, "video.mp4"), unfinished);
    renameSync(unfinished, target);
  } finally {
    rmSync(work, { recursive: true, force: true });
    rmSync(unfinished, { force: true });
  }
}
