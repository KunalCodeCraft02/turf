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
  for (const age of [-1, 0, 15.5, 71, "23"]) {
    await assert.rejects(a("register", { name: "Invalid", age }), {
      status: 400,
    });
  }
  assert.equal((await a("register", { name: "One", age: 70 })).age, 70);
  assert.equal((await a("state")).age, 70);
  assert.equal((await b("register", { name: "Two" })).age, null);
  const { r } = await a("create", { mode: 1, name: "Testers" });
  await b("join", { code: r.code });
  assert.ok((await b("state")).members.every((member) => !("age" in member)));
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

test("Groq meal generation validates the provider, limits calls and stores the selected week", async (t) => {
  delete process.env.VERCEL;
  process.env.TURSO_DATABASE_URL = pathToFileURL(
    join(mkdtempSync(join(tmpdir(), "meal-")), "turf.db"),
  ).href;
  delete process.env.TURSO_AUTH_TOKEN;
  const { POST, GET } = await import("./app/api/[action]/route.js");
  const { dayNumber, generate } = await import("./app/indoor/plan.ts");
  const previous = process.env.GROQ_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  });
  delete process.env.GROQ_API_KEY;
  const call = (action, cookie = "", body) =>
    (body ? POST : GET)(
      new Request("http://localhost/api/" + action, {
        method: body ? "POST" : "GET",
        headers: { cookie, "x-turf": "1", "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ action }) },
    );
  const profile = async (age) => {
    const r = await call("register", "", { name: "PrivateName", age });
    return {
      cookie: r.headers.get("set-cookie").split(";")[0],
      id: (await r.json()).id,
    };
  };
  const { cookie, id } = await profile(22);
  const plan = generate(
    {
      pattern: 0,
      gain: true,
      avoid: ["soy"],
      times: ["08:00", "13:00", "16:00", "20:00"],
      weights: { rice: 0.2 },
      menu: [],
    },
    0,
  );
  assert.equal((await call("mealPlan", "", { plan })).status, 401);
  assert.equal(
    (await call("mealPlan", (await profile(16)).cookie, { plan, adult: true }))
      .status,
    403,
  );
  assert.equal((await call("mealPlan", cookie, { plan })).status, 503);
  process.env.GROQ_API_KEY = "test-only";
  let sent;
  const week = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [
      "day" + (i + 1),
      { breakfast: "1", lunch: "9", snack: "22", dinner: "10" },
    ]),
  );
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    sent = { url, opts };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(week) } }],
    });
  });
  const r = await call("mealPlan", cookie, { plan });
  assert.equal(r.status, 200);
  assert.equal(sent.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(sent.opts.headers.Authorization, "Bearer test-only");
  assert.ok(
    !sent.opts.body.includes("PrivateName") &&
      !sent.opts.body.includes(id) &&
      !sent.opts.body.includes("Tofu"),
  );
  const { menu } = await r.json();
  assert.deepEqual(menu, Array(7).fill([1, 9, 22, 10]).flat());
  assert.equal((await call("mealPlan", cookie, { plan })).status, 429);
  assert.equal(mock.mock.callCount(), 1);
  const data = {
    goal: 1,
    start: dayNumber(),
    log: {},
    plan: { ...plan, menu, source: "groq" },
  };
  assert.equal(
    (await call("saveIndoor", cookie, { player: id, revision: 0, data }))
      .status,
    200,
  );
  assert.deepEqual((await (await call("indoor", cookie)).json()).data, data);
  mock.mock.mockImplementationOnce(
    async () => new Response(null, { status: 503 }),
  );
  assert.equal(
    (await call("mealPlan", (await profile(25)).cookie, { plan })).status,
    200,
  );
  assert.equal(mock.mock.callCount(), 3);
  mock.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 }),
  );
  assert.equal(
    (await call("mealPlan", (await profile(26)).cookie, { plan })).status,
    429,
  );
  assert.equal(mock.mock.callCount(), 4);
  week.day1.breakfast = "8";
  assert.equal(
    (await call("mealPlan", (await profile(30)).cookie, { plan })).status,
    503,
  );
});
import { DatabaseSync } from "node:sqlite";
import { createApp } from "./server.mjs";
import { digest, lifetime } from "./service.mjs";
import { randomBytes } from "node:crypto";
test("legacy sessions migrate, private keys restore accounts and sessions rotate and expire", async (t) => {
  const path = join(mkdtempSync(join(tmpdir(), "turf-account-")), "profile.db");
  let now = Date.now();
  const db = new DatabaseSync(path);
  db.exec(schema);
  const old = randomBytes(24).toString("hex"),
    key = "TURF-" + randomBytes(24).toString("hex");
  db.prepare("INSERT INTO players VALUES('legacy',?,'Test','legacy')").run(old);
  db.exec(
    "INSERT INTO rooms VALUES('legacy','Test',0,NULL);INSERT INTO members VALUES('legacy','legacy')",
  );
  const app = createApp(path, () => now),
    srv = app.listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  t.after(() => {
    srv.close();
    app.locals.close();
    db.close();
  });
  const call = (action, cookie, body) =>
    fetch("http://127.0.0.1:" + srv.address().port + "/api/" + action, {
      headers: {
        cookie: "turf=" + cookie,
        "x-turf": "1",
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    });
  assert.equal(db.prepare("SELECT secret FROM players").get().secret, null);
  assert.equal(
    db.prepare("SELECT digest FROM sessions").get().digest,
    digest(old),
  );
  assert.equal((await (await call("state", old)).json()).hasKey, false);
  const res = await call("newKey", old, { player: "legacy", key });
  assert.equal(res.status, 200);
  assert.equal(
    db.prepare("SELECT digest FROM signins").get().digest,
    digest(key, "login"),
  );
  const cookie = (r) => r.headers.get("set-cookie").split(";")[0].slice(5);
  const first = cookie(res);
  assert.equal((await call("indoor", old)).status, 401);
  assert.equal(
    (await call("newKey", first, { player: "legacy", key })).status,
    409,
  );
  assert.equal(
    (await call("login", "", { key: "TURF-" + "0".repeat(48) })).status,
    401,
  );
  const next = await call("login", "", { key });
  assert.equal((await next.json()).id, "legacy");
  assert.equal((await call("indoor", first)).status, 401);
  assert.equal(
    (await call("logout", cookie(next), { player: "legacy" })).status,
    200,
  );
  assert.equal((await call("indoor", cookie(next))).status, 401);
  const again = await call("login", "", { key });
  assert.equal((await again.json()).hasKey, true);
  now += lifetime * 1000;
  assert.equal((await call("indoor", cookie(again))).status, 401);
});
