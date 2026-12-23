import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const TEMP = /^(\/private)?\/(tmp|var\/folders)\//;

export interface Project {
  path: string;
  isRepo: boolean;
}

export function projectFor(cwd: string): Project | null {
  if (!cwd || TEMP.test(cwd)) return null;
  // Worktree folders are often deleted, so go by the path too.
  const start = cwd.replace(/\/\.claude\/worktrees\/.*$/, "");
  for (let dir = start; ; dir = dirname(dir)) {
    const git = join(dir, ".git");
    if (existsSync(git)) return { path: statSync(git).isDirectory() ? dir : mainCheckout(dir, git), isRepo: true };
    if (dirname(dir) === dir) return { path: start, isRepo: false };
  }
}

function mainCheckout(dir: string, gitFile: string): string {
  const target = readFileSync(gitFile, "utf8").match(/^gitdir:\s*(.+)$/m)?.[1]?.trim();
  const main = target && resolve(dir, target).match(/^(.*)\/\.git\/worktrees\/[^/]+$/)?.[1];
  return main || dir;
}
