// Checks what run.sh would share, using a stand-in for docker that only writes down its arguments.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { claudeArgs } from "../src/captions.ts";
import { localClock } from "../src/clock.ts";
import { readCodex, readKiro, readOpencode } from "../src/sources/local-tools.ts";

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

// Every "docker run" is written to its own file: docker-args-1, docker-args-2 and so on. The stand-in also keeps
// the databases and Kiro files it is given, because run.sh deletes them when it ends. It writes the caption request
// like the app, unless there is a file called no-request, and fails to make the video if there is one called no-video.
write("bin/docker", `#!/bin/bash
case "$1" in
  port) echo 127.0.0.1:49999;;
  build|pull) echo "$*" >> "$HOME/docker-prepare";;
esac
[ "$1" = run ] || exit 0
n=1; while [ -e "$HOME/docker-args-$n" ]; do n=$((n + 1)); done
printf "%s\\n" "$@" > "$HOME/docker-args-$n"

asked=no; video=no; captions=
for a in "$@"; do
  # The folder or file on the Mac that a --mount option shares.
  source="\${a#*src=}"; source="\${source%%\\"*}"
  case "$a" in
    --caption-request) asked=yes;;
    video) video=yes;;
    *",dst=/captions") captions="$source";;
    *-numbers.db*) mkdir -p "$HOME/given"; cp "$source" "$HOME/given/";;
    *"/kiro\\","*) cp -R "$source" "$HOME/given-kiro";;
  esac
done
if [ "$asked" = yes ] && [ ! -e "$HOME/no-request" ]; then
  for x in prompt.json system.txt schema.json; do printf 'the "%s"' "$x" > "$captions/$x"; done
fi
[ "$video" = no ] || [ ! -e "$HOME/no-video" ]
`);
// Stand-ins for the browser and for Claude, which must never really be called from a test.
write("bin/open", '#!/bin/bash\necho "$1" > "$HOME/opened"\n');
write("bin/curl", "#!/bin/bash\n");
write("bin/claude", '#!/bin/bash\nprintf "%s\\0" "$@" > "$HOME/claude-args"\ncat > "$HOME/claude-input"\nls -A > "$HOME/claude-folder"\n');
write(".gitconfig", '[mergetool "x"]\n\tpath = /Applications/Safari.app\n[includeIf "gitdir:~/work/"]\n\tpath = ~/.gitconfig-work\n');
write(".gitconfig-work", "[include]\n\tpath = .gitconfig-nested\n");
for (const file of [".gitconfig-nested", ".codex/auth.json", ".codex/state_9.sqlite", ".local/share/opencode/auth.json"]) write(file);
database(".codex/state_10.sqlite", `create table threads (model, created_at, tokens_used, first_user_message);
  insert into threads values ('gpt-5.6', 1780000000, 5, 'SECRET question');`);
database(".local/share/opencode/opencode.db", `create table account (access_token); insert into account values ('SECRET token');
  create table message (time_created, data);
  insert into message values (1780000000000, '{"role":"assistant","modelID":"glm-5","tokens":{"output":7},"text":"SECRET answer"}');`);
write(".kiro/sessions/a b/sess_1/session.json", JSON.stringify({ title: "SECRET title", workspacePaths: ["/SECRET"], createdAt: "2026-06-10T10:00:00Z", modelId: "claude-opus-5.5" }));
write(".kiro/sessions/a b/sess_1/messages.jsonl", "SECRET message");
write(".kiro/sessions/c/sess_2/session.json", JSON.stringify({ title: "no model yet", createdAt: "2026-06-11T10:00:00Z" }));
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

// A folder that looks like the repository, so the script never touches the real output folder and the video in it.
write("repo/Dockerfile");
write("repo/video/.keep");
copyFileSync(join(ROOT, "run.sh"), join(home, "repo/run.sh"));

const claudeWasAsked = () => existsSync(join(home, "claude-args"));

/** Runs the script with an answer to its question. Returns what it would share, relative to the home folder. */
function run(answer: string, ...options: string[]) {
  for (const file of readdirSync(home)) if (/^(docker-args|docker-prepare|claude-|opened|given)/.test(file)) rmSync(join(home, file), { recursive: true });
  const { CLAUDE_CONFIG_DIR: _, XDG_CONFIG_HOME: __, ...env } = process.env;
  const result = spawnSync("/bin/bash", [join(home, "repo/run.sh"), ...options], {
    input: answer, encoding: "utf8", env: { ...env, HOME: home, PATH: `${join(home, "bin")}:${process.env.PATH}` },
  });
  const calls: string[][] = [];
  while (existsSync(join(home, `docker-args-${calls.length + 1}`))) calls.push(readFileSync(join(home, `docker-args-${calls.length + 1}`), "utf8").split("\n"));
  const args = calls[0] ?? [];
  const readOnly = args.flatMap((a) => a.match(/"dst=(.+)",readonly$/)?.[1] ?? []).map((p) => p.slice(home.length + 1));
  const writable = args.filter((a) => a.startsWith("type=bind") && !a.endsWith(",readonly"));
  return { ...result, calls, args, readOnly, writable };
}

test("everything shared is needed, read-only and shared once", { skip }, () => {
  const { args, readOnly, writable } = run("\n");
  assert.deepEqual(readOnly.sort(), [
    ".claude/projects", ".codex/state_10.sqlite", ".gitconfig", ".gitconfig-nested", ".gitconfig-work", ".kiro/sessions", ".local/share/opencode/opencode.db",
    "alpha/.git", "beta, with comma/.git", "linked/.git", "super/.git", "super/sub/.git", "日本/.git", "東京/.git",
  ]);
  // The results, and a temporary folder for the caption request.
  assert.equal(writable.length, 2);
  assert.match(writable[0], /"dst=[^"]*\/output"$/);
  assert.match(writable[1], /,dst=\/captions$/);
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

test("from Kiro only the model and the time are shared, and they still give the same counts", { skip }, () => {
  run("\n");
  const given = join(home, "given-kiro"), clock = localClock("UTC");
  const files = readdirSync(given, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("session.json"));
  assert.equal(files.length, 2);
  for (const file of files) assert.doesNotMatch(readFileSync(join(given, file), "utf8"), /SECRET|title/);
  assert.deepEqual(readKiro(clock, given), readKiro(clock, join(home, ".kiro/sessions")));
  assert.equal(readKiro(clock, given).length, 1);
});

test("a piped script stops, because its own lines would answer the questions", { skip }, () => {
  const { status, stderr } = spawnSync("/bin/bash", [], { input: readFileSync(join(ROOT, "run.sh")), encoding: "utf8", env: { ...process.env, HOME: home, PATH: `${join(home, "bin")}:${process.env.PATH}` } });
  assert.equal(status, 1);
  assert.match(stderr, /Save this script first/);
});

test("when the video fails, the card is still shown and an older video is kept under another name", { skip }, () => {
  write("no-video");
  write("repo/output/video.mp4", "older");
  const { status, stderr, calls } = run("\n", "--no-ai-captions");
  rmSync(join(home, "no-video"));
  assert.equal(status, 1);
  assert.match(stderr, /your card is ready/);
  const page = calls.at(-1)!;
  assert.ok(page.includes("show"));
  assert.ok(!page.some((a) => a.includes("video.mp4")));
  assert.ok(!existsSync(join(home, "repo/output/video.mp4")));
  assert.equal(readFileSync(join(home, "repo/output/video.previous.mp4"), "utf8"), "older");
});

test("without a request, Claude is not asked and the video is still made", { skip }, () => {
  write("no-request");
  const { status, calls } = run("\n\n");
  rmSync(join(home, "no-request"));
  assert.equal(status, 0);
  assert.equal(claudeWasAsked(), false);
  assert.ok(calls[1].includes("video") && !calls[1].includes("--caption-reply"));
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

test("Claude is only asked after a yes, and no answer is not a yes", { skip }, () => {
  for (const [answer, options, asked] of [["\n\n", [], true], ["\ny\n", [], true], ["\nn\n", [], false], ["\nwhat\n", [], false], ["\n", [], false],
    ["\n", ["--ai-captions"], true], ["\n\n", ["--no-ai-captions"], false], ["\n\n", ["--no-video"], false]] as const) {
    const { status, stderr } = run(answer, ...options);
    assert.equal(status, 0, stderr);
    assert.equal(claudeWasAsked(), asked, `${JSON.stringify(answer)} ${options}`);
  }
});

test("Claude gets the request from an empty folder, with the same flags as npm start", { skip }, () => {
  const { calls } = run("\n\n", "--tone", "dry");
  const read = (file: string) => readFileSync(join(home, file), "utf8");
  assert.deepEqual(read("claude-args").split("\0").slice(0, -1), claudeArgs('the "system.txt"', 'the "schema.json"'));
  assert.equal(read("claude-input"), 'the "prompt.json"');
  assert.equal(read("claude-folder"), "");
  // First the numbers and the request, then the video, then the page.
  assert.equal(calls.length, 3);
  assert.ok(calls[0].includes("--no-video") && calls[0].includes("--caption-request") && calls[0].includes("dry"));
  assert.ok(calls[1].includes("video") && calls[1].includes("--caption-reply"));
  for (const call of calls.slice(0, 2)) assert.equal(call[call.indexOf("--network") + 1], "none");
  // The video run has no use for the history or the repositories.
  assert.ok(!calls[1].some((a) => /projects|\.git/.test(a)));
});

test("the page gets the finished files only, and only this computer can reach it", { skip }, () => {
  const page = (...options: string[]) => run("\n", "--no-ai-captions", ...options).calls.at(-1)!;
  const mounted = (call: string[]) => call.filter((a) => a.startsWith("type=")).map((a) => a.replace(/^.*,dst=/, ""));
  const full = page();
  assert.deepEqual(mounted(full), ["/results/card.png,readonly", "/results/video.mp4,readonly"]);
  assert.equal(full[full.indexOf("--publish") + 1], "127.0.0.1::8080");
  assert.ok(full.includes("--read-only"));
  assert.equal(readFileSync(join(home, "opened"), "utf8").trim(), "http://localhost:49999");
  // An older video in the folder must not appear beside a new card.
  assert.deepEqual(mounted(page("--no-video")), ["/results/card.png,readonly"]);
  assert.equal(run("\n", "--no-ai-captions", "--no-page").calls.length, 2);
});

test("in the repository the image is built, and anywhere else it is downloaded", { skip }, () => {
  const prepared = () => readFileSync(join(home, "docker-prepare"), "utf8");
  run("\n", "--no-ai-captions");
  assert.match(prepared(), /^build /);
  write("alone/.keep");
  copyFileSync(join(ROOT, "run.sh"), join(home, "alone/run.sh"));
  const alone = (env: object) => {
    rmSync(join(home, "docker-prepare"), { force: true });
    const { CLAUDE_CONFIG_DIR: _, XDG_CONFIG_HOME: __, CC_WRAP_IMAGE: ___, ...rest } = process.env;
    return spawnSync("/bin/bash", ["run.sh", "--no-ai-captions"], { cwd: join(home, "alone"), input: "\n", encoding: "utf8", env: { ...rest, HOME: home, PATH: `${join(home, "bin")}:${process.env.PATH}`, ...env } });
  };
  assert.equal(alone({ CC_WRAP_IMAGE: "example.test/cc-wrap" }).status, 0);
  assert.match(prepared(), /^pull .*example\.test\/cc-wrap/);
  assert.ok(existsSync(join(home, "alone/cc-wrap-output")));
  assert.equal(alone({}).status, 0);
  assert.match(prepared(), /^pull .* public\.ecr\.aws\/\w+\/cc-wrap:latest\n$/);
});

test("options that need the internet are refused", { skip }, () => {
  const { status, stderr, args } = run("\n", "--bedrock-region", "ap-northeast-1");
  assert.equal(status, 1);
  assert.match(stderr, /npm start/);
  assert.deepEqual(args, []);
});

test("--claude-only shares nothing from other tools", { skip }, () => {
  const { readOnly, args } = run("\n", "--claude-only");
  assert.deepEqual(readOnly.filter((p) => /codex|opencode|kiro/.test(p)), []);
  assert.ok(args.includes("--claude-only"));
});
