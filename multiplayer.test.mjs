import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.mjs";
import { latLngToCell } from "h3-js";
import { randomUUID } from "node:crypto";
test("membership, streams, boards, deduplication and IST rollover", async (t) => {
  let now = Date.parse("2026-12-31T18:00:00Z");
  const app = createApp(":memory:", () => now);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => {
    app.locals.close();
    server.close();
    server.closeAllConnections();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  function browser() {
    let cookie = "";
    return async (action, data, status = 200) => {
      if ((action === "finish" || action === "live") && status === 200) {
        data.id ??= randomUUID();
        await fetch(url + "begin", {
          headers: {
            cookie,
            "X-Turf": "1",
            "Content-Type": "application/json",
          },
          method: "POST",
          body: JSON.stringify({ room: data.room, sport: 1, id: data.id }),
        });
        now += 21000;
      }
      const r = await fetch(url + action, {
        headers: { cookie, "X-Turf": "1", "Content-Type": "application/json" },
        method: data ? "POST" : "GET",
        body: JSON.stringify(data),
      });
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      assert.equal(r.status, status, action);
      if (action === "events") return r.body.getReader();
      return r.json();
    };
  }
  const a = browser(),
    b = browser(),
    c = browser();
  const one = await a("register", { name: "Alex" }),
    two = await b("register", { name: "Alex" });
  await c("register", { name: "Jo" });
  const cells = [latLngToCell(18.51, 73.85, 11)];
  const session = (room) => ({
    id: randomUUID(),
    room,
    sport: 1,
    seconds: 20,
    meters: 52,
    cells,
  });
  await a("finish", session(one.id));
  await b("finish", session(two.id));
  assert.equal((await a("state")).board.length, 2);
  const crew = await a("create", { name: "Team", mode: 1 });
  const room = crew.r.id;
  await c("switch", { room }, 403);
  await c("join", { code: "invalid" }, 404);
  await c("live", { room, cells }, 409);
  await b("join", { code: crew.r.code });
  const stream = await b("events");
  await stream.read();
  await a("live", { room, cells });
  assert.match(
    new TextDecoder().decode((await stream.read()).value),
    /refresh/,
  );
  await stream.cancel();
  assert.deepEqual((await b("state")).peers[0].cells, cells);
  assert.deepEqual((await c("state")).peers, []);
  const x = session(room);
  await a("finish", x);
  await a("finish", x);
  assert.equal((await a("state")).history.length, 1);
  const friend = await b("finish", session(room));
  assert.equal(friend.history[0].blocks, 0);
  assert.equal(friend.cells.length, 1);
  assert.deepEqual(friend.board, []);
  assert.deepEqual(friend.winners, []);
  const race = await a("create", { name: "Team", mode: 2 });
  assert.equal(race.cells.length, 0);
  await a("finish", session(race.r.id));
  const other = await c("create", { name: "Team", mode: 2 });
  assert.equal(other.cells.length, 0);
  assert.equal(other.board.length, 1);
  await c("finish", session(other.r.id));
  now = Date.parse("2026-12-31T18:30:00Z");
  const next = await c("state");
  assert.equal(next.month, "2027-01");
  assert.deepEqual(next.cells, []);
  assert.equal(next.winners.length, 2);
  assert.deepEqual(next.board, []);
  assert.deepEqual((await b("state")).winners, []);
  assert.equal((await a("switch", {})).winners.length, 2);
});
import { gridDisk } from "h3-js";
test("race boundary, early win, deadline, team access and movement checks", async (t) => {
  let now = Date.parse("2026-12-31T15:00:00Z");
  const app = createApp(":memory:", () => now),
    server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => {
    app.locals.close();
    server.close();
    server.closeAllConnections();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  async function browser(name) {
    let cookie = "";
    async function call(action, b, status = 200) {
      const res = await fetch(url + action, {
        method: b ? "POST" : "GET",
        headers: { cookie, "Content-Type": "application/json", "X-Turf": "1" },
        body: JSON.stringify(b),
      });
      if (!cookie) cookie = res.headers.get("set-cookie").split(";")[0];
      const data = await res.json();
      assert.equal(res.status, status, action + " " + data.error);
      return data;
    }
    await call("register", { name });
    return call;
  }
  const a = await browser("K"),
    b = await browser("B"),
    c = await browser("C");
  const alpha = (await a("create", { name: "Alpha", mode: 2 })).r,
    beta = (await b("create", { name: "Beta", mode: 2 })).r;
  await c("join", { code: alpha.code });
  const center = latLngToCell(18.52, 73.85, 11);
  const host = { room: alpha.id, center, radius: 1, days: 2 };
  await c("hostRace", host, 403);
  await a("hostRace", { ...host, days: 0 }, 400);
  const first = (await a("hostRace", host)).race;
  assert.equal(first.target.length, 7);
  await b("joinRace", { room: beta.id, code: first.code });
  await c("join", { code: beta.code }, 400);
  async function workout(client, room, cells, status = 200) {
    const q = {
      id: randomUUID(),
      room,
      sport: 1,
      cells,
      seconds: 90,
      meters: 380,
    };
    await client("begin", q);
    now += 90000;
    return client("finish", q, status);
  }
  await workout(a, alpha.id, [center, latLngToCell(43, 70, 11)], 400);
  const outside = gridDisk(center, 2).filter((c) => !first.target.includes(c));
  assert.equal((await workout(a, alpha.id, outside)).race.covered.length, 0);
  await workout(a, alpha.id, [center]);
  const overlap = await workout(c, alpha.id, [center]);
  assert.equal(overlap.cells.find((c) => c.cell === center).players.length, 2);
  assert.equal(overlap.race.covered.length, 1);
  assert.equal((await b("state")).race.covered.length, 0);
  const win = await workout(b, beta.id, first.target);
  assert.deepEqual(win.race.winners, ["Beta"]);
  assert.equal(
    (await workout(a, alpha.id, first.target)).race.covered.length,
    1,
  );
  const second = (await a("hostRace", host)).race;
  await b("joinRace", { room: beta.id, code: second.code });
  await workout(a, alpha.id, [center]);
  now += 2 * 86400000;
  assert.deepEqual((await b("state")).race.winners, ["Alpha"]);
  assert.equal((await a("state")).race.covered.length, 1);
});
