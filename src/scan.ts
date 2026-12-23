// Reads Claude Code transcripts. Files are spread over worker threads because a busy year is
// several gigabytes. Only counts, ids, times and folder paths leave a worker, never message text.

import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { Worker } from "node:worker_threads";
import type { FileScan, Reply } from "./types.ts";

// Claude Code writes this line when a skill loads. Commands such as /model never produce it.
const SKILL_LOADED = "Base directory for this skill: ";
// Claude Code's words for a sub-agent that ran but was cut short. Other failures mean it never started.
const SUBAGENT_CUT_SHORT = "Agent terminated early";
const GIT_COMMIT = /\bgit\b[^\n;|&]*\bcommit\b/;
const PR_URL = /https:\/\/[^\s"'\\<>]+\/pull\/\d+/g;

export async function scanFile(path: string): Promise<FileScan> {
  const replies = new Map<string, Reply>();
  const tools = new Map<string, { id: string; name: string; ts: string }>();
  const skills = new Map<string, { id: string; name: string; ts: string }>();
  const subagents = new Map<string, { id: string; name: string; ts: string }>();
  const prs: FileScan["prs"] = [];
  const commitRuns: FileScan["commitRuns"] = [];
  // Calls whose result still has to be read.
  const prCommands = new Set<string>();
  const launches = new Set<string>();
  const commitCalls = new Map<string, string>();
  let badLines = 0;

  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    // Parsing is the slow part, so skip lines that cannot matter.
    const mayBeResult = prCommands.size + launches.size + commitCalls.size > 0 && line.includes('"tool_result"');
    if (!line.includes('"assistant"') && !line.includes('"pr-link"') && !line.includes(SKILL_LOADED) && !mayBeResult) continue;

    let row: any;
    try {
      row = JSON.parse(line);
    } catch {
      badLines++;
      continue;
    }
    const ts = row?.timestamp;
    if (typeof ts !== "string") continue;

    if (row.type === "pr-link" && typeof row.prUrl === "string") {
      prs.push({ url: row.prUrl, ts });
    } else if (row.type === "user" && Array.isArray(row.message?.content)) {
      for (const block of row.message.content) {
        // Skills that Claude started have a sourceToolUseID and are counted from the Skill call below.
        if (block?.type === "text" && !row.sourceToolUseID && String(block.text).startsWith(SKILL_LOADED)) {
          const folder = block.text.slice(SKILL_LOADED.length).split("\n", 1)[0].trim();
          skills.set(row.uuid, { id: row.uuid, name: basename(folder), ts });
        }
        const from = block?.type === "tool_result" && commitCalls.get(block.tool_use_id);
        if (from) {
          // Failed calls are kept too: "git commit && git push" can commit and then fail.
          commitRuns.push({ from, to: ts });
          commitCalls.delete(block.tool_use_id);
        }
        if (block?.type === "tool_result" && launches.delete(block.tool_use_id) && block.is_error
          && !JSON.stringify(block.content ?? "").includes(SUBAGENT_CUT_SHORT)) subagents.delete(block.tool_use_id);
        if (block?.type !== "tool_result" || !prCommands.delete(block.tool_use_id) || block.is_error) continue;
        for (const url of JSON.stringify(block.content ?? "").match(PR_URL) ?? []) prs.push({ url, ts });
      }
    } else if (row.type === "assistant" && row.message && typeof row.message.model === "string") {
      const { message } = row;
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block?.type !== "tool_use" || typeof block.name !== "string") continue;
        tools.set(block.id, { id: block.id, name: block.name, ts });
        if (block.name === "Skill" && typeof block.input?.skill === "string") skills.set(block.id, { id: block.id, name: block.input.skill, ts });
        // "Task" is the older name of the Agent tool. Leaving the kind out starts a general-purpose one.
        if (block.name === "Agent" || block.name === "Task") {
          subagents.set(block.id, { id: block.id, name: String(block.input?.subagent_type || "general-purpose"), ts });
          launches.add(block.id);
        }
        if (block.name === "Bash" && GIT_COMMIT.test(String(block.input?.command ?? ""))) commitCalls.set(block.id, ts);
        if (block.name === "Bash" && String(block.input?.command ?? "").includes("gh pr create")) prCommands.add(block.id);
      }
      if (message.model === "<synthetic>") continue;
      const usage = message.usage ?? {};
      const key = `${message.id ?? row.uuid}|${row.requestId ?? ""}`;
      const reply: Reply = {
        key, ts, model: message.model, sessionId: row.sessionId ?? "", cwd: row.cwd ?? "",
        output: usage.output_tokens ?? 0,
        input: usage.input_tokens ?? 0,
        cacheRead: usage.cache_read_input_tokens ?? 0,
        cacheWrite: usage.cache_creation_input_tokens ?? 0,
      };
      const earlier = replies.get(key);
      replies.set(key, earlier ? mergeReply(earlier, reply) : reply);
    }
  }
  return { replies: [...replies.values()], tools: [...tools.values()], skills: [...skills.values()], subagents: [...subagents.values()], prs, commitRuns, badLines };
}

/** One reply is written as several lines, and copied whole when a session is resumed. */
export function mergeReply(a: Reply, b: Reply): Reply {
  const first = a.ts <= b.ts ? a : b;
  return {
    ...first,
    output: Math.max(a.output, b.output),
    input: Math.max(a.input, b.input),
    cacheRead: Math.max(a.cacheRead, b.cacheRead),
    cacheWrite: Math.max(a.cacheWrite, b.cacheWrite),
  };
}

export async function listTranscripts(projectsDir: string): Promise<string[]> {
  const names = await readdir(projectsDir, { recursive: true });
  const files = await Promise.all(names.filter((n) => n.endsWith(".jsonl")).map(async (n) => {
    const path = join(projectsDir, n);
    const info = await stat(path);
    return { path, size: info.size, isFile: info.isFile() };
  }));
  // Largest first, so one huge file does not start last and hold everything up.
  return files.filter((f) => f.isFile).sort((a, b) => b.size - a.size).map((f) => f.path);
}

export async function scanAll(paths: string[]): Promise<FileScan[]> {
  if (paths.length === 0) return [];
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
  const queue = [...paths];
  const results: FileScan[] = [];
  const size = Math.min(4, Math.max(1, availableParallelism() - 1), paths.length);

  await Promise.all(Array.from({ length: size }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(`./scan-worker.${extension}`, import.meta.url));
    const next = () => {
      const path = queue.shift();
      if (path) worker.postMessage(path);
      else worker.terminate().then(() => done(), fail);
    };
    worker.on("message", (result: FileScan) => { results.push(result); next(); });
    worker.on("error", fail);
    next();
  })));
  return results;
}
