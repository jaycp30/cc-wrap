// Reads Claude Code transcripts. Files are spread over worker threads because a busy year is
// several gigabytes. Only counts, ids, times and folder paths leave a worker, never message text.

import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Worker } from "node:worker_threads";
import type { FileScan, Reply } from "./types.ts";

const PR_URL = /https:\/\/[^\s"'\\<>]+\/pull\/\d+/g;

export async function scanFile(path: string): Promise<FileScan> {
  const replies = new Map<string, Reply>();
  const tools = new Map<string, { id: string; name: string; ts: string }>();
  const prs: FileScan["prs"] = [];
  const prCommands = new Set<string>();
  let badLines = 0;

  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    // Parsing is the slow part, so skip lines that cannot matter.
    const mayBePrResult = prCommands.size > 0 && line.includes('"tool_result"');
    if (!line.includes('"assistant"') && !line.includes('"pr-link"') && !mayBePrResult) continue;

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
        if (block?.type !== "tool_result" || !prCommands.delete(block.tool_use_id) || block.is_error) continue;
        for (const url of JSON.stringify(block.content ?? "").match(PR_URL) ?? []) prs.push({ url, ts });
      }
    } else if (row.type === "assistant" && row.message && typeof row.message.model === "string") {
      const { message } = row;
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block?.type !== "tool_use" || typeof block.name !== "string") continue;
        tools.set(block.id, { id: block.id, name: block.name, ts });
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
  return { replies: [...replies.values()], tools: [...tools.values()], prs, badLines };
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
