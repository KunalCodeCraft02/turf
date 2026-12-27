import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { schema, service } from "./service.mjs";
import { latLngToCell } from "h3-js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

test("libSQL sessions share provisional and completed blocks across connections", async (t) => {
  const url = pathToFileURL(
    join(mkdtempSync(join(tmpdir(), "turf-test-")), "turf.db"),
  ).href;
  let now = Date.now();
  async function browser() {
    const client = createClient({ url });
    t.after(() => client.close());
    await client.executeMultiple(schema);
    let cookie = "";
    return async function (action, body) {
      const tx = await client.transaction(
        action === "state" ? "read" : "write",
      );
      try {
        const { result, session } = await service(tx, () => now)(
          { headers: { cookie } },
          action,
          body,
        );
        await tx.commit();
        if (session) cookie = "turf=" + session;
        return result;
      } finally {
        tx.close();
      }
    };
  }
  const a = await browser(),
    b = await browser();
  await a("register", { name: "One" });
  await b("register", { name: "Two" });
  const { r } = await a("create", { mode: 1, name: "Testers" });
  await b("join", { code: r.code });
  const workout = {
    room: r.id,
    sport: 1,
    id: "test",
    cells: [latLngToCell(16.705, 74.243, 11)],
    meters: 10,
    seconds: 5,
  };
  await a("begin", workout);
  now += 5000;
  await a("live", workout);
  assert.equal((await b("state")).peers.length, 1);
  await a("finish", workout);
  const after = await b("state");
  assert.equal(after.cells.length, 1);
  assert.equal(after.peers.length, 0);
  assert.deepEqual(after.board, []);
});
