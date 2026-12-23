// Optional: Claude rewrites one line per scene. Off unless the user asks for it.
// Only the facts and lines below are sent, never transcripts, code, paths or real names, and every
// line that comes back is checked. A line that fails a check is dropped, so the built-in one plays.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertNoLeaks, findLeaks, type Term } from "./aliases.ts";

/** A line that may be rewritten, as video/shared/content.js describes it. */
export interface Slot {
  scene: string;
  /** What the scene shows above the line. */
  headline: string;
  /** The built-in line. */
  line: string;
  /** How many characters fit. */
  most: number;
  /** How many words can be read before the line leaves. */
  words: number;
}
/** Ready-made phrases such as { commits: "212 commits" }. The app fills them in, so numbers stay exact. */
export type Facts = Record<string, string>;
export type Lines = Record<string, string>;

export const TONES = {
  warm: "Warm and a little cheeky, like a friend showing them their own highlights.",
  dry: "Dry and deadpan. Understate everything.",
  hype: "Big and excited, like a sports commentator at a final.",
};
export type Tone = keyof typeof TONES;

// "One" is left out, because it is mostly used as in "no one".
const NUMBER_WORDS = /\b(zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(thir|four|fif|six|seven|eigh|nine)teen|(twen|thir|for|fif|six|seven|eigh|nine)ty|dozens?|twice|double|triple|half|quarter|hundreds?|thousands?|millions?|billions?|trillions?|percent)\b/i;
// The characters both fonts can draw. It also rules out HTML, handles and hashtags.
const PRINTABLE = /^[A-Za-z0-9 .,'!?:;&%()+"-]+$/;
const LINK = /[a-z]\.[a-z]{2,}|https?:/i;
// A placeholder that touches a word or another placeholder would change what its number says.
const JOINED = /\w\{\{|\}\}(\w|\{\{)/;
const PLACEHOLDER = /\{\{(\w+)\}\}/g;

const plainQuotes = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();

/** Why a finished line can't be shown, or null if it can. */
export function lineProblem(line: string, { most, words }: Slot, terms: Term[]): string | null {
  if (line === "") return "it is empty";
  if (line.length > most) return `it has ${line.length} characters and only ${most} fit`;
  const count = line.split(" ").length;
  if (count > words) return `it has ${count} words and only ${words} can be read in time`;
  if (!PRINTABLE.test(line)) return "it has characters the video can't draw";
  if (LINK.test(line)) return "it looks like a link";
  if (findLeaks(line, terms).length > 0) return "it contains a protected name";
  return null;
}

/** Fills in the facts and checks a line written by the model. */
export function finishLine(raw: unknown, slot: Slot, facts: Facts, terms: Term[]): { line: string } | { problem: string } {
  if (typeof raw !== "string") return { problem: "it is missing" };
  const text = plainQuotes(raw);
  const own = text.replace(PLACEHOLDER, "");
  // The model may only state numbers through a fact, so it can't get one wrong.
  if (/\d/.test(own) || NUMBER_WORDS.test(own)) return { problem: "it has a number the app did not supply" };
  if (JOINED.test(text)) return { problem: "it joins a fact to other text" };
  const unknown = [...text.matchAll(PLACEHOLDER)].find(([, name]) => !Object.hasOwn(facts, name));
  if (unknown) return { problem: "it uses a fact that does not exist" };
  const line = text.replace(PLACEHOLDER, (_, name) => facts[name]);
  const problem = lineProblem(line, slot, terms);
  return problem ? { problem } : { line };
}

export function systemPrompt(tone: Tone): string {
  return `You write short lines for a 60-second year-in-review video about one developer's use of Claude Code. The video is silent, so every line is read, not heard.

You receive "facts" and "scenes". Rewrite the line of each scene. The headline above it stays, so don't repeat what it says.

Voice: ${TONES[tone]} Tease the habit, never the person. Late nights and weekend work are neutral: don't praise overwork, and don't sound worried about it.

Rules:
- To use a fact, write its name in double braces, such as {{commits}}. The app puts in the value, which already includes its unit: {{commits}} becomes "212 commits".
- Never write a number yourself, in digits or in words. Say only what the facts show.
- Don't link two facts unless the app did. Pull requests and projects are separate counts, so "{{pull_requests}} across {{projects}}" is a claim nobody checked.
- "most" is how many characters a line may have, and "words" how many words, both after the facts are filled in. "212 commits" is two words. Lines over either limit are thrown away, so stay well under.
- Use plain ASCII text. No emoji, hashtags, links or dashes used as pauses.
- A model that was used more is not a better model.
- Names such as "client-xyz" or "Project 1" are aliases that protect real clients. Don't guess what they stand for.
- The lines should read as one story, in the order given.`;
}

export const userPrompt = (slots: Slot[], facts: Facts) => JSON.stringify({ facts, scenes: slots }, null, 2);

/** The prompt, or an error if it says a protected name. Only its values are checked, because its own field names, such as "line", can be somebody's client too. */
export function safePrompt(slots: Slot[], facts: Facts, terms: Term[]): string {
  const said = [...Object.values(facts), ...slots.flatMap((s) => [s.headline, s.line])].join("\n");
  assertNoLeaks("the caption request", said, terms);
  return userPrompt(slots, facts);
}

export const replySchema = (slots: Slot[]) => JSON.stringify({
  type: "object",
  properties: Object.fromEntries(slots.map((s) => [s.scene, { type: "string" }])),
  required: slots.map((s) => s.scene),
  additionalProperties: false,
});

/**
 * The call gets no tools, settings, skills or MCP servers. It is not saved as a session either, or it
 * would count in next year's stats. run.sh makes the same call, and a test compares the two.
 */
export const claudeArgs = (system: string, schema: string) => [
  "-p", "--model", "opus", "--effort", "medium", "--output-format", "json", "--json-schema", schema,
  "--system-prompt", system, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
];

/** Takes the lines out of what the claude command printed. */
export function readReply(output: string): Record<string, unknown> {
  let reply: any;
  try {
    reply = JSON.parse(output);
  } catch {
    throw new Error("Claude gave no answer that can be read");
  }
  if (reply?.is_error) throw new Error(String(reply.result ?? "Claude returned an error").split("\n")[0]);
  if (!reply?.structured_output || typeof reply.structured_output !== "object") throw new Error("Claude did not return any lines");
  return reply.structured_output;
}

/** Asks through the user's own Claude Code, which they already have and are signed in to, so no API key is needed. */
export function askClaude(system: string, user: string, slots: Slot[], command = "claude"): Promise<Record<string, unknown>> {
  // An empty folder, so no project instructions are picked up.
  const cwd = mkdtempSync(join(tmpdir(), "cc-wrap-"));
  return new Promise<Record<string, unknown>>((done, fail) => {
    // Not spawn's own "timeout": when the command is missing, that timer keeps the app open until it ends.
    const child = spawn(command, claudeArgs(system, replySchema(slots)), { cwd, stdio: ["pipe", "pipe", "pipe"], signal: AbortSignal.timeout(180_000) });
    let output = "", errors = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { errors += chunk; });
    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") fail(new Error("the claude command was not found"));
      else fail(error.name === "AbortError" ? new Error("Claude took too long") : error);
    });
    // If claude stops before reading the prompt, "close" below reports it.
    child.stdin.on("error", () => {});
    child.on("close", (code) => {
      if (output.trim() === "") return fail(new Error(`claude stopped with code ${code}. ${errors.trim().split("\n").at(-1)}`.trim()));
      try {
        done(readReply(output));
      } catch (error) {
        fail(error);
      }
    });
    child.stdin.end(user);
  }).finally(() => rmSync(cwd, { recursive: true, force: true }));
}

/** The lines that passed every check, and why the others did not. */
export function finishLines(reply: Record<string, unknown>, slots: Slot[], facts: Facts, terms: Term[]): { lines: Lines; dropped: string[] } {
  const lines: Lines = {}, dropped: string[] = [];
  for (const slot of slots) {
    const result = finishLine(reply[slot.scene], slot, facts, terms);
    if ("line" in result) lines[slot.scene] = result.line;
    else dropped.push(`${slot.scene}: ${result.problem}`);
  }
  return { lines, dropped };
}

/** Identifies the numbers that a set of captions was written for. */
export const fingerprint = (slots: Slot[], facts: Facts) => createHash("sha256").update(userPrompt(slots, facts)).digest("hex").slice(0, 12);

/** Checks a captions.json that the user may have edited. Here a problem stops the run, so they can fix it. */
export function checkLines(edited: unknown, slots: Slot[], facts: Facts, terms: Term[]): Lines {
  if (!edited || typeof edited !== "object" || Array.isArray(edited)) throw new Error("The captions file needs one line of text per scene.");
  const { madeFor, ...texts } = edited as Record<string, unknown>;
  // The lines have numbers in them, which would be wrong beside newer stats.
  if (madeFor !== undefined && madeFor !== fingerprint(slots, facts)) throw new Error("These captions were written for different stats. Use the stats file they were made with, or run --ai-captions again.");
  const lines: Lines = {};
  for (const [scene, text] of Object.entries(texts)) {
    const slot = slots.find((s) => s.scene === scene);
    if (!slot) throw new Error(`The captions file has "${scene}", but this video has no line there. It has: ${slots.map((s) => s.scene).join(", ")}.`);
    if (typeof text !== "string") throw new Error(`The "${scene}" caption is not text.`);
    // The file also holds built-in lines, which may be longer: their scenes are timed for them.
    if (text === slot.line) continue;
    lines[scene] = plainQuotes(text);
    const problem = lineProblem(lines[scene], slot, terms);
    if (problem) throw new Error(`The "${scene}" caption can't be used: ${problem}.`);
  }
  return lines;
}
