import { captureNews, hype, hypeSchema } from "./hype.mjs";
import { prepareMeals } from "./groq.mjs";
import { indoor, indoorSchema } from "./indoor.mjs";
import { competitions } from "./races.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isValidCell, getResolution } from "h3-js";
export const schema = `
 CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY,secret TEXT UNIQUE,name TEXT,active TEXT);
 CREATE TABLE IF NOT EXISTS sessions(player TEXT PRIMARY KEY REFERENCES players(id),digest TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS signins(player TEXT PRIMARY KEY REFERENCES players(id),digest TEXT UNIQUE NOT NULL);
 ${indoorSchema}
 ${hypeSchema}
 CREATE TABLE IF NOT EXISTS player_ages(player TEXT PRIMARY KEY REFERENCES players(id), age INTEGER NOT NULL CHECK(age BETWEEN 1 AND 70));
 CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,name TEXT,mode INTEGER,code TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS members(room TEXT REFERENCES rooms,player TEXT REFERENCES players,PRIMARY KEY(room,player));
 CREATE TABLE IF NOT EXISTS claims(room TEXT REFERENCES rooms,month TEXT,cell TEXT,player TEXT REFERENCES players,PRIMARY KEY(room,month,cell));
 CREATE TABLE IF NOT EXISTS workouts(id TEXT PRIMARY KEY,room TEXT REFERENCES rooms,player TEXT REFERENCES players,day TEXT,sport INTEGER,seconds INTEGER,meters REAL,blocks INTEGER);
 CREATE INDEX IF NOT EXISTS recent ON workouts(player,room,day);
 CREATE INDEX IF NOT EXISTS season ON claims(month,room);

 CREATE TABLE IF NOT EXISTS races(code TEXT PRIMARY KEY,host TEXT,guest TEXT,center TEXT,radius INTEGER,days INTEGER,start INTEGER,end INTEGER,winner TEXT);
 CREATE TABLE IF NOT EXISTS race_cells(code TEXT,room TEXT,cell TEXT,PRIMARY KEY(code,room,cell));
 CREATE TABLE IF NOT EXISTS contributors(room TEXT,month TEXT,cell TEXT,player TEXT,PRIMARY KEY(room,month,cell,player));
 CREATE TABLE IF NOT EXISTS starts(player TEXT PRIMARY KEY,room TEXT,id TEXT,sport INTEGER,at INTEGER);
 CREATE TABLE IF NOT EXISTS previews(player TEXT PRIMARY KEY,room TEXT,month TEXT,time INTEGER,cells TEXT);`;
export const lifetime = 30 * 86400;
export function digest(value, scope = "session") {
  return createHash("sha256")
    .update(scope + ":" + value)
    .digest("hex");
}
export function legacySession(row, now) {
  return {
    sql: "INSERT OR IGNORE INTO sessions(player,digest,expires) VALUES(?,?,?)",
    args: [row.id, digest(row.secret), now + lifetime * 1000],
  };
}
const token = (n = 24) => randomBytes(n).toString("hex");
function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function label(s) {
  check(
    typeof s === "string" && s.trim() && s.length <= 20,
    "Enter a name up to 20 characters",
  );
  return s.trim();
}
export const ist = (now) => new Date(now + 19800000).toISOString().slice(0, 10);

export function service(db, clock = Date.now) {
  const run = (sql, ...args) => db.execute({ sql, args });
  const all = async (sql, ...args) =>
    Array.from((await run(sql, ...args)).rows, (row) => ({ ...row }));
  const get = async (...args) => (await all(...args))[0];
  const races = competitions({ get, all, run }, clock, check);
  async function player(req) {
    const secret = req.headers.cookie?.match(
      /(?:^|; *)turf=([a-f0-9]{48})(?:;|$)/,
    )?.[1];
    const p =
      secret &&
      (await get(
        "SELECT id,name,active,age FROM players JOIN sessions s ON s.player=id LEFT JOIN player_ages a ON a.player=id WHERE s.digest=? AND s.expires>?",
        digest(secret),
        clock(),
      ));
    check(p, "Open the app again to create a profile", 401);
    return p;
  }
  async function room(p, id = p.active) {
    const r = await get(
      "SELECT r.* FROM rooms r JOIN members m ON m.room=r.id WHERE r.id=? AND m.player=?",
      id,
      p.id,
    );
    check(r, "This map is private", 403);
    return r;
  }
  async function state(p) {
    const r = await room(p),
      day = ist(clock()),
      month = day.slice(0, 7);
    const prior = new Date(Date.parse(month + "-01") - 86400000)
      .toISOString()
      .slice(0, 7);
    async function board(period) {
      if (r.mode === 1) return [];
      return await all(
        `SELECT r.id,r.name,count(c.cell) score FROM rooms r LEFT JOIN claims c ON r.id=c.room AND c.month=?
 WHERE r.mode=? GROUP BY r.id HAVING score>0 ORDER BY score DESC,r.name,r.id`,
        period,
        r.mode,
      );
    }
    const members = await all(
      "SELECT p.id,p.name FROM members m JOIN players p ON m.player=p.id WHERE room=? ORDER BY m.rowid",
      r.id,
    );
    const cells = await all(
      "SELECT cell,player FROM claims WHERE room=? AND month=? ORDER BY rowid",
      r.id,
      month,
    );
    const fusion = new Map(cells.map((c) => [c.cell, [c.player]]));
    for (const row of await all(
      "SELECT cell,player FROM contributors WHERE room=? AND month=?",
      r.id,
      month,
    )) {
      const owners = fusion.get(row.cell);
      if (owners && !owners.includes(row.player)) owners.push(row.player);
    }
    for (const c of cells) c.players = fusion.get(c.cell);
    const history = await all(
      "SELECT id,day,sport,seconds,meters,blocks FROM workouts WHERE player=? AND room=? AND day LIKE ? ORDER BY rowid",
      p.id,
      r.id,
      month + "%",
    );
    const groups = await all(
      "SELECT id,name,mode FROM rooms JOIN members ON room=id WHERE player=? AND mode>0",
      p.id,
    );
    const peers = (
      await all(
        "SELECT player,cells FROM previews WHERE room=? AND month=? AND time>? AND player<>?",
        r.id,
        month,
        clock() - 45000,
        p.id,
      )
    ).map((row) => ({ ...row, cells: JSON.parse(row.cells) }));
    const previous = await board(prior);
    return {
      ...(await races.view(r, p.id)),
      id: p.id,
      name: p.name,
      age: p.age ?? null,
      hasKey: !!(await get("SELECT 1 FROM signins WHERE player=?", p.id)),
      r,
      groups,
      members,
      cells,
      history,
      peers,
      month,
      day,
      board: await board(month),
      winners: previous.filter((x) => x.score === previous[0].score),
    };
  }
  async function handle(req, action, b) {
    let session;
    const events = [];
    const notify = (...args) => events.push(args);

    async function apply() {
      if (action === "state") return await state(await player(req));
      if (action === "events") return await room(await player(req));
      if (action === "indoor")
        return indoor(
          { get, run, check },
          (await player(req)).id,
          undefined,
          clock(),
        );
      check(b && typeof b === "object");
      if (action === "hype")
        return hype(
          { get, run, all, check },
          await player(req),
          b,
          clock(),
          ist(clock()),
        );
      if (action === "mealPlan")
        return prepareMeals({ get, run, check }, await player(req), b, clock());
      if (action === "saveIndoor")
        return indoor({ get, run, check }, (await player(req)).id, b, clock());
      async function issue(id) {
        session = token();
        await run(
          "INSERT OR REPLACE INTO sessions VALUES(?,?,?)",
          id,
          digest(session),
          clock() + lifetime * 1000,
        );
      }
      if (action === "login") {
        const key = typeof b.key === "string" ? b.key.trim() : "";
        check(/^TURF-[a-f0-9]{48}$/.test(key), "Invalid sign-in key", 401);
        const account = await get(
          "SELECT id,name,active,age FROM signins k JOIN players ON k.player=id LEFT JOIN player_ages a ON a.player=id WHERE k.digest=?",
          digest(key, "login"),
        );
        check(account, "Invalid sign-in key", 401);
        await issue(account.id);
        return state(account);
      }
      if (action === "newKey") {
        const p = await player(req);
        check(b.player === p.id, "Profile changed", 409);
        const key = b.key;
        check(typeof key === "string" && /^TURF-[a-f0-9]{48}$/.test(key));
        check(
          !(await get("SELECT 1 FROM signins WHERE player=?", p.id)),
          "Key already saved. Reload TURF.",
          409,
        );
        await run(
          "INSERT INTO signins VALUES(?,?)",
          p.id,
          digest(key, "login"),
        );
        await issue(p.id);
        return { saved: true };
      }
      if (action === "register") {
        const name = label(b.name),
          id = randomUUID();
        try {
          await player(req);
          return await state(await player(req));
        } catch (e) {
          if (e.status !== 401) throw e;
        }
        check(
          b.age === undefined ||
            (Number.isInteger(b.age) && b.age >= 1 && b.age <= 70),
          "Enter an age from 1 to 70 in whole years.",
        );
        await run("INSERT INTO players VALUES(?,?,?,?)", id, null, name, id);
        if (b.age !== undefined)
          await run(
            "INSERT INTO player_ages(player,age) VALUES(?,?)",
            id,
            b.age,
          );
        await run("INSERT INTO rooms VALUES(?,?,0,NULL)", id, name);
        await run("INSERT INTO members VALUES(?,?)", id, id);
        await issue(id);
        return await state({ id, name, age: b.age, active: id });
      }
      const p = await player(req);
      if (action === "logout") {
        check(b.player === p.id, "Profile changed. Reload TURF.", 409);
        await run("DELETE FROM sessions WHERE player=?", p.id);
        await run("DELETE FROM starts WHERE player=?", p.id);
        await run("DELETE FROM previews WHERE player=?", p.id);
        session = "";
        notify(p.active);
        return { signedOut: true };
      }
      if (["create", "join", "switch"].includes(action)) {
        let target = b.room || p.id;
        if (action === "create") {
          check([1, 2].includes(b.mode));
          target = randomUUID();
          await run(
            "INSERT INTO rooms VALUES(?,?,?,?)",
            target,
            label(b.name),
            b.mode,
            token(8),
          );
          await run("INSERT INTO members VALUES(?,?)", target, p.id);
        }
        if (action === "join") {
          check(typeof b.code === "string");
          const match = await get(
            "SELECT id FROM rooms WHERE code=? AND mode>0",
            b.code.trim().toLowerCase(),
          );
          check(match, "Invite code not found", 404);
          target = match.id;
          await races.joinAllowed(target, p.id);
          await run("INSERT OR IGNORE INTO members VALUES(?,?)", target, p.id);
        }
        await room(p, target);
        await run("UPDATE players SET active=? WHERE id=?", target, p.id);
        await run("DELETE FROM previews WHERE player=?", p.id);
        notify(p.active);
        notify(target);
        p.active = target;
        return await state(p);
      }
      const r = await room(p);
      check(
        b.room === r.id,
        "Your map changed in another tab. Reload before continuing.",
        409,
      );
      if (["hostRace", "joinRace", "cancelRace"].includes(action)) {
        await races.action(action, r, p.id, b);
        notify(r.id, 2);
        return await state(p);
      }
      if (action === "begin") {
        await races.begin(p.id, r, b);
        return { ok: true };
      }
      if (action === "discard") {
        await run("DELETE FROM starts WHERE player=?", p.id);
        await run("DELETE FROM previews WHERE player=?", p.id);
        notify(r.id);
        return { ok: true };
      }
      check(["live", "finish"].includes(action));
      const day = ist(clock()),
        month = day.slice(0, 7);
      check(
        Array.isArray(b.cells) &&
          b.cells.length <= 8000 &&
          b.cells.every(
            (c) =>
              typeof c === "string" &&
              /^[0-9a-f]{15}$/.test(c) &&
              isValidCell(c) &&
              getResolution(c) === 11,
          ),
        "Invalid territory",
      );
      if (action === "live") {
        check(r.mode > 0);
        await races.verify(p.id, r, b, false);
        await run(
          "INSERT OR REPLACE INTO previews VALUES(?,?,?,?,?)",
          p.id,
          r.id,
          month,
          clock(),
          JSON.stringify(b.cells),
        );
        notify(r.id);
        return { ok: true };
      }
      check(
        typeof b.id === "string" &&
          b.id.length <= 64 &&
          [0, 1, 2].includes(b.sport) &&
          Number.isInteger(b.seconds) &&
          b.seconds >= 0 &&
          Number.isFinite(b.meters) &&
          b.meters > 0 &&
          b.cells.length > 0,
      );
      check(
        b.meters <= (b.seconds + 4) * [4, 10, 25][b.sport] &&
          b.cells.length <= Math.ceil(b.meters / 5) + 5,
        "Activity exceeds movement limits",
      );
      const existing = await get(
        "SELECT player,room FROM workouts WHERE id=?",
        b.id,
      );
      check(
        !existing || (existing.player === p.id && existing.room === r.id),
        "Invalid activity",
      );
      if (!existing) {
        const started = await races.verify(p.id, r, b, true);
        const { rowsAffected: blocks } = await run(
          "INSERT OR IGNORE INTO claims SELECT ?,?,value,? FROM json_each(?)",
          r.id,
          month,
          p.id,
          JSON.stringify(b.cells),
        );
        await run(
          "INSERT INTO workouts VALUES(?,?,?,?,?,?,?,?)",
          b.id,
          r.id,
          p.id,
          day,
          b.sport,
          b.seconds,
          b.meters,
          blocks,
        );
        await captureNews(run, r, p.id, day, blocks);
        await races.record(p.id, r, b.cells, month, started);
      }
      await run("DELETE FROM previews WHERE player=?", p.id);
      notify(r.id, r.mode === 1 ? undefined : r.mode);
      return await state(p);
    }
    const result = await apply();
    return { result, session, events };
  }
  return handle;
}
