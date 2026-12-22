import assert from "node:assert/strict";
import { test } from "node:test";
import { AliasBook, assertNoLeaks, assertStatsSafe, findLeaks, loadAliasConfig } from "../src/aliases.ts";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, reply, scan } from "./helpers.ts";

const book = new AliasBook({ aliases: [
  { alias: "client-xyz", folders: ["/work/AC"], names: ["AC", "Acme Corp"] },
  { alias: "client-abc", folders: ["/work/Summit"], caseSensitive: true },
] });

test("a project inside a client folder gets the alias", () => {
  assert.equal(book.aliasFor("/work/AC/billing-api"), "client-xyz");
  assert.equal(book.aliasFor("/work/AC"), "client-xyz");
});

test("a similar folder name does not match", () => {
  assert.equal(book.aliasFor("/work/ACTION"), null);
});

test("a client name elsewhere in the path is still caught", () => {
  assert.equal(book.aliasFor("/home/me/code/acme-corp-infra"), "client-xyz");
});

test("the most specific folder wins", () => {
  const nested = new AliasBook({ aliases: [{ alias: "outer", folders: ["/work"] }, { alias: "inner", folders: ["/work/lab"] }] });
  assert.equal(nested.aliasFor("/work/lab/x"), "inner");
});

test("leaks are found in any case and with any separator, as whole words only", () => {
  assert.deepEqual(findLeaks("shipped for ac today", book.terms), ["AC"]);
  assert.deepEqual(findLeaks("ACME_CORP, acme-corp", book.terms), ["Acme Corp"]);
  assert.deepEqual(findLeaks("a practical back office", book.terms), []);
});

test("a name that is also a word is blocked only in its exact form", () => {
  assert.deepEqual(findLeaks("reached the summit", book.terms), []);
  assert.deepEqual(findLeaks("work for Summit", book.terms), ["Summit"]);
});

test("an export with a protected name is stopped", () => {
  assert.throws(() => assertNoLeaks("the card", "Built with Acme Corp", book.terms), /Export stopped/);
});

test("an alias that contains the real name is refused", () => {
  assert.throws(() => new AliasBook({ aliases: [{ alias: "client AC", names: ["AC"] }] }), /protected name/);
});

test("mapping a name to itself shows it on purpose", () => {
  const own = new AliasBook({ aliases: [{ alias: "my-app", folders: ["/work/my-app"] }] });
  assert.equal(own.aliasFor("/work/my-app"), "my-app");
  assert.deepEqual(findLeaks("my-app", own.terms), []);
});

test("a broken alias file stops the run instead of exporting unprotected", () => {
  const path = join(mkdtempSync(join(tmpdir(), "cr-")), "aliases.json");
  writeFileSync(path, "{ not json");
  assert.throws(() => loadAliasConfig(path), /not valid JSON/);
});

test("stats never carry real paths, tool names or model profile names", () => {
  const stats = build({ book, scans: [scan({
    replies: [
      reply({ cwd: "/work/AC/secret-api" }),
      reply({ cwd: "/work/unmapped-client", model: "arn:aws:bedrock:x:1:application-inference-profile/unmapped-client" }),
    ],
    tools: [{ id: "1", name: "mcp__unmapped-client__query", ts: "2026-06-10T10:00:00Z" }, { id: "2", name: "UnmappedClientTool", ts: "2026-06-10T10:00:00Z" }],
    prs: [{ url: "https://github.com/unmapped-client/x/pull/1", ts: "2026-06-10T10:00:00Z" }],
  })] });
  assertStatsSafe(stats, book);
  const json = JSON.stringify(stats);
  assert.doesNotMatch(json, /unmapped|secret|github|\/work/i);
  assert.deepEqual(stats.projects.map((p) => p.label).sort(), ["Project 1", "client-xyz"]);
});

test("unexpected text in the stats is refused, without repeating it", () => {
  const stats = build();
  stats.projects[0].label = "Unlisted Client Ltd";
  assert.throws(() => assertStatsSafe(stats, book), (e: Error) => /unexpected text at stats.projects\[0\].label/.test(e.message) && !e.message.includes("Unlisted"));
});
