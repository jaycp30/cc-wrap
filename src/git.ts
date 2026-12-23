// Counts the commits you made with Claude. Two signs count, because each one misses some:
//   1. The commit has a "Co-Authored-By: Claude" line. People can switch that line off in their settings.
//   2. The commit was written while Claude was running "git commit". Old transcripts get deleted.
// Transcripts are not enough on their own: most commits are made in quiet mode and leave no hash behind.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { FileScan } from "./types.ts";

const run = promisify(execFile);

async function git(repo: string, ...args: string[]): Promise<string> {
  const { stdout } = await run("git", ["-C", repo, ...args], {
    timeout: 30_000, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
  });
  return stdout;
}

// A call can wait hours for permission. The commit itself comes at the end, so only that part counts.
const LONGEST_RUN = 10 * 60_000;
// Git keeps whole seconds, so a commit can look slightly older than the call that made it.
const SLACK = 1000;

export interface CommitCount {
  mine: number;
  /** Claude co-authored commits under other emails: colleagues, or an address missing from the config. */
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
        // Exits with an error when no email is configured, which is fine.
        const email = await git(repo, "config", "user.email").catch(() => "");
        const emails = new Set([email, ...extraEmails].map((e) => e.trim().toLowerCase()).filter(Boolean));
        const log = await git(repo, "log", "--all", "--no-merges", "--format=%at%x1f%ae%x1f%(trailers:key=Co-Authored-By,valueonly,separator=%x2C)");
        for (const line of log.split("\n")) {
          const [time, author, coAuthors] = line.split("\x1f");
          const instant = Number(time) * 1000;
          if (!author || !inRange(instant)) continue;
          const isMine = emails.has(author.toLowerCase());
          if (!/claude|anthropic/i.test(coAuthors ?? "") && !(isMine && madeByClaude(instant))) continue;
          // Author time survives a rebase or cherry-pick, so copies of one commit count once.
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
