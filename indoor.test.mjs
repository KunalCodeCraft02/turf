import test from "node:test";
import assert from "node:assert/strict";
import {
  filters,
  foods,
  options,
  learn,
  generate,
  choose,
  routine,
  countWeek,
  dayNumber,
  moves,
} from "./app/indoor/plan.ts";
const profile = { pattern: 0, avoid: [], weights: {}, menu: [], week: 0 };
test("both goals have four workouts, three recovery days and independent weekly badges", () => {
  for (const gain of [true, false]) {
    const days = routine(gain),
      log = {};
    assert.equal(days.filter((x) => x.length).length, 4);
    let n = 0;
    days.forEach((ids, i) => {
      if (!ids.length) return;
      assert.ok(ids.every((id) => moves[id]?.length === 5));
      log[7 + i] = ids.slice(1);
      assert.equal(countWeek(7, days, log), n);
      log[7 + i] = ids;
      assert.equal(countWeek(7, days, log), ++n);
    });
    assert.equal(countWeek(14, days, log), 0);
  }
  assert.equal(
    dayNumber(new Date(2027, 0, 1)) - dayNumber(new Date(2026, 11, 31)),
    1,
  );
});
test("every combination of food filters has a full week and safe alternatives within the catalog", () => {
  for (let pattern = 0; pattern < 4; pattern++)
    for (let mask = 0; mask < 16; mask++) {
      const avoid = filters
        .filter((_, i) => mask & (1 << i))
        .map((x) => x.toLowerCase());
      const p = generate({ ...profile, pattern, avoid }, 3);
      assert.equal(p.menu.length, 28);
      for (const [i, id] of p.menu.entries()) {
        const alt = choose(p, i, p.menu, id);
        assert.notEqual(alt, id);
        for (const f of [foods[id], foods[alt]]) {
          assert.ok(options(p, i % 4).includes(f));
          assert.ok(
            !f.tags.some(
              (t) =>
                avoid.includes(t) ||
                ["dairy", "egg", "meat"].indexOf(t) >= pattern,
            ),
          );
        }
        if (i % 4 === 3) assert.notEqual(id, p.menu[i - 2]);
      }
    }
});
test("goals affect meals and feedback trains shared ingredient preferences without rewriting earlier days", () => {
  const p = generate(profile, 0),
    id = p.menu[0];
  assert.notDeepEqual(p.menu, generate({ ...profile, gain: true }, 0).menu);
  const like = learn(p, id, true),
    skip = learn(p, id, false);
  assert.ok(like.weights[foods[id].tags[0]] > 0);
  assert.ok(skip.weights[foods[id].tags[0]] < 0);
  const revised = generate(like, 0, 4);
  assert.deepEqual(revised.menu.slice(0, 4), p.menu.slice(0, 4));
  assert.notDeepEqual(revised.menu, generate(skip, 0, 4).menu);
});

test("nutrition covers all dishes, includes sides and updates after a swap", async () => {
  const { dayNutrition, foods } = await import("./app/indoor/plan.ts");
  for (const f of foods) assert.ok(f.grams > 0 && f.kcal > 0 && f.protein > 0);
  const plan = { menu: [0, 9, 22, 10, 1, 10, 23, 11], gain: true };
  const first = dayNutrition(plan, 0);
  assert.equal(first.kcal, 390 + 495 + 130 + 250 + 545 + 135);
  assert.equal(first.protein, 18 + 19 + 3 + 9 + 21 + 3);
  assert.equal(first.meals[1].grams, 540);
  assert.notEqual(first.kcal, dayNutrition(plan, 1).kcal);
  plan.menu[0] = 1;
  assert.equal(dayNutrition(plan, 0).kcal, first.kcal + 15);
  plan.gain = false;
  assert.equal(dayNutrition(plan, 0).meals[3].kcal, 585);
});
import { moment } from "./hype.mjs";
import { createApp } from "./server.mjs";
test("HYPE respects rest, partial workouts, day-specific goals and outdoor totals", () => {
  const data = { goal: 0, start: 20000, log: {} };
  assert.equal(moment(data, 20002, 0, 19), undefined);
  assert.equal(moment(data, 20001, 0, 11).kind, "legs");
  data.log[20000] = [0];
  assert.equal(moment(data, 20001, 0, 11), undefined);
  data.startedGoals = { 20001: 1 };
  data.log[20001] = [2, 8];
  assert.match(moment(data, 20001, 0, 11).fact, /1\/4/);
  assert.equal(
    moment(data, 20002, 620, 12).fact,
    "620 m recorded outdoors today",
  );
  assert.equal(moment(data, 20003, 0, 12, 11).kind, "plan");
});
test("HYPE opt-in, age, private inbox, quiet hours, likes and duplicate prevention", async (t) => {
  let now = Date.parse("2026-12-15T01:00:00Z");
  const server = createApp(":memory:", () => now).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  function agent() {
    let cookie = "";
    return async (action, data, status = 200) => {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/" + action,
        {
          method: "POST",
          headers: {
            "X-Turf": "1",
            "Content-Type": "application/json",
            Cookie: cookie,
          },
          body: JSON.stringify(data),
        },
      );
      if (r.headers.get("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      const body = await r.json();
      assert.equal(r.status, status, body.error);
      return body;
    };
  }
  const a = agent(),
    b = agent();
  const { id } = await a("register", { name: "Test", age: 22 });
  const start = Math.floor(now / 86400000) - 1;
  await a("saveIndoor", {
    player: id,
    revision: 0,
    data: { goal: 0, start, log: {} },
  });
  assert.equal((await a("hype", { check: true })).voice, "Off");
  assert.equal(
    (await a("hype", { voice: "Desi Bro", check: true })).cards.length,
    0,
  );
  now += 5 * 3600000;
  const replies = await Promise.all([
    a("hype", { check: true }),
    a("hype", { check: true }),
  ]);
  assert.equal(replies.filter((r) => r.fresh).length, 1);
  const card = replies[0].cards[0];
  assert.match(card.caption, /Chingam/);
  assert.equal((await a("hype", { like: card.at })).cards[0].liked, 1);
  await b("register", { name: "Test", age: 15 });
  await b("hype", { voice: "Savage" }, 400);
  assert.equal((await b("hype", { voice: "Bestie" })).cards.length, 0);
  assert.equal((await a("hype", { voice: "Off" })).voice, "Off");
});
