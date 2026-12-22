import { start, validAnswers } from "./agent.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
const html = await readFile(new URL("./index.html", import.meta.url));
const app = await start({memoryDir:process.env.ORGANIZER_MEMORY_DIR});
import { randomUUID } from "node:crypto";
let job, origin, pending;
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
    !["/organize", "/decision"].includes(req.url) ||
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json"
  )
    return res.writeHead(403).end();
  if (req.url === "/decision") {
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512) throw Error();
      }
      const decision = JSON.parse(body);
      if (
        !pending ||
        pending.id !== decision.id ||
        !pending.valid(decision)
      )
        return res.writeHead(409).end();
      pending.finish(decision);
      return res.writeHead(204).end();
    } catch {
      return res.writeHead(400).end();
    }
  }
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
    function ask(payload, valid) {
      const signal = controller.signal;
      signal.throwIfAborted();
      return new Promise((resolve) => {
        const id = randomUUID();
        const abort = () => finish(false);
        function finish(decision) {
          signal.removeEventListener("abort", abort);
          pending = null;
          resolve(signal.aborted ? null : decision);
        }
        pending = { id, finish, valid };
        signal.addEventListener("abort", abort, { once: true });
        emit({ ...payload, requestId:id });
      });
    }
    const approve=async move=>(await ask({approval:move},d=>typeof d.allow==="boolean"))?.allow===true;
    const choose=async questions=>(await ask({questions},d=>validAnswers(questions,d.answers)))?.answers;
    await app.organize(JSON.parse(body).path, emit, controller.signal, approve,choose);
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
