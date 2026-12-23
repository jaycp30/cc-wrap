import { spawn } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Facts, Lines, Slot } from "./captions.ts";
import type { Stats } from "./types.ts";

const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "video");
const RENDERER = join(VIDEO_DIR, "node_modules", ".bin", "hyperframes");
const TEMPLATE = ["index.html", "shared", "zine"];

export function videoProblem(videoDir = VIDEO_DIR): string | null {
  if (!existsSync(join(videoDir, "index.html"))) return "The video needs the full cc-wrap repository, not just the app.";
  if (!existsSync(join(videoDir, "node_modules", ".bin", "hyperframes"))) return "The video needs its own packages. Install them once with: npm run setup";
  return null;
}

export async function videoText(stats: Stats): Promise<{ slots: Slot[]; facts: Facts }> {
  await import(pathToFileURL(join(VIDEO_DIR, "shared", "content.js")).href);
  const { slots, facts } = (globalThis as any).CCWrap;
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

export async function renderVideo(stats: Stats, lines: Lines, target: string): Promise<void> {
  const problem = videoProblem();
  if (problem) throw new Error(problem);
  const work = mkdtempSync(join(tmpdir(), "cc-wrap-"));
  // Renamed at the end, so a failed run leaves no half video.
  const unfinished = target.replace(/\.mp4$/, ".unfinished.mp4");
  try {
    const variables = join(work, "variables.json");
    writeFileSync(variables, JSON.stringify({ stats: JSON.stringify(stats), lines: JSON.stringify(lines) }));
    const profile = join(work, "stats.json");
    writeFileSync(profile, JSON.stringify(stats));
    // A copy per render, so two runs can't clash and the app folder can be read-only.
    const project = join(work, "video");
    for (const part of TEMPLATE) cpSync(join(VIDEO_DIR, part), join(project, part), { recursive: true });
    await run(process.execPath, [join("scripts", "prepare.mjs"), profile, project]);
    await run(RENDERER, ["render", project, "--strict-variables", "--variables-file", variables, "--output", join(work, "video.mp4")]);
    copyFileSync(join(work, "video.mp4"), unfinished);
    renameSync(unfinished, target);
  } finally {
    rmSync(work, { recursive: true, force: true });
    rmSync(unfinished, { force: true });
  }
}
