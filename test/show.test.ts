import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { resultsServer } from "../src/show.ts";

const folder = mkdtempSync(join(tmpdir(), "cr-"));
writeFileSync(join(folder, "card.png"), "card");
writeFileSync(join(folder, "stats.json"), "private");
const server = resultsServer(folder).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));
after(() => server.close());

// Not fetch, because fetch doesn't let a test choose the Host header or send a path with dots.
const get = (path: string, headers: Record<string, string> = {}, method = "GET") => new Promise<{ status: number; body: string; range?: string }>((done, fail) => {
  request({ port: (server.address() as AddressInfo).port, host: "127.0.0.1", path, method, headers: { host: "localhost:8080", ...headers } }, (response) => {
    let body = "";
    response.on("data", (chunk) => { body += chunk; }).on("end", () => done({ status: response.statusCode!, body, range: response.headers["content-range"] }));
  }).on("error", fail).end();
});

test("the page shows the video only when there is one", async () => {
  assert.doesNotMatch((await get("/")).body, /<video/);
  writeFileSync(join(folder, "video.mp4"), "0123456789");
  assert.match((await get("/")).body, /<video/);
});

test("only the finished files can be opened", async () => {
  assert.equal((await get("/card.png")).body, "card");
  for (const path of ["/stats.json", "/../stats.json", "/constructor", "/%2e%2e/stats.json"]) assert.equal((await get(path)).status, 404, path);
});

test("other websites and other methods are refused", async () => {
  for (const host of ["evil.example", "localhost.evil.example", "127.0.0.1.evil.example:8080"]) assert.equal((await get("/card.png", { host })).status, 403, host);
  assert.equal((await get("/card.png", {}, "POST")).status, 405);
});

test("the video can be asked for in parts, which Safari needs", async () => {
  const part = async (range: string) => { const { status, body, range: said } = await get("/video.mp4", { range }); return [status, body, said]; };
  assert.deepEqual(await part("bytes=0-1"), [206, "01", "bytes 0-1/10"]);
  assert.deepEqual(await part("bytes=7-"), [206, "789", "bytes 7-9/10"]);
  assert.deepEqual(await part("bytes=-3"), [206, "789", "bytes 7-9/10"]);
  assert.deepEqual(await part("bytes=5-99"), [206, "56789", "bytes 5-9/10"]);
  assert.deepEqual(await part("bytes=10-"), [416, "", "bytes */10"]);
  assert.equal((await get("/video.mp4")).status, 200);
});
