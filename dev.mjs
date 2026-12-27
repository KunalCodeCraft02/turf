import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createApp } from "./server.mjs";

const port = 3210;
const host = "127.0.0.1";
const existing = await fetch("http://" + host + ":" + port + "/api/state", {
  signal: AbortSignal.timeout(4000),
  redirect: "error",
}).catch((e) => {
  if (e.cause?.code !== "ECONNREFUSED") throw e;
  return null;
});

let stop = () => {};
if (existing) {
  const body = await existing.json().catch(() => null);
  if (
    existing.status !== 401 ||
    body?.error !== "Open the app again to create a profile"
  ) {
    throw Error(
      "Port 3210 is occupied by another service. Expected the TURF API.",
    );
  }
  console.log("Using existing TURF API on port 3210");
} else {
  mkdirSync("data", { recursive: true });
  const api = createApp("data/turf.sqlite");
  const listener = api.listen(port, host);
  await new Promise((resolve, reject) =>
    listener.once("listening", resolve).once("error", reject),
  );
  console.log("Started TURF API on port 3210");
  stop = () => {
    api.locals.close();
    listener.close();
    listener.closeAllConnections();
  };
}

const next = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)],
  { stdio: "inherit" },
);
next.once("exit", (code) => {
  stop();
  process.exitCode = code ?? 0;
});
