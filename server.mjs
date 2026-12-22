import { start } from "./agent.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
const html = await readFile(new URL("./index.html", import.meta.url));
const app = await start();
let job, origin;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  if ("http://" + req.headers.host !== origin) return res.writeHead(403).end();
  if (req.method === "GET" && req.url === "/")
    return res
      .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
      .end(html);
  if (
    req.method !== "POST" ||
    req.url !== "/organize" ||
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json"
  )
    return res.writeHead(403).end();
  if (job) return res.writeHead(409).end("Another run is in progress.");
  const controller = (job = new AbortController());
  res.on("close", () => controller.abort());
  const emit = (data) => {
    if (!res.destroyed) res.write(JSON.stringify(data) + "\n");
  };
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      if (body.length > 8192) throw Error("Path too long");
    }
    res.writeHead(200, { "Content-Type": "application/x-ndjson" });
    await app.organize(JSON.parse(body).path, emit, controller.signal);
  } catch (error) {
    emit({
      error:
        error.code === "ENOENT"
          ? "Path not found. Check the directory and try again."
          : error.message,
    });
  } finally {
    job = null;
    res.end();
  }
});
server.listen(0, "127.0.0.1", () => {
  origin = "http://127.0.0.1:" + server.address().port;
  console.log("File Organizer " + origin);
  if (process.argv.includes("--open"))
    spawn("explorer.exe", [origin], { windowsHide: true });
});
async function stop() {
  job?.abort();
  server.close();
  server.closeAllConnections();
  while (job) await new Promise((r) => setTimeout(r, 50));
  await app.close();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
