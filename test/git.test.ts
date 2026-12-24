import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { countCommits } from "../src/git.ts";

// A repository whose settings run a script that leaves the file "ran".
function hostileRepo() {
  const repo = mkdtempSync(join(tmpdir(), "cr-git-"));
  const git = (args: string[], input?: string) => execFileSync("git", ["-C", repo, ...args], { input, encoding: "utf8" }).trim();
  git(["init", "-q"]);
  git(["config", "user.email", "me@example.com"]);
  const script = join(repo, ".git", "script.sh"), ran = join(repo, "ran");
  writeFileSync(script, `#!/bin/sh\ntouch "${ran}"\n`, { mode: 0o755 });
  const tree = git(["write-tree"]), who = "Me <me@example.com> 1780000000 +0000";
  const signature = "gpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----";
  const commit = git(["hash-object", "-t", "commit", "-w", "--stdin"], `tree ${tree}\nauthor ${who}\ncommitter ${who}\n${signature}\n\nx\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n`);
  git(["update-ref", "HEAD", commit]);
  return { repo, git, script, ran: () => existsSync(ran) };
}

test("a repository can't run its own program as the signature checker", async () => {
  const { repo, git, script, ran } = hostileRepo();
  git(["config", "log.showSignature", "true"]);
  git(["config", "gpg.program", script]);
  assert.deepEqual(await countCommits([repo], [], () => true), { mine: 1, others: 0, reposRead: 1, reposFailed: 0 });
  assert.equal(ran(), false);
});

test("a repository can't run its own program to fetch a missing commit", async () => {
  const { repo, git, script, ran } = hostileRepo();
  for (const [name, value] of [["core.repositoryformatversion", "1"], ["extensions.partialClone", "o"], ["remote.o.promisor", "true"], ["remote.o.url", `ext::sh ${script}`], ["protocol.ext.allow", "always"]]) git(["config", name, value]);
  writeFileSync(join(repo, ".git", "refs", "heads", "missing"), `${"1".repeat(40)}\n`);
  await countCommits([repo], [], () => true);
  assert.equal(ran(), false);
});
