// Models used in other tools on this computer. Each reader returns model, day and a count, and
// returns nothing when the tool is not installed. No conversation text is read.

import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { LocalTime } from "../clock.ts";
import type { GuestRow } from "../types.ts";

type Clock = (instant: string | number) => LocalTime;

/** Queries a private copy, so we never lock or change a database another app is using. */
function queryCopy(path: string, sql: string): Record<string, any>[] {
  const dir = mkdtempSync(join(tmpdir(), "cc-wrap-"));
  try {
    const copy = join(dir, "copy.db");
    copyFileSync(path, copy);
    if (existsSync(`${path}-wal`)) copyFileSync(`${path}-wal`, `${copy}-wal`);
    const db = new DatabaseSync(copy);
    try {
      return db.prepare(sql).all() as Record<string, any>[];
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function readCodex(clock: Clock, root = join(homedir(), ".codex")): GuestRow[] {
  if (!existsSync(root)) return [];
  // The file name carries a schema number, such as state_5.sqlite. Use the newest.
  const version = (f: string) => Number(f.match(/^state_(\d+)\.sqlite$/)?.[1] ?? -1);
  const file = readdirSync(root).filter((f) => version(f) >= 0).sort((a, b) => version(b) - version(a))[0];
  if (!file) return [];
  // Threads with no tokens were opened but never answered.
  return queryCopy(join(root, file), "select model, created_at from threads where tokens_used > 0 and model is not null")
    .map((r) => ({ source: "Codex", model: String(r.model), day: clock(Number(r.created_at) * 1000).day, uses: 1 }));
}

export function readOpencode(clock: Clock, root = join(homedir(), ".local", "share", "opencode")): GuestRow[] {
  const path = join(root, "opencode.db");
  if (!existsSync(path)) return [];
  return queryCopy(path, `select json_extract(data, '$.modelID') as model, time_created as at from message
    where json_extract(data, '$.role') = 'assistant' and json_extract(data, '$.tokens.output') > 0`)
    .filter((r) => r.model)
    .map((r) => ({ source: "opencode", model: String(r.model), day: clock(Number(r.at)).day, uses: 1 }));
}

export function readKiro(clock: Clock, root = join(homedir(), ".kiro", "sessions")): GuestRow[] {
  if (!existsSync(root)) return [];
  const rows: GuestRow[] = [];
  for (const name of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!name.endsWith("session.json")) continue;
    const session = JSON.parse(readFileSync(join(root, name), "utf8"));
    if (typeof session.modelId !== "string" || !session.createdAt) continue;
    rows.push({ source: "Kiro", model: session.modelId, day: clock(session.createdAt).day, uses: 1 });
  }
  return rows;
}
