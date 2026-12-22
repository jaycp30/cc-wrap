// Stops you publishing a real client name. Checks every file git would commit, plus file names,
// against your private alias list. Run it before each push: npm run check:leaks

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { AliasBook, DEFAULT_ALIAS_PATH, findLeaks, loadAliasConfig } from "../src/aliases.ts";

const config = loadAliasConfig(DEFAULT_ALIAS_PATH);
const terms = [...new AliasBook(config).terms, ...(config.myEmails ?? []).map((text) => ({ text, caseSensitive: false }))];
if (terms.length === 0) {
  console.error(`No protected names were found in ${DEFAULT_ALIAS_PATH}, so there is nothing to check against.`);
  process.exit(1);
}

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" })
  .split("\0").filter((f) => f && existsSync(f));
let found = 0;
for (const file of files) {
  const lines = [file, ...readFileSync(file, "utf8").split("\n")];
  lines.forEach((line, number) => {
    for (const name of findLeaks(line, terms)) {
      console.error(`${file}${number ? `:${number}` : " (file name)"} contains "${name}"`);
      found++;
    }
  });
}
console.log(found === 0 ? `Checked ${files.length} files. No protected names found.` : `Found ${found}. Fix these before you publish.`);
process.exitCode = found === 0 ? 0 : 1;
