import { renderHype } from "./hype.mjs";
import { buildMeals } from "./groq.mjs";
import express from "express";
import { DatabaseSync } from "node:sqlite";

import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { legacySession, lifetime, schema, service, ist } from "./service.mjs";
export function createApp(path, clock = Date.now) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;" + schema);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const row of db
      .prepare("SELECT id,secret FROM players WHERE secret IS NOT NULL")
      .all()) {
      const { sql, args } = legacySession(row, clock());
      db.prepare(sql).run(...args);
    }
    db.exec("UPDATE players SET secret=NULL WHERE secret IS NOT NULL; COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  const app = express(),
    clients = new Set();
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const handle = service(
    {
      execute({ sql, args }) {
        const statement = db.prepare(sql);
        if (statement.columns().length) return { rows: statement.all(...args) };
        return { rowsAffected: statement.run(...args).changes };
      },
    },
    clock,
  );
  let queue = Promise.resolve();
  function dispatch(req, action) {
    const task = queue.then(async () => {
      db.exec(req.method === "POST" ? "BEGIN IMMEDIATE" : "BEGIN");
      try {
        const outcome = await handle(req, action, req.body);
        db.exec("COMMIT");
        return outcome;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    });
    queue = task.catch(() => {});
    return task;
  }
  function notify(id, mode) {
    for (const client of clients)
      if (!id || client.room === id || client.mode === mode)
        client.res.write("data: refresh\n\n");
  }
  let current = ist(clock()),
    lastSweep = clock();
  const timer = setInterval(() => {
    const now = clock();
    if (
      get(
        "SELECT 1 FROM races WHERE end>? AND end<=? AND winner IS NULL",
        lastSweep,
        now,
      )
    )
      notify(null, 2);
    lastSweep = now;
    const day = ist(clock());
    if (current !== day) {
      current = day;
      notify();
    }
    for (const x of db
      .prepare("DELETE FROM previews WHERE time<=? RETURNING room")
      .all(now - 45000))
      notify(x.room);
    for (const c of clients) c.res.write(": ping\n\n");
  }, 15000);
  timer.unref();
  app.locals.close = () => {
    clearInterval(timer);
    for (const c of clients) c.res.end();
    db.close();
  };
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.get("/api/indoor", async (req, res) =>
    res.json((await dispatch(req, "indoor")).result),
  );
  app.get("/api/state", async (req, res) =>
    res.json((await dispatch(req, "state")).result),
  );
  app.get("/api/events", async (req, res) => {
    const { result: r } = await dispatch(req, "events");
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    const client = { res, room: r.id, mode: r.mode };
    clients.add(client);
    res.write("data: ready\n\n");
    res.on("close", () => clients.delete(client));
  });
  app.post("/api/:action", async (req, res) => {
    if (!req.is("application/json") || req.get("x-turf") !== "1")
      return res.status(403).json({ error: "Invalid origin" });
    const { result, session, events } = await dispatch(req, req.params.action);
    if (req.params.action === "hype")
      return res.json(
        await renderHype(result, (sql, ...args) =>
          db.prepare(sql).run(...args),
        ),
      );
    if (req.params.action === "mealPlan")
      return res.json(await buildMeals(result));
    if (session === "")
      res.clearCookie("turf", {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: req.secure || process.env.SECURE_COOKIE === "1",
      });
    else if (session)
      res.cookie("turf", session, {
        httpOnly: true,
        sameSite: "lax",
        secure: req.secure || process.env.SECURE_COOKIE === "1",
        maxAge: lifetime * 1000,
      });
    for (const args of events) notify(...args);
    res.json(result);
  });
  app.use((req, res, next) => {
    res.set(
      "Content-Security-Policy",
      "frame-src 'none'; object-src 'none'; base-uri 'self'",
    );
    next();
  });
  app.use(express.static("site", { dotfiles: "deny" }));
  app.use((err, req, res, next) => {
    if (!err.status) console.error(err);
    res
      .status(err.status || 500)
      .json({ error: err.status ? err.message : "Database error" });
  });
  return app;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  mkdirSync("data", { recursive: true });
  createApp("data/turf.sqlite").listen(
    Number(process.env.PORT || 3210),
    process.env.HOST || "127.0.0.1",
  );
}
