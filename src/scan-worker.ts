import { parentPort } from "node:worker_threads";
import { scanFile } from "./scan.ts";

parentPort!.on("message", async (path: string) => {
  parentPort!.postMessage(await scanFile(path));
});
