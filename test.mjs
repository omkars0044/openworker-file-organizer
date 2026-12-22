import { start } from "./agent.mjs";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = await fs.mkdtemp(join(tmpdir(), "organizer-test-"));
const app = await start();
try {
  await fs.mkdir(join(dir, "old", "nested"), { recursive: true });
  await fs.writeFile(join(dir, "a.txt"), "one");
  await fs.writeFile(join(dir, "old", "a.txt"), "two");
  await fs.writeFile(join(dir, "old", "nested", "unknown"), "%PDF-");
  await fs.writeFile(join(dir, "odd.bin"), "abc");
  const events = [];
  await app.organize(dir, (e) => events.push(e));
  assert.equal(
    await fs.readFile(join(dir, "Documents", "a (2).txt"), "utf8"),
    "two",
  );
  assert.equal(
    await fs.readFile(join(dir, "Documents", "a.txt"), "utf8"),
    "one",
  );
  assert.deepEqual(events.at(-1).folders, { Documents: 3, Other: 1 });
  assert.equal(
    new Set(events.filter((e) => e.status === "done").map((e) => e.name)).size,
    5,
  );
  assert.deepEqual(
    events.filter((e) => e.stage).map((e) => e.stage),
    ["Scanning", "Flattening", "Sorting", "Verifying", "Complete"],
  );
  assert.deepEqual((await fs.readdir(dir)).sort(), ["Documents", "Other"]);

  // Run again with enough new files to cross two batch boundaries.
  for (let i = 0; i < 35; i++) {
    await fs.writeFile(join(dir, i + ".jpg"), String(i));
  }
  await app.organize(dir, (e) => events.push(e));
  assert.deepEqual(events.at(-1).folders, { Documents: 3, Other: 1, Images: 35 });
  assert.equal(await fs.readFile(join(dir, "Images", "34.jpg"), "utf8"), "34");

  // A cancelled job must leave the existing structure alone.
  await assert.rejects(
    app.organize(dir, () => {}, AbortSignal.abort()),
    { name: "AbortError" },
  );
  assert.deepEqual((await fs.readdir(dir)).sort(), ["Documents", "Images", "Other"]);
  console.log("Passed collision, classification, batching, repeat run and cancellation tests.");
} finally {
  await app.close();
  await fs.rm(dir, { recursive: true, force: true });
}
