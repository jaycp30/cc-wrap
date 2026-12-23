// A small web page with the finished card and video, for this computer only.
// It serves a fixed list of files, so nothing else in the folder can be opened through it.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FONTS = join(dirname(fileURLToPath(import.meta.url)), "..", "video", "node_modules", "@expo-google-fonts");

const page = (hasVideo: boolean) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your year in Claude Code</title>
  <style>
    /* Without the video packages these fonts are missing, and the page uses the ones after them. */
    @font-face { font-family: "Bowlby One"; src: url("/heading.ttf"); }
    @font-face { font-family: "Courier Prime"; font-weight: 700; src: url("/text.ttf"); }
    :root { --paper: #f9d5df; --blue: #1e2ca1; }
    * { box-sizing: border-box; }
    body { margin: 0 auto; max-width: 1120px; padding: 40px 24px; background: var(--paper); color: var(--blue); font: 700 18px/1.5 "Courier Prime", monospace; }
    h1 { margin: 0 0 4px; font: 400 clamp(32px, 6vw, 56px)/1.1 "Bowlby One", sans-serif; letter-spacing: -0.02em; }
    p { margin: 0; }
    main { display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; margin: 32px 0; }
    figure { flex: 1 1 280px; max-width: 420px; margin: 0; }
    video, img { display: block; width: 100%; height: auto; background: var(--blue); }
    a { display: inline-block; margin-top: 16px; padding: 12px 20px; background: var(--blue); color: var(--paper); text-decoration: none; }
    a:hover { text-decoration: underline; }
    a:focus-visible { outline: 3px solid var(--blue); outline-offset: 3px; }
  </style>
</head>
<body>
  <h1>Your year in Claude Code</h1>
  <p>Only this computer can open this page.</p>
  <main>
    ${hasVideo ? `<figure>
      <video src="/video.mp4" controls playsinline preload="metadata" width="1080" height="1920" aria-label="Your 60-second video"></video>
      <a href="/video.mp4" download="my-year-in-claude-code.mp4">Save the video</a>
    </figure>` : ""}
    <figure>
      <img src="/card.png" alt="Your share card, with your totals for the year">
      <a href="/card.png" download="my-year-in-claude-code.png">Save the card</a>
    </figure>
  </main>
  <p>When you're done, press Ctrl+C in Terminal to close this page. Your files stay where they are.</p>
</body>
</html>`;

/** Sends a file, or the part of it that was asked for. Safari only plays video from a server that can send parts. */
function sendFile(request: IncomingMessage, response: ServerResponse, path: string, type: string): void {
  const { size } = statSync(path);
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  let start = 0, end = size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    // "bytes=-500" means the last 500.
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
  // A browser that skips ahead drops the connection, which is not a problem.
  else createReadStream(path, { start, end }).on("error", () => response.destroy()).pipe(response);
}

export function resultsServer(folder: string): Server {
  const files: Record<string, [path: string, type: string]> = {
    "/card.png": [join(folder, "card.png"), "image/png"],
    "/video.mp4": [join(folder, "video.mp4"), "video/mp4"],
    "/heading.ttf": [join(FONTS, "bowlby-one", "400Regular", "BowlbyOne_400Regular.ttf"), "font/ttf"],
    "/text.ttf": [join(FONTS, "courier-prime", "700Bold", "CourierPrime_700Bold.ttf"), "font/ttf"],
  };
  return createServer((request, response) => {
    // Another website can point its own name at this computer. Its requests carry that name, so they are refused.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? "")) return void response.writeHead(403).end();
    if (request.method !== "GET" && request.method !== "HEAD") return void response.writeHead(405).end();
    const path = request.url?.split("?")[0] ?? "";
    if (path === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return void response.end(request.method === "HEAD" ? undefined : page(existsSync(files["/video.mp4"][0])));
    }
    if (!Object.hasOwn(files, path) || !existsSync(files[path][0])) return void response.writeHead(404).end();
    sendFile(request, response, ...files[path]);
  });
}

/** Runs until the user stops it. */
export async function showResults(folder: string, host: string, port: number): Promise<void> {
  if (!existsSync(join(folder, "card.png"))) throw new Error(`There is no card in ${folder} yet. Run cc-wrap first.`);
  const server = resultsServer(folder);
  await new Promise<void>((ready, fail) => {
    server.once("error", (error: NodeJS.ErrnoException) => fail(error.code === "EADDRINUSE" ? new Error(`Port ${port} is in use. Choose another with --port.`) : error));
    server.listen(port, host, ready);
  });
  console.log(`Your results: http://localhost:${port}\nPress Ctrl+C to close the page.`);
}
