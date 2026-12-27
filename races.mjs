import {
  gridDisk,
  getResolution,
  isValidCell,
  cellToLatLng,
  greatCircleDistance,
} from "h3-js";
import { randomBytes } from "node:crypto";

export function competitions({ get, run, all }, clock, check) {
  const current = async (id) =>
    await get(
      "SELECT * FROM races WHERE host=? OR guest=? ORDER BY rowid DESC LIMIT 1",
      id,
      id,
    );
  const owner = async (id, p) =>
    (
      await get(
        "SELECT player FROM members WHERE room=? ORDER BY rowid LIMIT 1",
        id,
      )
    ).player === p;
  const closed = (x) => x.winner || (x.end && clock() >= x.end);
  async function view(room, p) {
    if (room.mode !== 2) return {};
    const x = await current(room.id),
      captain = await owner(room.id, p);
    if (!x) return { captain };
    const target = gridDisk(x.center, x.radius);
    const teams = (
      await Promise.all(
        [x.host, x.guest].filter(Boolean).map(async (id) => ({
          ...(await get("SELECT id,name FROM rooms WHERE id=?", id)),
          score: (
            await get(
              "SELECT count(*) n FROM race_cells WHERE code=? AND room=?",
              x.code,
              id,
            )
          ).n,
        })),
      )
    ).sort((a, b) => b.score - a.score);
    const ended = !!closed(x);
    const winners = ended
      ? teams
          .filter((t) => t.score > 0 && t.score === teams[0].score)
          .map((t) => t.name)
      : [];
    const covered = (
      await all(
        "SELECT cell FROM race_cells WHERE code=? AND room=?",
        x.code,
        room.id,
      )
    ).map((v) => v.cell);
    return {
      captain,
      race: {
        code: x.code,
        center: x.center,
        target,
        covered,
        teams,
        end: x.end,
        days: x.days,
        ended,
        winners,
      },
    };
  }
  async function action(action, r, p, b) {
    check(
      r.mode === 2 && (await owner(r.id, p)),
      "Only the competitive crew creator can manage races",
      403,
    );
    const x = await current(r.id);
    if (action === "cancelRace") {
      check(x && !x.guest && x.host === r.id);
      await run("DELETE FROM races WHERE code=?", x.code);
      return;
    }
    check(!x || closed(x), "Finish your current race first");
    if (action === "hostRace") {
      check(
        typeof b.center === "string" &&
          isValidCell(b.center) &&
          getResolution(b.center) === 11 &&
          [1, 2, 3].includes(b.radius) &&
          Number.isInteger(b.days) &&
          b.days >= 1 &&
          b.days <= 31,
        "Choose a centre and 1–31 days",
      );
      await run(
        "INSERT INTO races(code,host,center,radius,days) VALUES(?,?,?,?,?)",
        randomBytes(6).toString("hex"),
        r.id,
        b.center,
        b.radius,
        b.days,
      );
    } else {
      const race = await get(
        "SELECT * FROM races WHERE code=? AND guest IS NULL",
        String(b.code).toLowerCase().trim(),
      );
      check(
        race && race.host !== r.id,
        "Race code is invalid or already in use",
      );
      check(
        !(await get(
          "SELECT 1 FROM members a JOIN members b ON a.player=b.player WHERE a.room=? AND b.room=?",
          race.host,
          r.id,
        )),
        "Opposing teams cannot share a player",
      );
      const start = clock();
      await run(
        "UPDATE races SET guest=?,start=?,end=? WHERE code=?",
        r.id,
        start,
        start + race.days * 86400000,
        race.code,
      );
    }
  }
  async function joinAllowed(id, p) {
    const x = await current(id);
    if (x?.guest && !closed(x))
      check(
        !(await get(
          "SELECT 1 FROM members WHERE room=? AND player=?",
          x.host === id ? x.guest : x.host,
          p,
        )),
        "Already on the opposing team",
      );
  }
  async function begin(p, r, b) {
    check(
      typeof b.id === "string" &&
        b.id.length > 0 &&
        b.id.length <= 64 &&
        [0, 1, 2].includes(b.sport),
    );
    await run(
      "INSERT OR REPLACE INTO starts VALUES(?,?,?,?,?)",
      p,
      r.id,
      b.id,
      b.sport,
      clock(),
    );
  }
  async function verify(p, r, b, finish) {
    const s = await get(
      "SELECT * FROM starts WHERE player=? AND room=? AND id=?",
      p,
      r.id,
      b.id,
    );
    check(s, "Start a new activity before submitting blocks");
    const elapsed = (clock() - s.at) / 1000;
    check(elapsed >= 0 && elapsed <= 86400, "Activity has expired");
    const cap = [4, 10, 25][s.sport];
    const limit = finish ? b.meters : (elapsed + 4) * cap;
    if (finish)
      check(
        s.sport === b.sport && b.seconds <= elapsed + 3,
        "Workout time or sport mismatch",
      );
    check(
      new Set(b.cells).size === b.cells.length &&
        b.cells.length <= limit / 5 + 5,
      "Unrealistic territory count",
    );
    if (b.cells.length) {
      const origin = cellToLatLng(b.cells[0]);
      for (const c of b.cells)
        check(
          greatCircleDistance(origin, cellToLatLng(c), "m") <= limit + 100,
          "Blocks are too far apart for this activity",
        );
    }
    return s.at;
  }
  async function record(p, r, cells, month, start) {
    if (r.mode)
      await run(
        "INSERT OR IGNORE INTO contributors SELECT ?,?,value,? FROM json_each(?)",
        r.id,
        month,
        p,
        JSON.stringify(cells),
      );
    await run("DELETE FROM starts WHERE player=?", p);
    if (r.mode !== 2) return;
    const x = await current(r.id);
    if (!x?.guest || closed(x) || start < x.start) return;
    const target = new Set(gridDisk(x.center, x.radius));
    await run(
      "INSERT OR IGNORE INTO race_cells SELECT ?,?,value FROM json_each(?)",
      x.code,
      r.id,
      JSON.stringify(cells.filter((c) => target.has(c))),
    );
    if (
      (
        await get(
          "SELECT count(*) n FROM race_cells WHERE room=? AND code=?",
          r.id,
          x.code,
        )
      ).n === target.size
    )
      await run("UPDATE races SET winner=? WHERE code=?", r.id, x.code);
  }
  return { view, action, joinAllowed, begin, verify, record };
}
