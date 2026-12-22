// Counts commits co-authored by Claude. Transcripts cannot answer this, because most commits are
// made in quiet mode and leave no hash behind, so we ask the local repositories.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

async function git(repo: string, ...args: string[]): Promise<string> {
  const { stdout } = await run("git", ["-C", repo, ...args], {
    timeout: 30_000, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
  });
  return stdout;
}

export interface CommitCount {
  mine: number;
  /** Claude co-authored commits under other emails: colleagues, or an address missing from the config. */
  others: number;
  reposRead: number;
  reposFailed: number;
}

export async function countCommits(repos: string[], extraEmails: string[], inRange: (instant: number) => boolean): Promise<CommitCount> {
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
          if (!coAuthors || !/claude|anthropic/i.test(coAuthors) || !inRange(Number(time) * 1000)) continue;
          // Author time survives a rebase or cherry-pick, so copies of one commit count once.
          (emails.has(author.toLowerCase()) ? mine : others).add(`${time}|${author.toLowerCase()}`);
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
