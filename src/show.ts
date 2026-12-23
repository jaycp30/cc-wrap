import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { mixes, VIDEO_DIR, type Mix } from "./mixes.ts";
import { page, type Picker } from "./page.ts";

const FONTS = join(VIDEO_DIR, "node_modules", "@expo-google-fonts");

const MAKE_LIMIT = 200;

/** `requests` is the folder where the page leaves the mix that run.sh should make. */
export interface PickerFolder { requests: string; mix: Mix }

// Safari only plays video from a server that can send parts.
function sendFile(request: IncomingMessage, response: ServerResponse, path: string, type: string): void {
  const { size } = statSync(path);
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  let start = 0, end = size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      return;
    }
    status = 206;
  }
  response.writeHead(status, { ...headers, "Content-Length": end - start + 1, ...(status === 206 && { "Content-Range": `bytes ${start}-${end}/${size}` }) });
  if (request.method === "HEAD") response.end();
  else createReadStream(path, { start, end }).on("error", () => response.destroy()).pipe(response);
}

async function readBody(request: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > MAKE_LIMIT) throw new Error("too long");
  }
  return body;
}

export async function resultsServer(folder: string, choose?: PickerFolder): Promise<Server> {
  const lists = choose && await mixes();
  const clip = (id: string) => join(VIDEO_DIR, "previews", `${id}.m4a`);
  let picker: Picker | undefined;
  if (choose && lists) {
    const { mix } = choose, { designs, songs, songName } = lists, listed = mix.music === "random" || songs.some((s) => s.id === mix.music);
    const all = listed ? songs : [{ id: mix.music, name: songName(mix.music) }, ...songs];
    picker = { designs, mix, songs: all.map((s) => ({ ...s, hasClip: existsSync(clip(s.id)) })) };
  }
  const files: Record<string, [path: string, type: string]> = {
    "/card.png": [join(folder, "card.png"), "image/png"],
    "/video.mp4": [join(folder, "video.mp4"), "video/mp4"],
    "/heading.ttf": [join(FONTS, "bowlby-one", "400Regular", "BowlbyOne_400Regular.ttf"), "font/ttf"],
    "/text.ttf": [join(FONTS, "courier-prime", "700Bold", "CourierPrime_700Bold.ttf"), "font/ttf"],
    ...(picker && Object.fromEntries([
      ...picker.designs.map(({ id }) => [`/stills/${id}.jpg`, [join(VIDEO_DIR, "stills", `${id}.jpg`), "image/jpeg"]]),
      ...picker.songs.map(({ id }) => [`/previews/${id}.m4a`, [clip(id), "audio/mp4"]]),
    ])),
  };
  const request = choose && join(choose.requests, "mix"), report = join(folder, "status");

  // run.sh writes the report. It holds a state, a design and a song, such as "ready pink punk-10".
  const reported = () => statSync(report, { throwIfNoEntry: false })?.mtimeMs;
  let asked: { mix: string; before: number | undefined } | undefined;
  function status() {
    if (asked && reported() !== asked.before) asked = undefined;
    const text = asked ? `making ${asked.mix}` : existsSync(report) ? readFileSync(report, "utf8") : "choosing";
    const [state, design, music] = text.trim().split(" ");
    return { state, design, music, name: music && lists!.songName(music) };
  }

  async function make(incoming: IncomingMessage): Promise<number> {
    // Another website can send a form here, but the browser then names that website.
    if (incoming.headers.origin !== `http://${incoming.headers.host}`) return 403;
    if (status().state === "making") return 409;
    try {
      const { design, music } = lists!.pick(JSON.parse(await readBody(incoming)));
      if (status().state === "making") return 409;
      // Renamed at the end, so run.sh never reads half a line.
      const before = reported();
      writeFileSync(`${request}.new`, `${design} ${music}\n`);
      renameSync(`${request}.new`, request!);
      asked = { mix: `${design} ${music}`, before };
      return 202;
    } catch {
      return 400;
    }
  }

  return createServer(async (request, response) => {
    // Stops other websites from showing this page or its files inside their own.
    response.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    // Stops other websites that point their own name at this computer.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? "")) return void response.writeHead(403).end();
    const path = request.url?.split("?")[0] ?? "";
    if (picker && path === "/make" && request.method === "POST") return void response.writeHead(await make(request)).end();
    if (request.method !== "GET" && request.method !== "HEAD") return void response.writeHead(405).end();
    if (picker && path === "/status") {
      response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return void response.end(JSON.stringify(status()));
    }
    if (path === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return void response.end(request.method === "HEAD" ? undefined : page(existsSync(files["/video.mp4"][0]), picker));
    }
    if (!Object.hasOwn(files, path) || !existsSync(files[path][0])) return void response.writeHead(404).end();
    sendFile(request, response, ...files[path]);
  });
}

export async function showResults(folder: string, host: string, port: number, choose?: PickerFolder): Promise<void> {
  if (!existsSync(join(folder, "card.png"))) throw new Error(`There is no card in ${folder} yet. Run cc-wrap first.`);
  const server = await resultsServer(folder, choose);
  await new Promise<void>((ready, fail) => {
    server.once("error", (error: NodeJS.ErrnoException) => fail(error.code === "EADDRINUSE" ? new Error(`Port ${port} is in use. Choose another with --port.`) : error));
    server.listen(port, host, ready);
  });
  console.log(`Your results: http://localhost:${port}\nPress Ctrl+C to close the page.`);
}
