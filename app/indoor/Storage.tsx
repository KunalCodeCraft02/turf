import Skeleton from "../Skeleton";
import { useEffect, useState, useRef } from "react";
import { request } from "../network";
import type { Data } from "./Indoor";
import { dayNumber } from "./plan";

type Snapshot = { player: string; revision: number; data: Data | null };
type Change = { revision: number; data: Data };
type Props = {
  user: string;
  exit: () => void;
  children: (
    data: Data,
    save: (data: Data) => void,
    status: React.ReactNode,
  ) => React.ReactNode;
};
export default function Storage({ user, exit, children }: Props) {
  const old = "gym-v1:" + user,
    key = "gym-pending:" + user;
  const [data, set] = useState<Data>();
  const [message, say] = useState("");
  const [conflict, choose] = useState<Snapshot>();
  const [pending, mark] = useState(false);
  const revision = useRef(0),
    dirty = useRef<Data | null>(null),
    busy = useRef(false);
  function cache() {
    try {
      if (dirty.current)
        localStorage.setItem(
          key,
          JSON.stringify({ revision: revision.current, data: dirty.current }),
        );
      else localStorage.removeItem(key);
    } catch {}
  }
  function restore(s: Snapshot) {
    revision.current = s.revision;
    dirty.current = null;
    cache();
    choose(undefined);
    set(s.data ?? { start: dayNumber(), log: {} });
    say("");
    mark(false);
  }
  async function read(): Promise<Snapshot> {
    const s = await request("indoor");
    if (s?.player !== user)
      throw Error("Reload TURF to reconnect your profile.");
    return s;
  }
  async function flush() {
    if (busy.current || !dirty.current) return;
    busy.current = true;
    say("");
    try {
      while (dirty.current) {
        const sent = dirty.current;
        const reply = await request("saveIndoor", {
          player: user,
          revision: revision.current,
          data: sent,
        });
        revision.current = reply.revision;
        window.dispatchEvent(new Event("turf-progress"));
        if (dirty.current === sent) dirty.current = null;
        cache();
        localStorage.removeItem(old);
      }
      mark(false);
    } catch (e) {
      if ((e as { status?: number }).status === 409) {
        try {
          const latest = await read();
          if (JSON.stringify(latest.data) === JSON.stringify(dirty.current))
            restore(latest);
          else choose(latest);
        } catch {
          say("Could not check for newer progress.");
        }
      } else say("Changes haven’t synced. " + (e as Error).message);
    } finally {
      busy.current = false;
    }
  }
  function save(next: Data) {
    dirty.current = next;
    set(next);
    mark(true);
    cache();
    void flush();
  }
  async function load(active = () => true) {
    say("");
    try {
      const s = await read();
      if (!active()) return;
      localStorage.setItem("gym-open:" + user, "1");
      const draft: Change | null = JSON.parse(
        localStorage.getItem(key) || "null",
      );
      const legacy: Data | null = !s.data
        ? JSON.parse(localStorage.getItem(old) || "null")
        : null;
      revision.current = s.revision;
      if (draft) {
        if (
          draft.revision !== s.revision &&
          JSON.stringify(s.data) !== JSON.stringify(draft.data)
        ) {
          dirty.current = draft.data;
          choose(s);
        } else if (draft.revision === s.revision) save(draft.data);
        else restore(s);
      } else if (legacy?.goal !== undefined) save(legacy);
      else restore(s);
    } catch (e) {
      if (active()) say("Couldn’t open Indoor. " + (e as Error).message);
    }
  }
  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => {
      active = false;
    };
  }, [user]);
  useEffect(() => {
    const retry = () => {
      if (!conflict) void flush();
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [conflict]);
  if (conflict)
    return (
      <div className="gym">
        <h2>Two versions saved</h2>
        <p>
          Another tab has updated this profile. Choose which version to keep.
          This replaces the other version, including its meal plan.
        </p>
        <button className="primary" onClick={() => restore(conflict)}>
          Use server version
        </button>
        <button
          onClick={() => {
            revision.current = conflict.revision;
            choose(undefined);
            save(dirty.current!);
          }}
        >
          Keep my changes
        </button>
      </div>
    );
  if (!data && !message) return <Skeleton indoor />;
  if (!data)
    return (
      <div className="gym">
        <p role="status">{message || "Opening Indoor…"}</p>
        {message && <button onClick={() => void load()}>Retry</button>}
        <button onClick={exit}>Back</button>
      </div>
    );
  return children(
    data,
    save,
    message ? (
      <button className="bare" onClick={() => void flush()}>
        {message} Retry
      </button>
    ) : (
      <small role="status">
        {pending ? "Saving…" : revision.current ? "Saved ✓" : "Indoor"}
      </small>
    ),
  );
}
