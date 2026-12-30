import { useEffect, useState, useRef } from "react";
type Member = { id: string; name: string };
type Room = Member & { mode: number };
type Rank = Member & { score: number };
export type Snapshot = Member & {
  hasKey: boolean;
  age: number | null;
  captain?: boolean;
  race?: {
    code: string;
    center: string;
    target: string[];
    covered: string[];
    days: number;
    end: number;
    teams: Rank[];
    ended: boolean;
    winners: string[];
  };
  r: Room & { code: string };
  groups: Room[];
  members: Member[];
  month: string;
  day: string;
  cells: { cell: string; player: string; players: string[] }[];
  peers: { player: string; cells: string[] }[];
  board: Rank[];
  winners: Rank[];
  history: {
    day: string;
    sport: number;
    meters: number;
    seconds: number;
    blocks: number;
    id: string;
  }[];
};
import { loading } from "./actionLoading";
const labels: Record<string, string> = {
  login: "Signing in",
  newKey: "Creating your key",
  register: "Setting up your profile",
  mealPlan: "Building your meal plan",
  saveIndoor: "Saving progress",
  logout: "Logging out",
  switch: "Switching maps",
  join: "Joining group",
  create: "Creating group",
  begin: "Starting session",
  finish: "Saving session",
  discard: "Discarding session",
  hostRace: "Creating race",
  joinRace: "Joining race",
  cancelRace: "Cancelling race",
};
export async function request(action: string, data?: object) {
  const stop = labels[action]
    ? loading(labels[action], action === "saveIndoor" ? 400 : 0)
    : undefined;
  try {
    return await send(action, data);
  } finally {
    stop?.();
  }
}
async function send(action: string, data?: object) {
  const response = await fetch(
    "/api/" + action,
    data
      ? {
          method: "POST",
          ...(labels[action] || action === "hype"
            ? { signal: AbortSignal.timeout(60000) }
            : {}),
          headers: { "Content-Type": "application/json", "X-Turf": "1" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (response.status === 401 && action === "state") return null;
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Open TURF on the multiplayer server.");
  const json = await response.json();
  if (!response.ok)
    throw Object.assign(Error(json.error), { status: response.status });
  return json;
}
export function useNetwork() {
  const [world, replace] = useState<Snapshot | null>(null),
    [online, status] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const version = useRef(0);
  const id = world?.r.id;
  async function act(
    action: string,
    data: object,
    done: (s: Snapshot) => void,
  ) {
    if (busy) return;
    wait(true);
    fail("");
    version.current++;
    try {
      const next = await request(action, data);
      version.current++;
      replace(next);
      done(next);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!id) return;
    const poll = process.env.NEXT_PUBLIC_TURF_SYNC === "poll";
    const connection = poll ? null : new EventSource("/api/events");
    let alive = true;
    if (connection) connection.onerror = () => status(false);
    const refresh = async () => {
      const stamp = ++version.current;
      try {
        const s = await request("state");
        if (!alive || stamp !== version.current) return;
        if (s?.r.id !== id) {
          fail("Map changed in another tab. Refresh this page.");
          return;
        }
        replace(s);
        status(true);
      } catch {
        status(false);
      }
    };
    let timer: number;
    if (connection) connection.onmessage = refresh;
    else {
      const check = async () => {
        if (!document.hidden) await refresh();
        if (alive) timer = window.setTimeout(check, 4000);
      };
      check();
    }
    return () => {
      alive = false;
      clearTimeout(timer);
      connection?.close();
      status(false);
    };
  }, [id]);
  return { world, replace, online, error, fail, busy, act };
}
export const palette = [
  "#b7ff00",
  "#ab93ff",
  "#41e6f5",
  "#ff8d73",
  "#ffc55b",
  "#ff87c6",
];
