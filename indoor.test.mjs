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
