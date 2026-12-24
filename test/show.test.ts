import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { resultsServer } from "../src/show.ts";

const folder = mkdtempSync(join(tmpdir(), "cr-"));
writeFileSync(join(folder, "card.png"), "card");
writeFileSync(join(folder, "stats.json"), "private");
const server = (await resultsServer(folder)).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));
after(() => server.close());

// fetch can't set the Host header.
const ask = (server: Server, path: string, headers: Record<string, string> = {}, method = "GET", sent = "") => new Promise<{ status: number; body: string; range?: string; headers: Record<string, unknown> }>((done, fail) => {
  request({ port: (server.address() as AddressInfo).port, host: "127.0.0.1", path, method, headers: { host: "localhost:8080", ...headers } }, (response) => {
    let body = "";
    response.on("data", (chunk) => { body += chunk; }).on("end", () => done({ status: response.statusCode!, body, range: response.headers["content-range"], headers: response.headers }));
  }).on("error", fail).end(sent);
});
const get = (path: string, headers?: Record<string, string>, method?: string) => ask(server, path, headers, method);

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

test("other websites can't show the page or its files inside their own", async () => {
  for (const path of ["/", "/card.png", "/missing"]) {
    const { headers } = await get(path);
    assert.equal(headers["content-security-policy"], "frame-ancestors 'none'", path);
    assert.equal(headers["cross-origin-resource-policy"], "same-origin", path);
  }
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

test("without the picker, nothing can be asked for", async () => {
  assert.equal((await get("/make", { origin: "http://localhost:8080" }, "POST")).status, 405);
  assert.equal((await get("/status")).status, 404);
  assert.doesNotMatch((await get("/")).body, /<form|<script/);
});

test("the picker leaves one checked mix at a time, and only for its own page", async () => {
  const results = mkdtempSync(join(tmpdir(), "cr-")), requests = mkdtempSync(join(tmpdir(), "cr-")), wanted = join(requests, "mix");
  writeFileSync(join(results, "card.png"), "card");
  const picker = (await resultsServer(results, { requests, mix: { design: "mint", music: "punk-77" } })).listen(0, "127.0.0.1");
  await new Promise((ready) => picker.once("listening", ready));
  const make = async (mix: unknown, origin: Record<string, string> = { origin: "http://localhost:8080" }) =>
    (await ask(picker, "/make", origin, "POST", typeof mix === "string" ? mix : JSON.stringify(mix))).status;
  const status = async () => JSON.parse((await ask(picker, "/status")).body);
  try {
    const { body } = await ask(picker, "/");
    assert.match(body, /value="mint" checked/);
    assert.match(body, /value="punk-77" checked/);
    assert.equal((await status()).state, "choosing");

    const mix = { design: "arcade", music: "8bit-8" };
    assert.equal(await make(mix, {}), 403);
    assert.equal(await make(mix, { origin: "http://evil.example" }), 403);
    for (const bad of [{ design: "../x", music: "punk-10" }, { design: "pink", music: "$(id)" }, { design: ["pink"], music: "punk-10" }, {}, "null", "{", "x".repeat(5000)]) assert.equal(await make(bad), 400, JSON.stringify(bad));
    assert.equal(existsSync(wanted), false);

    assert.equal(await make(mix), 202);
    assert.equal(readFileSync(wanted, "utf8"), "arcade 8bit-8\n");
    assert.deepEqual(await status(), { state: "making", design: "arcade", music: "8bit-8", name: "8-bit, song 8" });
    assert.equal(await make(mix), 409);
    rmSync(wanted);
    assert.equal((await status()).state, "making", "run.sh took the file but has not reported yet");

    writeFileSync(join(results, "status"), "ready arcade 8bit-8\n");
    assert.equal((await status()).state, "ready");
    assert.equal(await make({ design: "pink", music: "random" }), 202);
    assert.match(readFileSync(wanted, "utf8"), /^pink (punk|8bit|techno|pop|march)-\d+\n$/);
  } finally {
    picker.close();
  }
});
