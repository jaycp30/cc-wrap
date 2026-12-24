import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { videoProblem } from "../src/video.ts";
import { DESIGNS } from "../video/shared/designs.js";

test("a missing template and missing packages each say what to do", () => {
  const dir = mkdtempSync(join(tmpdir(), "cr-"));
  assert.match(videoProblem(dir)!, /full cc-wrap repository/);
  writeFileSync(join(dir, "index.html"), "");
  assert.match(videoProblem(dir)!, /npm run setup/);
  mkdirSync(join(dir, "node_modules", ".bin"), { recursive: true });
  writeFileSync(join(dir, "node_modules", ".bin", "hyperframes"), "");
  assert.equal(videoProblem(dir), null);
});

test("the image gets the folder of every design", () => {
  const allowed = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8").split("\n");
  for (const { film = "zine" } of Object.values<any>(DESIGNS)) assert.ok(allowed.includes(`!video/${film}`), film);
});
