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

test("Indoor API saves private progress, computed badges and food preferences in libSQL", async () => {
  const { GET, POST } = await import("./app/api/[action]/route.js");
  const { generate, dayNumber } = await import("./app/indoor/plan.ts");
  delete process.env.VERCEL;
  process.env.TURSO_DATABASE_URL = pathToFileURL(
    join(mkdtempSync(join(tmpdir(), "indoor-")), "turf.db"),
  ).href;
  delete process.env.TURSO_AUTH_TOKEN;
  const call = (action, cookie = "", body) =>
    (body ? POST : GET)(
      new Request("http://localhost/api/" + action, {
        method: body ? "POST" : "GET",
        headers: { cookie, "x-turf": "1", "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ action }) },
    );
  assert.equal((await call("indoor")).status, 401);
  const reg = await call("register", "", { name: "Test" });
  const player = (await reg.json()).id;
  const a = reg.headers.get("set-cookie").split(";")[0];
  const b = (await call("register", "", { name: "Test" })).headers
    .get("set-cookie")
    .split(";")[0];
  const start = dayNumber() - 7;
  const plan = generate(
    {
      pattern: 1,
      avoid: ["soy"],
      times: ["07:00", "12:00", "16:00", "20:00"],
      weights: { rice: 0.5 },
      menu: [],
    },
    0,
  );
  const data = {
    goal: 1,
    start,
    log: {
      [start]: [0, 1],
      [start + 1]: [2, 8],
      [start + 3]: [4, 5],
      [start + 5]: [6, 7, 9],
      [start + 7]: [0, 1],
    },
    plan,
  };
  const payload = { player, revision: 0, data };
  assert.equal((await call("saveIndoor", b, payload)).status, 403);
  assert.equal((await call("saveIndoor", a, payload)).status, 200);
  assert.equal((await call("saveIndoor", a, payload)).status, 409);
  assert.equal((await (await call("indoor", b)).json()).data, null);
  const saved = await (await call("indoor", a)).json();
  assert.deepEqual(saved.data, data);
  assert.deepEqual(saved.badges, {
    [start]: "Celestial",
    [start + 7]: "Silver",
  });
  payload.revision = 1;
  data.log[start + 7] = [0];
  assert.deepEqual(
    (await (await call("saveIndoor", a, payload)).json()).badges,
    { [start]: "Celestial" },
  );
  payload.revision = 2;
  data.plan.menu[0] = 999;
  assert.equal((await call("saveIndoor", a, payload)).status, 400);
  assert.equal((await (await call("indoor", a)).json()).revision, 2);
  assert.equal((await call("logout", b, { player })).status, 409);
  const logout = await call("logout", a, { player });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /turf=;.*Max-Age=0/);
  assert.equal((await call("indoor", a)).status, 401);
  assert.equal(await (await call("state", a)).json(), null);
  assert.equal((await call("indoor", b)).status, 200);
  assert.notEqual(
    (await (await call("register", a, { name: "Test" })).json()).id,
    player,
  );
});
