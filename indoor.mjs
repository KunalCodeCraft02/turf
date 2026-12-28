import {
  routine,
  tiers,
  countWeek,
  options,
  filters,
  foods,
} from "./app/indoor/plan.ts";

export const indoorSchema = `
CREATE TABLE IF NOT EXISTS meal_requests(player TEXT PRIMARY KEY REFERENCES players(id),at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS indoor_profiles(
 player TEXT PRIMARY KEY REFERENCES players(id),
 revision INTEGER NOT NULL,
 progress TEXT NOT NULL,
 badges TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);`;

const record = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const goal = (x) => x === 0 || x === 1;
const features = new Set(foods.flatMap((f) => [...f.tags, "dish" + f.id]));

export function validatePlan(p, check) {
  check(
    record(p) &&
      [0, 1, 2, 3].includes(p.pattern) &&
      Number.isSafeInteger(p.week) &&
      p.week >= 0,
  );
  check(
    p.source === undefined || ["groq", "local", "mixed"].includes(p.source),
  );
  check(p.gain === undefined || typeof p.gain === "boolean");
  check(
    Array.isArray(p.avoid) &&
      p.avoid.length <= filters.length &&
      p.avoid.every((x) => filters.some((f) => f.toLowerCase() === x)),
  );
  check(
    Array.isArray(p.times) &&
      p.times.length === 4 &&
      p.times.every(
        (x, i) =>
          typeof x === "string" &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(x) &&
          (!i || x > p.times[i - 1]),
      ),
  );
  check(
    record(p.weights) &&
      Object.entries(p.weights).every(
        ([k, v]) => features.has(k) && Number.isFinite(v) && Math.abs(v) < 1000,
      ),
  );
  check(
    Array.isArray(p.menu) &&
      p.menu.length === 28 &&
      p.menu.every((id, i) => options(p, i % 4).some((f) => f.id === id)),
  );
}

export async function indoor({ get, run, check }, player, body, now) {
  const row = await get(
    "SELECT revision,progress,badges FROM indoor_profiles WHERE player=?",
    player,
  );
  const revision = row?.revision ?? 0;
  if (body === undefined)
    return {
      player,
      revision,
      data: row ? JSON.parse(row.progress) : null,
      badges: row ? JSON.parse(row.badges) : {},
    };
  check(body.player === player, "Profile has changed. Reload TURF.", 403);
  check(body.revision === revision, "Indoor progress changed elsewhere.", 409);
  const d = body.data;
  // Allow the full range of local dates across time zones.
  const latest = Math.floor((now + 14 * 3600000) / 86400000);
  check(
    record(d) &&
      JSON.stringify(d).length <= 180000 &&
      goal(d.goal) &&
      Number.isInteger(d.start) &&
      d.start >= 18000 &&
      d.start <= latest &&
      record(d.log),
  );
  const started = d.startedGoals ?? {};
  check(record(started));
  const dayOK = (k) =>
    String(Number(k)) === k &&
    Number.isInteger(Number(k)) &&
    Number(k) >= d.start &&
    Number(k) <= latest;
  check(Object.entries(started).every(([k, g]) => dayOK(k) && goal(g)));
  const days = (i) => routine((started[i] ?? d.goal) === 1)[(i - d.start) % 7];
  const weeks = new Set();
  for (const [k, ids] of Object.entries(d.log)) {
    check(
      dayOK(k) &&
        Array.isArray(ids) &&
        ids.length === new Set(ids).size &&
        ids.every((id) => days(Number(k)).includes(id)),
    );
    weeks.add(Number(k) - ((Number(k) - d.start) % 7));
  }
  if (d.plan !== undefined) validatePlan(d.plan, check);
  const badges = {};
  for (const first of weeks) {
    const count = countWeek(
      first,
      Array.from({ length: 7 }, (_, i) => days(first + i)),
      d.log,
    );
    if (count) badges[first] = tiers[count - 1];
  }
  check(
    Object.keys(d).every((k) =>
      ["goal", "start", "log", "startedGoals", "plan"].includes(k),
    ),
  );
  const progress = JSON.stringify(d);
  await run(
    `INSERT INTO indoor_profiles(player,revision,progress,badges,updated_at) VALUES(?,?,?,?,?)
 ON CONFLICT(player) DO UPDATE SET revision=excluded.revision,progress=excluded.progress,badges=excluded.badges,updated_at=excluded.updated_at`,
    player,
    revision + 1,
    progress,
    JSON.stringify(badges),
    now,
  );
  return { player, revision: revision + 1, badges };
}
