// Works out which project a working folder belongs to, so worktrees and subfolders count once.

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const TEMP = /^(\/private)?\/(tmp|var\/folders)\//;

export interface Project {
  path: string;
  isRepo: boolean;
}

/** Returns null for temporary folders, which are not projects. */
export function projectFor(cwd: string): Project | null {
  if (!cwd || TEMP.test(cwd)) return null;
  // Worktree folders are often deleted later, so go by the path and not only by what is on disk.
  const start = cwd.replace(/\/\.claude\/worktrees\/.*$/, "");
  for (let dir = start; ; dir = dirname(dir)) {
    const git = join(dir, ".git");
    if (existsSync(git)) return { path: statSync(git).isDirectory() ? dir : mainCheckout(dir, git), isRepo: true };
    if (dirname(dir) === dir) return { path: start, isRepo: false };
  }
}

/** In a linked worktree, .git is a file that points into the main checkout. */
function mainCheckout(dir: string, gitFile: string): string {
  const target = readFileSync(gitFile, "utf8").match(/^gitdir:\s*(.+)$/m)?.[1]?.trim();
  const main = target && resolve(dir, target).match(/^(.*)\/\.git\/worktrees\/[^/]+$/)?.[1];
  return main || dir;
}
