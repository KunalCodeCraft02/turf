import { renderHype } from "../../../hype.mjs";
import { buildMeals } from "../../../groq.mjs";
import { createClient } from "@libsql/client";
import { legacySession, lifetime, schema, service } from "../../../service.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let ready;
async function connect() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  const fixture = !process.env.VERCEL && url?.startsWith("file:");
  if (!fixture && (!url?.startsWith("libsql://") || !authToken)) {
    throw Object.assign(
      new Error(
        "Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel, then redeploy.",
      ),
      { status: 503 },
    );
  }
  const client = createClient({ url, authToken });
  await client.executeMultiple(schema);
  const legacy = await client.execute(
    "SELECT id,secret FROM players WHERE secret IS NOT NULL",
  );
  if (legacy.rows.length)
    await client.batch(
      legacy.rows.flatMap((row) => [
        legacySession(row, Date.now()),
        {
          sql: "UPDATE players SET secret=NULL WHERE id=? AND secret IS NOT NULL",
          args: [row.id],
        },
      ]),
      "write",
    );
  return client;
}

async function handle(req, { params }) {
  const { action } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  const reply = (error, status) =>
    Response.json({ error }, { headers, status });
  const read = req.method === "GET";
  if (
    read
      ? !["state", "indoor"].includes(action)
      : ![
          "hype",
          "mealPlan",
          "logout",
          "saveIndoor",
          "register",
          "newKey",
          "login",
          "create",
          "switch",
          "join",
          "hostRace",
          "joinRace",
          "cancelRace",
          "begin",
          "live",
          "discard",
          "finish",
        ].includes(action)
  )
    return reply("Unknown route", 404);
  if (
    !read &&
    (req.headers.get("x-turf") !== "1" ||
      !req.headers.get("content-type")?.startsWith("application/json"))
  )
    return reply("Invalid request", 403);
  const cookie = req.headers.get("cookie") || "";
  let tx;
  try {
    const body = read ? undefined : await req.json();
    const client = await (ready ??= connect().catch((err) => {
      ready = undefined;
      throw err;
    }));
    if (read && action === "state" && !cookie.includes("turf="))
      return Response.json(null, { headers });
    tx = await client.transaction(read ? "read" : "write");
    const { result, session } = await service(tx)(
      { headers: { cookie } },
      action,
      body,
    );
    await tx.commit();
    if (action === "hype")
      return Response.json(
        await renderHype(result, (sql, ...args) =>
          client.execute({ sql, args }),
        ),
        { headers },
      );
    if (action === "mealPlan")
      return Response.json(await buildMeals(result), { headers });
    if (session !== undefined)
      headers["Set-Cookie"] =
        "turf=" +
        session +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
        (session ? lifetime : 0) +
        (process.env.VERCEL ? "; Secure" : "");
    return Response.json(result, { headers });
  } catch (e) {
    if (e instanceof SyntaxError) return reply("Invalid JSON", 400);
    if (e.status === 401 && read && action === "state")
      return Response.json(null, { headers });
    if ([400, 401, 403, 404, 409, 429, 503].includes(e.status))
      return reply(e.message, e.status);
    console.error("TURF database request failed", e.code || e.name);
    return reply("Database unavailable. Check the server configuration.", 503);
  } finally {
    tx?.close();
  }
}
export { handle as GET, handle as POST };
