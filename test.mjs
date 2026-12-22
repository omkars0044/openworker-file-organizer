import { start, inspectFile } from "./agent.mjs";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = await fs.mkdtemp(join(tmpdir(), "organizer-test-"));
const app = await start();
try {
  for (const name of [".env", "x/.ENV", "secret.KEY", "nested/.key"]) {
    await assert.rejects(
      inspectFile(name, () => assert.fail("opened protected path")),
      /prohibited/,
    );
  }
  const example = "sk-" + "a".repeat(40);
  const other = "ghp_" + "Z".repeat(36);
  const sample = " ".repeat(65532) + example + "\n" + other;
  const config = join(dir, "config.txt");
  await fs.writeFile(config, sample);
  assert.deepEqual(await inspectFile("config.txt", () => config), {
    confidential: true,
    content: "[REDACTED]",
  });
  await fs.mkdir(join(dir, "private"));
  await fs.writeFile(join(dir, "private", ".env"), "never read");
  await fs.writeFile(join(dir, "client.key"), "never read");
  await fs.mkdir(join(dir, "Confidential"));
  await fs.writeFile(join(dir, "Confidential", "config.txt"), "original");
  const prompts = [],
    activity = [];
  await app.organize(
    dir,
    (e) => activity.push(e),
    undefined,
    async (request) => {
      prompts.push(request);
      return request.from !== "private/.env";
    },
  );
  assert.equal(prompts.length, 3);
  assert.equal(
    activity.filter((e) => e.name === "read_file" && e.status === "done")
      .length,
    1,
  );
  assert.deepEqual(activity.at(-1).skipped, ["private/.env"]);
  for (const key of [example, other, "never read"])
    assert.ok(!JSON.stringify([activity, prompts]).includes(key));
  assert.equal(
    await fs.readFile(join(dir, "private", ".env"), "utf8"),
    "never read",
  );
  assert.equal(
    await fs.readFile(join(dir, "Confidential", "config (2).txt"), "utf8"),
    sample,
  );
  assert.equal(
    await fs.readFile(join(dir, "Confidential", "config.txt"), "utf8"),
    "original",
  );
  assert.equal(
    await fs.readFile(join(dir, "Confidential", "client.key"), "utf8"),
    "never read",
  );
  await fs.rm(join(dir, "private"), { recursive: true });
  await fs.rm(join(dir, "Confidential"), { recursive: true });
  console.log("Passed blocked reads, redaction, approval and denial tests.");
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
  assert.deepEqual(events.at(-1).folders, {
    Documents: 3,
    Other: 1,
    Images: 35,
  });
  assert.equal(await fs.readFile(join(dir, "Images", "34.jpg"), "utf8"), "34");

  // A cancelled job must leave the existing structure alone.
  await assert.rejects(
    app.organize(dir, () => {}, AbortSignal.abort()),
    { name: "AbortError" },
  );
  assert.deepEqual((await fs.readdir(dir)).sort(), [
    "Documents",
    "Images",
    "Other",
  ]);
  console.log(
    "Passed collision, classification, batching, repeat run and cancellation tests.",
  );
} finally {
  await app.close();
  await fs.rm(dir, { recursive: true, force: true });
}

// Disposable memory profiles never touch the user's real preferences.
const sandbox=await fs.mkdtemp(join(tmpdir(),"sort-memory-"));
try {
  for(const run of ["first","restart","isolated"]){
    const memoryDir=join(sandbox,run==="isolated"?"profile-b":"profile-a");
    const folder=join(sandbox,run);
    await fs.mkdir(folder);
    const current=await start({memoryDir});
    try{
      let asked=0;
      const events=[];
      const choose=async questions=>{
        asked++;
        assert.notEqual(run,"restart");
        assert.deepEqual(questions.map(q=>q.key),["finance","csv"]);
        return {finance:"type",csv:"data"};
      };
      const sort=()=>current.organize(folder,e=>events.push(e),undefined,undefined,choose);
      if(run==="first"){
        await fs.writeFile(join(folder,"note.txt"),"note");
        await sort();
        assert.equal(asked,0);
      }
      await fs.writeFile(join(folder,"invoice.pdf"),"receipt");
      await fs.writeFile(join(folder,"records.csv"),"rows");
      if(run==="restart")await fs.writeFile(join(folder,"screenshot.png"),"picture");
      await sort();
      assert.equal(asked,run==="restart"?0:1);
      assert.equal(events.at(-1).folders.Data,1);
      await fs.access(join(folder,"Documents","invoice.pdf"));
      if(run==="restart")await fs.access(join(folder,"Images","screenshot.png"));
      const expected=run==="restart"?"memory_read":"memory_remember";
      assert.ok(events.some(e=>e.name===expected&&e.status==="done"));
    } finally {await current.close()}
  }
  console.log("Passed preference, restart, default and profile isolation tests.");
} finally {
  await fs.rm(sandbox,{recursive:true,force:true,maxRetries:3});
}
