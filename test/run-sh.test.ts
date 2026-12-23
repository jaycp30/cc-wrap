// Checks what run.sh would share, using a stand-in for docker that only writes down its arguments.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { localClock } from "../src/clock.ts";
import { readCodex, readOpencode } from "../src/sources/local-tools.ts";

const ROOT = join(import.meta.dirname, "..");
const skip = process.platform === "darwin" && process.arch === "arm64" ? false : "run.sh is for Macs with Apple silicon";

// Not in the system's temporary folder, because the app ignores work done there.
mkdirSync(join(ROOT, "output"), { recursive: true });
const home = mkdtempSync(join(ROOT, "output", "run-sh-test-"));
after(() => rmSync(home, { recursive: true, force: true }));

const write = (path: string, text = "") => {
  mkdirSync(dirname(join(home, path)), { recursive: true });
  writeFileSync(join(home, path), text, { mode: 0o755 });
};
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@example.com", ...args], { cwd: home, stdio: "ignore" });

const database = (path: string, sql: string) => {
  write(path);
  const db = new DatabaseSync(join(home, path));
  db.exec(sql);
  db.close();
};

// The stand-in also keeps the databases it is given, because run.sh deletes them when it ends.
write("bin/docker", `#!/bin/bash
[ "$1" = run ] || exit 0
printf "%s\\n" "$@" > "$HOME/docker-args"
for a in "$@"; do case "$a" in *-numbers.db*) f="\${a#*src=}"; f="\${f%%\\"*}"; mkdir -p "$HOME/given"; cp "$f" "$HOME/given/";; esac; done
`);
write(".gitconfig", '[mergetool "x"]\n\tpath = /Applications/Safari.app\n[includeIf "gitdir:~/work/"]\n\tpath = ~/.gitconfig-work\n');
write(".gitconfig-work", "[include]\n\tpath = .gitconfig-nested\n");
for (const file of [".gitconfig-nested", ".codex/auth.json", ".codex/state_9.sqlite", ".local/share/opencode/auth.json"]) write(file);
database(".codex/state_10.sqlite", `create table threads (model, created_at, tokens_used, first_user_message);
  insert into threads values ('gpt-5.6', 1780000000, 5, 'SECRET question');`);
database(".local/share/opencode/opencode.db", `create table account (access_token); insert into account values ('SECRET token');
  create table message (time_created, data);
  insert into message values (1780000000000, '{"role":"assistant","modelID":"glm-5","tokens":{"output":7},"text":"SECRET answer"}');`);
for (const repo of ["alpha", "beta, with comma", "日本", "東京", "part"]) git("init", repo);
for (const repo of ["alpha", "part"]) git("-C", repo, "commit", "--allow-empty", "-m", "x");
git("init", "super");
git("-C", "super", "-c", "protocol.file.allow=always", "submodule", "add", join(home, "part"), "sub");
git("-C", "alpha", "worktree", "add", "../linked");
write("alpha/src/deep/.keep");
// Only the submodule of "super" was used, never "super" itself.
const folders = ["alpha/src/deep", "alpha/.claude/worktrees/gone", "linked", "beta, with comma", "日本", "super/sub"].map((f) => join(home, f));
write(".claude/projects/p/one.jsonl", [...folders, "/deleted/and/not-a-repo"].map((cwd) => JSON.stringify({ cwd })).join("\n"));
// A stray zero byte makes grep treat a file as binary.
write(".claude/projects/p/two.jsonl", `\0\n${JSON.stringify({ cwd: join(home, "東京") })}\n`);

/** Runs the script with an answer to its question. Returns what it would share, relative to the home folder. */
function run(answer: string, ...options: string[]) {
  rmSync(join(home, "docker-args"), { force: true });
  const { CLAUDE_CONFIG_DIR: _, XDG_CONFIG_HOME: __, ...env } = process.env;
  const result = spawnSync("/bin/bash", [join(ROOT, "run.sh"), ...options], {
    input: answer, encoding: "utf8", env: { ...env, HOME: home, PATH: `${join(home, "bin")}:${process.env.PATH}` },
  });
  const args = existsSync(join(home, "docker-args")) ? readFileSync(join(home, "docker-args"), "utf8").split("\n") : [];
  const readOnly = args.flatMap((a) => a.match(/"dst=(.+)",readonly$/)?.[1] ?? []).map((p) => p.slice(home.length + 1));
  const writable = args.filter((a) => a.startsWith("type=bind") && !a.endsWith(",readonly"));
  return { ...result, args, readOnly, writable };
}

test("everything shared is needed, read-only and shared once", { skip }, () => {
  const { args, readOnly, writable } = run("\n");
  assert.deepEqual(readOnly.sort(), [
    ".claude/projects", ".codex/state_10.sqlite", ".gitconfig", ".gitconfig-nested", ".gitconfig-work", ".local/share/opencode/opencode.db",
    "alpha/.git", "beta, with comma/.git", "linked/.git", "super/.git", "super/sub/.git", "日本/.git", "東京/.git",
  ]);
  assert.equal(writable.length, 1);
  assert.match(writable[0], /"dst=[^"]*\/output"$/);
  assert.equal(args[args.indexOf("--network") + 1], "none");
});

test("databases are shared without messages or login tokens, and still give the same counts", { skip }, () => {
  run("\n");
  const given = join(home, "given");
  for (const name of ["Codex", "opencode"]) assert.ok(!readFileSync(join(given, `${name}-numbers.db`)).includes("SECRET"), name);
  const clock = localClock("UTC");
  // Put the copies where the app looks for them, as the container does.
  for (const [name, folder, file] of [["Codex", "c", "state_10.sqlite"], ["opencode", "o", "opencode.db"]]) {
    mkdirSync(join(given, folder), { recursive: true });
    copyFileSync(join(given, `${name}-numbers.db`), join(given, folder, file));
  }
  assert.deepEqual(readCodex(clock, join(given, "c")), readCodex(clock, join(home, ".codex")));
  assert.deepEqual(readOpencode(clock, join(given, "o")), readOpencode(clock, join(home, ".local/share/opencode")));
  assert.equal(readOpencode(clock, join(given, "o")).length, 1);
});

test("every repository that is shared is in the list", { skip }, () => {
  const listed = [...run("\n").stdout.matchAll(/^ +\d+ {2}~\/(.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(listed, ["alpha", "beta, with comma", "super", "日本", "東京"]);
});

test("leaving out a repository also leaves out its linked worktrees and submodules", { skip }, () => {
  assert.deepEqual(run("1 3\n").readOnly.filter((p) => p.endsWith(".git")).sort(), ["beta, with comma/.git", "日本/.git", "東京/.git"]);
});

test("a wrong number is asked again, and no answer stops the run", { skip }, () => {
  assert.deepEqual(run("9\n*\n1 2 3 4 5\n").readOnly.filter((p) => p.endsWith(".git")), []);
  const silent = run("");
  assert.equal(silent.status, 1);
  assert.deepEqual(silent.args, []);
});

test("options that need the internet are refused", { skip }, () => {
  const { status, stderr, args } = run("\n", "--ai-captions");
  assert.equal(status, 1);
  assert.match(stderr, /npm start/);
  assert.deepEqual(args, []);
});

test("--claude-only shares nothing from other tools", { skip }, () => {
  const { readOnly, args } = run("\n", "--claude-only");
  assert.deepEqual(readOnly.filter((p) => /codex|opencode|kiro/.test(p)), []);
  assert.ok(args.includes("--claude-only"));
});
