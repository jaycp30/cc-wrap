import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { countCommits } from "../src/git.ts";
import { projectFor } from "../src/projects.ts";
import { listTranscripts, scanAll, scanFile } from "../src/scan.ts";

const temp = () => realpathSync(mkdtempSync(join(tmpdir(), "cr-")));
const ts = "2026-06-10T10:00:00Z";
const assistant = (id: string, output: number, content: unknown[] = []) =>
  ({ type: "assistant", timestamp: ts, sessionId: "s", cwd: "/w", requestId: "r", message: { id, model: "claude-opus-5-5", content, usage: { output_tokens: output } } });
const jsonl = (rows: unknown[]) => rows.map((r) => (typeof r === "string" ? r : JSON.stringify(r))).join("\n");

test("streamed lines merge, and synthetic replies and broken lines are left out", async () => {
  const file = join(temp(), "a.jsonl");
  writeFileSync(file, jsonl([
    assistant("m1", 5), assistant("m1", 40), assistant("m2", 7),
    { ...assistant("m3", 0), message: { id: "m3", model: "<synthetic>", content: [] } },
    '{"type":"assistant", broken', { type: "future-type", timestamp: ts, note: '"assistant"' },
  ]));
  const result = await scanFile(file);
  assert.deepEqual(result.replies.map((r) => r.output), [40, 7]);
  assert.equal(result.badLines, 1);
});

test("pull requests come from link records and successful gh commands", async () => {
  const file = join(temp(), "a.jsonl");
  const call = (id: string, command: string) => assistant(id, 1, [{ type: "tool_use", id, name: "Bash", input: { command } }]);
  const result = (id: string, text: string, is_error = false) =>
    ({ type: "user", timestamp: ts, message: { content: [{ type: "tool_result", tool_use_id: id, is_error, content: text }] } });
  writeFileSync(file, jsonl([
    { type: "pr-link", timestamp: ts, prUrl: "https://github.com/o/r/pull/1" },
    call("a", "gh pr create --fill"), result("a", "https://github.com/o/r/pull/2\n"),
    call("b", "gh pr create"), result("b", "exists: https://github.com/o/r/pull/3", true),
    call("c", "gh pr view"), result("c", "https://github.com/o/r/pull/4"),
  ]));
  assert.deepEqual((await scanFile(file)).prs.map((p) => p.url), ["https://github.com/o/r/pull/1", "https://github.com/o/r/pull/2"]);
});

test("the times when Claude ran git commit are kept, also when a later step failed", async () => {
  const file = join(temp(), "a.jsonl");
  const call = (id: string, command: string) => assistant(id, 1, [{ type: "tool_use", id, name: "Bash", input: { command } }]);
  const later = "2026-06-10T10:00:04Z";
  const result = (id: string, is_error = false) => ({ type: "user", timestamp: later, message: { content: [{ type: "tool_result", tool_use_id: id, is_error, content: "" }] } });
  writeFileSync(file, jsonl([
    call("a", "cd x && git -C . commit -qm y"), result("a"), call("b", "git commit -m y && git push"), result("b", true),
    call("c", "git status; echo commit"), result("c"),
  ]));
  assert.deepEqual((await scanFile(file)).commitRuns, [{ from: ts, to: later }, { from: ts, to: later }]);
});

test("workers read every file, including subagent folders", async () => {
  const dir = temp();
  mkdirSync(join(dir, "p", "s", "subagents"), { recursive: true });
  for (let i = 0; i < 7; i++) writeFileSync(join(dir, "p", i < 5 ? `${i}.jsonl` : `s/subagents/${i}.jsonl`), jsonl([assistant(`m${i}`, 1)]));
  const scans = await scanAll(await listTranscripts(dir));
  assert.equal(scans.flatMap((s) => s.replies).length, 7);
});

// Temporary folders never count as projects.
test("worktrees, subfolders and deleted folders count as their main project", (t) => {
  mkdirSync("output", { recursive: true });
  const root = realpathSync(mkdtempSync(join("output", "repo-")));
  t.after(() => [root, `${root}-linked`].forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=me@example.com", ...args], { stdio: "pipe" });
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "x");
  git("worktree", "add", "-q", `${root}-linked`);
  mkdirSync(join(root, "sub"));
  assert.equal(projectFor(join(root, "sub"))?.path, root);
  assert.equal(projectFor(join(root, "sub", "deleted", "folder"))?.path, root);
  assert.equal(projectFor(join(root, ".claude", "worktrees", "gone"))?.path, root);
  assert.equal(projectFor(`${root}-linked`)?.path, root);
  assert.equal(projectFor("/private/tmp/scratch"), null);
  assert.equal(projectFor(homedir())?.path, homedir());
});

test("only my Claude co-authored commits count, and rebased copies count once", async () => {
  const repo = temp();
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" });
  git("init", "-q");
  git("config", "user.name", "t");
  git("config", "user.email", "Me@example.com");
  const commit = (message: string, date: string, author = "Me <me@example.com>") =>
    git("commit", "-q", "--allow-empty", "--date", date, "--author", author, "-m", message);
  const claude = "\n\nCo-Authored-By: Claude <noreply@anthropic.com>";
  commit(`mine${claude}`, "2026-06-10T10:00:00Z");
  commit("mine alone", "2026-06-10T11:00:00Z");
  commit(`colleague${claude}`, "2026-06-10T12:00:00Z", "Other <other@example.com>");
  commit(`last year${claude}`, "2025-06-10T10:00:00Z");
  git("checkout", "-q", "--orphan", "rebased");
  commit(`mine, reworded${claude}`, "2026-06-10T10:00:00Z");
  const count = await countCommits([repo, "/no/such/repo"], [], (at) => new Date(at).getUTCFullYear() === 2026);
  assert.deepEqual(count, { mine: 1, others: 1, reposRead: 1, reposFailed: 1 });

  const mine = async (from: string, to: string) => (await countCommits([repo], [], () => true, [{ from: `2026-06-10T${from}Z`, to: `2026-06-10T${to}Z` }])).mine;
  assert.equal(await mine("10:59:58", "11:00:02"), 3, "the lone commit joins the two co-authored ones");
  assert.equal(await mine("11:00:05", "11:00:09"), 2, "Claude ran it later");
  assert.equal(await mine("08:00:00", "14:00:00"), 2, "a call that waited hours for permission only counts at its end");
});

test("skills count when Claude runs them or the user types them, but commands do not", async () => {
  const file = join(temp(), "a.jsonl");
  const user = (uuid: string, text: string, extra = {}) => ({ type: "user", uuid, timestamp: ts, message: { content: [{ type: "text", text }] }, ...extra });
  const loaded = (name: string) => `Base directory for this skill: /home/me/.claude/skills/${name}\n\n# Title`;
  writeFileSync(file, jsonl([
    assistant("m1", 1, [{ type: "tool_use", id: "t1", name: "Skill", input: { skill: "docx" } }]),
    user("u1", loaded("docx"), { sourceToolUseID: "t1" }),
    user("u2", "<command-name>/pdf</command-name>"), user("u3", loaded("pdf")),
    user("u4", "<command-name>/model</command-name>"),
    user("u5", `Someone quoted "${loaded("xlsx")}"`),
  ]));
  assert.deepEqual((await scanFile(file)).skills.map((s) => s.name), ["docx", "pdf"]);
});

test("sub-agents count once they have started, even if they were cut short", async () => {
  const file = join(temp(), "a.jsonl");
  const launch = (id: string, name: string, input: object) => assistant(id, 1, [{ type: "tool_use", id, name, input }]);
  const failed = (id: string, content: unknown) => ({ type: "user", timestamp: ts, message: { content: [{ type: "tool_result", tool_use_id: id, is_error: true, content }] } });
  writeFileSync(file, jsonl([
    launch("a", "Agent", { subagent_type: "Explore" }), launch("b", "Agent", {}), launch("c", "Task", { subagent_type: "Plan" }),
    launch("d", "Agent", { subagent_type: "missing" }), failed("d", "Agent type 'missing' not found."),
    launch("e", "Agent", { subagent_type: "fork" }), failed("e", [{ type: "text", text: "Agent terminated early due to an API error" }]),
  ]));
  assert.deepEqual((await scanFile(file)).subagents.map((s) => s.name), ["Explore", "general-purpose", "Plan", "fork"]);
});

test("a line with a date that does not exist is skipped, not the whole history", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "cr-")), "dates.jsonl");
  const row = (id: string, timestamp: string) => JSON.stringify({ type: "assistant", timestamp, requestId: id, message: { id, model: "claude-opus-5-6", usage: { output_tokens: 5 } } });
  writeFileSync(path, [row("a", "2026-05-04T10:00:00Z"), row("b", "not a date"), row("c", "2026-13-45T10:00:00Z")].join("\n"));
  const { replies, badLines } = await scanFile(path);
  assert.equal(replies.length, 1);
  assert.equal(badLines, 2);
});
