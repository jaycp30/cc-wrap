import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { askClaude, readReply, checkLines, fingerprint, finishLine, finishLines, safePrompt, systemPrompt, type Slot } from "../src/captions.ts";

const slot: Slot = { scene: "shipped", headline: "Shipped together", line: "Plus 31 pull requests.", most: 40, words: 8 };
const facts = { commits: "212 commits", top_model: "Opus 5.6" };
const terms = [{ text: "Acme Corp", caseSensitive: false }];
const problem = (raw: unknown) => { const r = finishLine(raw, slot, facts, terms); return "problem" in r ? r.problem : null; };

test("facts are filled in, and curly quotes become plain ones", () => {
  assert.deepEqual(finishLine("That\u2019s {{commits}} with {{top_model}}.", slot, facts, terms), { line: "That's 212 commits with Opus 5.6." });
});

test("a line the app can't trust or draw is refused", () => {
  assert.match(problem("You made 300 commits.")!, /number/);
  assert.match(problem("Nearly three hundred commits.")!, /number/);
  for (const said of ["Fifty commits.", "Triple the usual.", "Zero regrets."]) assert.match(problem(said)!, /number/);
  for (const joined of ["{{commits}}{{commits}}", "{{commits}}ish", "x{{commits}}"]) assert.match(problem(joined)!, /joins a fact/);
  assert.match(problem("{{salary}} well spent.")!, /does not exist/);
  assert.match(problem("{{constructor}} well spent.")!, /does not exist/);
  assert.match(problem("{{commits}} and a very long tail of words.")!, /only 40 fit/);
  assert.match(problem("So it is as we all do say it.")!, /9 words and only 8/);
  for (const bad of ["<b>Nice</b>", "Nice \u{1f389}", "So good #winning"]) assert.match(problem(bad)!, /can't draw/);
  assert.match(problem("See example.com now")!, /link/);
  assert.match(problem("Big year for acme-corp.")!, /protected name/);
  assert.match(problem("  ")!, /empty/);
  assert.match(problem(undefined)!, /missing/);
});

test("one bad line does not cost the user the good ones", () => {
  const other = { ...slot, scene: "tools" };
  const { lines, dropped } = finishLines({ shipped: "{{commits}}. Not bad.", tools: "All 9 of them." }, [slot, other], facts, terms);
  assert.deepEqual(lines, { shipped: "212 commits. Not bad." });
  assert.deepEqual(dropped, ["tools: it has a number the app did not supply"]);
});

test("an edited file may use digits, but mistakes stop the run and are explained", () => {
  assert.deepEqual(checkLines({ shipped: "All 212 of them." }, [slot], facts, terms), { shipped: "All 212 of them." });
  const long = { ...slot, line: "A built-in line may be longer than the limit for new ones." };
  assert.deepEqual(checkLines({ shipped: long.line }, [long], facts, terms), {}, "an unedited line is always fine");
  assert.throws(() => checkLines({ shiped: "x" }, [slot], facts, terms), /no line there. It has: shipped/);
  assert.throws(() => checkLines({ shipped: "Thanks, Acme Corp" }, [slot], facts, terms), /protected name/);
  assert.throws(() => checkLines(["x"], [slot], facts, terms), /one line of text per scene/);
});

test("captions written for other stats are refused, because their numbers would be wrong", () => {
  const saved = { madeFor: fingerprint([slot], facts), shipped: "212 commits. Not bad." };
  assert.deepEqual(checkLines(saved, [slot], facts, terms), { shipped: "212 commits. Not bad." });
  assert.throws(() => checkLines(saved, [slot], { ...facts, commits: "240 commits" }, terms), /different stats/);
});

// Stands in for the real command: it answers with whatever the test wants.
const fakeClaude = (script: string) => {
  const path = join(mkdtempSync(join(tmpdir(), "cr-")), "claude");
  writeFileSync(path, `#!/usr/bin/env node\n${script}`);
  chmodSync(path, 0o755);
  return path;
};

test("Claude is asked without tools or a saved session, and sees the prompt", async () => {
  const command = fakeClaude(`
    let input = ""; process.stdin.on("data", (d) => { input += d; }).on("end", () => {
      const args = process.argv.slice(2), after = (flag) => args[args.indexOf(flag) + 1];
      console.log(JSON.stringify({ structured_output: { shipped: input, tools: after("--tools"), unsaved: args.includes("--no-session-persistence"), required: JSON.parse(after("--json-schema")).required } }));
    });`);
  assert.deepEqual(await askClaude(systemPrompt("dry"), "the facts", [slot], command), { shipped: "the facts", tools: "", unsaved: true, required: ["shipped"] });
});

test("a protected name stops the prompt, but not when only a field name matches it", () => {
  const plain = { ...slot, headline: "212 commits", line: "All of them." };
  const word = [{ text: "Line", caseSensitive: false }];
  assert.ok(safePrompt([plain], { commits: "212 commits" }, word).includes('"line"'));
  for (const said of [{ ...plain, headline: "Line" }, { ...plain, line: "Thanks, Line" }]) assert.throws(() => safePrompt([said], {}, word), /protected name/);
  assert.throws(() => safePrompt([plain], { top_skill: "Line" }, word), /protected name/);
});

test("an answer that was saved to a file is read the same way", () => {
  assert.deepEqual(readReply('{"structured_output":{"shipped":"x"}}'), { shipped: "x" });
  assert.throws(() => readReply('{"is_error":true,"result":"Not signed in\\nmore"}'), /^Error: Not signed in$/);
  for (const broken of ["", "Killed", "null", "{}"]) assert.throws(() => readReply(broken));
});

test("every way the call can fail gives a short reason", async () => {
  const ask = (command: string) => askClaude("", "", [slot], command);
  await assert.rejects(ask("/no/such/claude"), /not found/);
  await assert.rejects(ask(fakeClaude(`console.log(JSON.stringify({ is_error: true, result: "Not signed in\\nmore" }));`)), /^Error: Not signed in$/);
  await assert.rejects(ask(fakeClaude("console.error('unknown option'); process.exit(3);")), /code 3. unknown option/);
  await assert.rejects(ask(fakeClaude("console.log('{}');")), /did not return any lines/);
});
