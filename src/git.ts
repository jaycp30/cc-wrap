// A commit counts if it names Claude as co-author, or was written while Claude ran "git commit".

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { FileScan } from "./types.ts";

const run = promisify(execFile);

// A repository's own settings can name programs for git to run, to fetch a missing commit or to check a signature.
async function git(repo: string, ...args: string[]): Promise<string> {
  const { stdout } = await run("git", ["-C", repo, ...args], {
    timeout: 30_000, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_ALLOW_PROTOCOL: "none" },
  });
  return stdout;
}

// A call can wait hours for permission, so only the end counts.
const LONGEST_RUN = 10 * 60_000;
// Git keeps whole seconds.
const SLACK = 1000;

export interface CommitCount {
  mine: number;
  others: number;
  reposRead: number;
  reposFailed: number;
}

export async function countCommits(repos: string[], extraEmails: string[], inRange: (instant: number) => boolean, runs: FileScan["commitRuns"] = []): Promise<CommitCount> {
  const windows = runs.map((run) => {
    const to = Date.parse(run.to);
    return { from: Math.max(Date.parse(run.from), to - LONGEST_RUN) - SLACK, to: to + SLACK };
  });
  const madeByClaude = (instant: number) => windows.some(({ from, to }) => instant >= from && instant <= to);
  const mine = new Set<string>();
  const others = new Set<string>();
  let reposRead = 0;
  let reposFailed = 0;
  const queue = [...repos];

  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let repo = queue.shift(); repo; repo = queue.shift()) {
      try {
        const email = await git(repo, "config", "user.email").catch(() => "");
        const emails = new Set([email, ...extraEmails].map((e) => e.trim().toLowerCase()).filter(Boolean));
        const log = await git(repo, "log", "--all", "--no-merges", "--no-show-signature", "--format=%at%x1f%ae%x1f%(trailers:key=Co-Authored-By,valueonly,separator=%x2C)");
        for (const line of log.split("\n")) {
          const [time, author, coAuthors] = line.split("\x1f");
          const instant = Number(time) * 1000;
          if (!author || !inRange(instant)) continue;
          const isMine = emails.has(author.toLowerCase());
          if (!/claude|anthropic/i.test(coAuthors ?? "") && !(isMine && madeByClaude(instant))) continue;
          // Author time survives a rebase, so copies count once.
          (isMine ? mine : others).add(`${time}|${author.toLowerCase()}`);
        }
        reposRead++;
      } catch {
        reposFailed++;
      }
    }
  }));
  for (const key of mine) others.delete(key);
  return { mine: mine.size, others: others.size, reposRead, reposFailed };
}
