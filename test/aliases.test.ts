import assert from "node:assert/strict";
import { test } from "node:test";
import { AliasBook, assertNoLeaks, assertStatsSafe, findLeaks, loadAliasConfig } from "../src/aliases.ts";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hiddenNames } from "../src/aggregate.ts";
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

test("private skill, MCP and sub-agent names stay hidden until the user shows them", () => {
  const ts = "2026-06-10T10:00:00Z";
  const scans = [scan({
    replies: [reply()],
    skills: [{ id: "1", name: "unmapped-client-invoices", ts }, { id: "2", name: "my-skill", ts }],
    subagents: [{ id: "6", name: "unmapped-client-deployer", ts }, { id: "7", name: "my-agent", ts }, { id: "8", name: "Explore", ts }],
    tools: [{ id: "3", name: "mcp__unmapped-client__query", ts }, { id: "4", name: "mcp__0034cc1c-9860__make", ts }, { id: "5", name: "mcp__github__get", ts }],
  })];
  const own = new AliasBook({ aliases: [], showNames: { "my-skill": "my-skill", "my-agent": "my-agent", "0034cc1c-9860": "Video Maker" } });
  const stats = build({ book: own, scans });
  assertStatsSafe(stats, own);
  assert.doesNotMatch(JSON.stringify(stats), /unmapped|0034cc1c/);
  assert.deepEqual(stats.skills.map((s) => s.name).sort(), ["Private skill 1", "my-skill"]);
  assert.deepEqual(stats.mcpServers.map((s) => s.name).sort(), ["GitHub", "Private MCP 1", "Video Maker"]);
  assert.deepEqual(stats.subagents.map((s) => s.name).sort(), ["Explore", "Private sub-agent 1", "my-agent"]);
  assert.throws(() => assertStatsSafe(stats, book), /unexpected text/, "a label is only allowed if the user listed it");
});

test("a shown name cannot reveal a protected client name", () => {
  const twice = new AliasBook({ aliases: [], showNames: { "acme-eu": "Acme", "acme-us": "Acme" } });
  const call = (id: string, server: string) => ({ id, name: `mcp__${server}__run`, ts: "2026-06-10T10:00:00Z" });
  assert.deepEqual(build({ book: twice, scans: [scan({ replies: [reply()], tools: [call("1", "acme-eu"), call("2", "acme-us"), call("3", "other")] })] }).mcpServers,
    [{ name: "Acme", uses: 2 }, { name: "Private MCP 1", uses: 1 }], "names with one label are added together");
  assert.throws(() => new AliasBook({ aliases: [{ alias: "client-xyz", names: ["Acme Corp"] }], showNames: { x: "Acme Corp tools" } }), /protected name/);
  assert.throws(() => new AliasBook({ aliases: [], showNames: { x: "<b>x</b>" } }), /not a usable label/);
});
