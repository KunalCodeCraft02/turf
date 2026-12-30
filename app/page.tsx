"use client";
import SecureProfile from "./SecureProfile";
import Hype from "./Hype";
import { Waiting } from "./ActionLoader";
import { useEffect, useState, useRef, CSSProperties } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Map as MapIcon,
  Trophy,
  Users,
  Footprints,
  Bike,
  PersonStanding,
  Mountain,
  House,
  Flag,
  Pause,
  Play,
  Layers,
  UserRound,
} from "lucide-react";
import Skeleton from "./Skeleton";
import dynamic from "next/dynamic";
import { useGPS } from "./useGPS";
const Indoor = dynamic(() => import("./indoor/Indoor"), {
  ssr: false,
  loading: () => <Waiting label="Opening indoor" />,
});
const StreetMap = dynamic(() => import("./StreetMap"), { ssr: false });
import { request, useNetwork, palette } from "./network";
import { Replay, remember, type Summary } from "./Replay";
import { Race } from "./Race";
import gsap from "gsap";
import Logout from "./Logout";
import Athlete from "./Athlete";
import Course, { length } from "./Course";

const sports = ["Walk", "Run", "Cycle"],
  modes = ["Solo", "Friends only", "Group vs group"];
type Entry = {
  id?: string;
  scope: string;
  day: string;
  sport: number;
  seconds: number;
  blocks: number;
  meters: number;
  cells?: string[];
};
const blocks = (n: number) => n + (n === 1 ? " block" : " blocks");
const clock = (n: number) =>
  Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
const date = () => new Date().toLocaleDateString("sv-SE");
const key = "turf-demo-v3";
export default function App() {
  const [age, setAge] = useState("");
  const [pending, select] = useState(1);
  const [page, go] = useState("load"),
    [input, set] = useState(""),
    [sport, pick] = useState(1);
  const { world, replace, online, error, fail, busy, act } = useNetwork();
  const [code, invite] = useState(""),
    [copied, copy] = useState("");
  const [history, store] = useState<Entry[]>([]);
  const workout = useRef("");
  const [replay, inspect] = useState<Summary | null>(null);
  const [starting, startingNow] = useState(false);
  const openMap = () => {
    window.history.replaceState(null, "", location.pathname);
    invite("");
    set("");
    copy("");
    preview(false);
    inspect(null);
    go("home");
  };
  const [timerSeconds, tick] = useState(0),
    [running, run] = useState(false);
  const [located, setLocated] = useState(false);
  const [demo, preview] = useState(false);
  const { track, reset, retry, native } = useGPS(
    page === "active" && running && !demo,
    sport,
  );
  const seconds =
    native && !demo ? Math.floor((track.nativeMs ?? 0) / 1000) : timerSeconds;
  const timing = running && (demo || (!native && track.locked));
  useEffect(() => {
    if (!running || demo || window.TurfGPS) return;
    let lock: WakeLockSentinel | undefined,
      alive = true;
    const keep = async () => {
      if (!navigator.wakeLock || document.hidden) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (alive) lock = l;
        else l.release();
      } catch {}
    };
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      alive = false;
      lock?.release();
      document.removeEventListener("visibilitychange", keep);
    };
  }, [running, demo]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.origin === "http://127.0.0.1:3200") {
      location.replace(
        "http://127.0.0.1:3210/" + location.search + location.hash,
      );
      return;
    }
    const q = new URLSearchParams(location.hash.slice(1)).get("join") || "";
    invite(q);
    store(JSON.parse(localStorage.getItem(key) || "[]"));
    request("state")
      .then((s) => {
        replace(s);
        go(
          !s
            ? "name"
            : q
              ? "join"
              : localStorage.getItem("gym-open:" + s.id)
                ? "indoor"
                : "home",
        );
      })
      .catch((e) => {
        fail(e.message);
        go("offline");
      });
  }, []);
  useEffect(() => {
    if (!timing) return;
    const start = Date.now() - seconds * 1000;
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - start) / 1000)),
      200,
    );
    return () => clearInterval(timer);
  }, [timing]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const ctx = gsap.context(() => {
      if (box.current?.querySelector(".enter"))
        gsap.from(".enter", {
          opacity: 0,
          y: 20,
          duration: 0.4,
          stagger: 0.055,
          ease: "power3.out",
        });
      if (box.current?.querySelector("h1 span"))
        gsap.from("h1 span", {
          yPercent: 45,
          rotation: 5,
          opacity: 0,
          stagger: 0.06,
          duration: 0.54,
          ease: "power4.out",
        });
    }, box);
    return () => ctx.revert();
  }, [page]);
  useEffect(() => {
    function signedOut(e: StorageEvent) {
      if (e.key === "turf-logout" && e.newValue === world?.id)
        location.replace(location.pathname);
    }
    window.addEventListener("storage", signedOut);
    return () => window.removeEventListener("storage", signedOut);
  }, [world?.id]);
  const mode = world?.r.mode ?? -1,
    group = mode > 0 ? world!.r.name : "",
    name = world?.name || "";
  useEffect(() => setLocated(false), [page, demo, world?.r.id]);
  const scope = JSON.stringify([world?.r.id, date().slice(0, 7)]);
  const entries: Entry[] = demo
    ? history.filter((e) => e.scope === scope)
    : (world?.history || []).map((e) => ({ ...e, scope }));
  const today = entries.filter((e) => e.day === (demo ? date() : world?.day));
  const sum = (items: Entry[], field: "meters" | "seconds" | "blocks") =>
    items.reduce((a, b) => a + b[field], 0);
  const saved = world?.cells.map((c) => c.cell) || [];
  const colors: Record<string, string> = {};
  const memberColor = (id: string) =>
    palette[
      (world?.members.findIndex((m) => m.id === id) ?? 0) % palette.length
    ];
  world?.cells.forEach((c) => (colors[c.cell] = memberColor(c.player)));
  const fusion: Record<string, string[]> = {};
  world?.cells.forEach((c) => {
    if (c.players?.length > 1) fusion[c.cell] = c.players.map(memberColor);
  });
  const shared: string[] = [];
  world?.peers.forEach((peer) =>
    peer.cells.forEach((c) => {
      if (!colors[c]) {
        colors[c] = memberColor(peer.player);
        shared.push(c);
      }
    }),
  );
  const room = world?.r.id;
  useEffect(() => {
    if (
      page !== "active" ||
      demo ||
      mode < 1 ||
      !track.cells.length ||
      !running
    )
      return;
    const send = () =>
      request("live", { room, id: workout.current, cells: track.cells }).catch(
        () => fail("Live sharing interrupted. Keep this window open."),
      );
    send();
    const timer = setInterval(send, 20000);
    return () => clearInterval(timer);
  }, [page, demo, mode, track.cells, running, room]);
  const prev = demo ? sum(entries, "blocks") : saved.length,
    active = page === "active",
    done = page === "done";
  const steps = Math.floor(seconds / [2, 1.25, 0.75][sport]);
  const owned = new Set(saved);
  const newCells = track.cells.filter((c) => !owned.has(c));
  const count = demo
    ? Math.min(length, prev + (active ? steps : 0))
    : prev + (active ? newCells.length : 0);
  const meters = !demo ? track.meters : seconds * [1.45, 3, 6][sport];
  const daily = sum(today, "meters"),
    tone = count >= 18 ? "#ffad60" : count >= 8 ? "#54f4cc" : "#b7ff00";
  const options = [
    "Your map. Race other solo players.",
    "Share a private map. No rankings.",
    "Team up for a monthly map race.",
  ];
  const last = entries.at(-1);
  function finish() {
    run(false);
    if (!demo) {
      act(
        "finish",
        {
          id: workout.current,
          room,
          sport,
          meters,
          seconds,
          cells: track.cells,
        },
        () => {
          try {
            remember(workout.current, track.segments);
          } catch {
            fail("Activity saved. Local replay storage is full.");
          }
          go("done");
        },
      );
      return;
    }
    const next = [
      ...history,
      { day: date(), scope, sport, seconds, blocks: count - prev, meters },
    ];
    store(next);
    localStorage.setItem(key, JSON.stringify(next));
    go("done");
  }
  const ranks: [string, number][] =
    mode === 0
      ? [
          ["Rio", 16],
          ["Nia", 9],
        ]
      : [
          ["Night Shift", 19],
          ["Easy Riders", 11],
        ];
  const total =
    mode === 2 ? count + Math.max(0, 14 - Math.max(count, 8)) : count;
  ranks.push([mode === 2 ? group + " (us)" : name + " (you)", total]);
  const back = (target: string) => (
    <button className="round" aria-label="Back" onClick={() => go(target)}>
      <ArrowLeft />
    </button>
  );
  const brand = (
    <b className="brand">
      <i />
      TURF<em>.</em>
    </b>
  );
  const field = (label: string, submit: () => void) => (
    <form
      className="enter"
      onSubmit={(e) => {
        e.preventDefault();
        if (input.trim()) {
          submit();
          set("");
        }
      }}
    >
      <label>
        {label}
        <input
          autoComplete="off"
          maxLength={20}
          placeholder={page === "name" ? "Enter your name" : "Name your group"}
          value={input}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {page === "name" && (
        <label>
          Your age (optional)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={70}
            step={1}
            placeholder="Age in years (1–70)"
            value={age}
            onChange={(e) => setAge(e.target.value)}
          />
        </label>
      )}
      <button className="primary" disabled={busy || !input.trim()}>
        {page === "name" ? "Continue" : "Create group"}
        <ArrowRight />
      </button>
    </form>
  );
  const title = (a: string, b: string) => (
    <h1>
      <span>{a}</span>
      <br />
      <span>
        {b}
        <em>.</em>
      </span>
    </h1>
  );
  const dashboard = [
    "home",
    "active",
    "done",
    "rank",
    "profile",
    "crew",
  ].includes(page);
  if (page === "load")
    return (
      <main>
        <Skeleton />
      </main>
    );
  if (world && !world.hasKey)
    return (
      <SecureProfile
        key={world.id}
        user={world.id}
        done={() => replace({ ...world, hasKey: true })}
      />
    );
  if (page === "indoor" && world)
    return (
      <main style={{ "--tone": "#b7ff00" } as CSSProperties}>
        <Indoor
          age={world.age}
          name={world.name}
          user={world.id}
          exit={() => {
            localStorage.removeItem("gym-open:" + world.id);
            go("venue");
          }}
        />
      </main>
    );
  return (
    <main
      style={
        {
          "--tone": tone,
          "--hue": count >= 18 ? "-50deg" : count >= 8 ? "85deg" : "0deg",
        } as CSSProperties
      }
    >
      <div ref={box} key={page} className="screen">
        <header>
          {dashboard
            ? brand
            : page === "name" || page === "login"
              ? brand
              : back(
                  page === "groups"
                    ? "mode"
                    : page === "mode"
                      ? "venue"
                      : mode >= 0
                        ? "home"
                        : "name",
                )}
          {world && !active && (
            <Hype
              onPlan={() => go("indoor")}
              adult={(world.age ?? 0) >= 18}
              user={world.id}
            />
          )}
          {dashboard ? (
            <strong className="identity">
              {name}
              <b>{name[0]}</b>
            </strong>
          ) : (
            <small>
              {page === "name"
                ? "FITNESS CLUB"
                : page === "venue"
                  ? "01 / 03"
                  : page === "mode"
                    ? "02 / 03"
                    : "03 / 03"}
            </small>
          )}
        </header>
        {error && (
          <button className="error" onClick={() => fail("")}>
            {error} ×
          </button>
        )}
        {page === "offline" && (
          <button className="primary" onClick={() => location.reload()}>
            Reconnect
          </button>
        )}
        {page === "join" && (
          <section className="menu">
            {title("Join a", "crew")}
            <p>
              Joining shares your name with the group. Live blocks on this map
              reveal approximate locations to members.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act("join", { code }, openMap);
              }}
            >
              <label>
                Invite code
                <input
                  value={code}
                  placeholder="Paste code or invite link"
                  onChange={(e) =>
                    invite(e.target.value.split("#join=").at(-1) || "")
                  }
                />
              </label>
              <button disabled={!code.trim() || busy} className="primary">
                Join group
                <ArrowRight />
              </button>
            </form>
            <button className="quiet" onClick={openMap}>
              Cancel
            </button>
          </section>
        )}

        {page === "name" && (
          <>
            <div className="art enter welcome-art">
              <Athlete />
              <small>+ &nbsp; 01</small>
              <small>+ </small>
            </div>
            <section className="intro">
              {title("Make the city", "yours")}
              <p>Train indoors or paint the map on foot or wheels.</p>
            </section>
            {field("Your name", () => {
              act(
                "register",
                { name: input.trim(), age: age ? Number(age) : undefined },
                () => {
                  setAge("");
                  set("");
                  go(code ? "join" : "venue");
                },
              );
            })}
            <button
              className="quiet"
              onClick={() => {
                fail("");
                go("login");
              }}
            >
              Already have a key? Sign in
            </button>
          </>
        )}
        {page === "login" && (
          <section className="menu">
            {title("Welcome", "back")}
            <p>
              Enter your private TURF key to restore your profile. This signs
              out your other device.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const key = new FormData(e.currentTarget).get("key");
                act("login", { key }, () => go(code ? "join" : "venue"));
              }}
            >
              <label>
                Sign-in key
                <input
                  type="password"
                  name="key"
                  autoComplete="current-password"
                  required
                  placeholder="TURF-…"
                />
              </label>
              <button className="primary" disabled={busy}>
                Sign in
              </button>
            </form>
            <button
              className="quiet"
              onClick={() => {
                fail("");
                go("name");
              }}
            >
              Create a new profile
            </button>
          </section>
        )}
        {page === "venue" && (
          <section className="menu">
            {title("Pick your", "playground")}
            <div className="art mini">
              <Athlete />
            </div>
            <button className="choice enter" onClick={() => go("mode")}>
              <Mountain />
              <div>
                Outdoor<p>Walk, run or cycle</p>
              </div>
              <ArrowUpRight />
            </button>
            <button className="choice enter" onClick={() => go("indoor")}>
              <House />
              <div>
                Indoor<p>Strength, meals & progress</p>
              </div>
              <ArrowUpRight />
            </button>
          </section>
        )}
        {page === "mode" && (
          <section className="menu">
            {title("Who’s in", "the race")}
            <p>
              Only group members can see their shared map. Solo territory stays
              private.
            </p>
            {modes.map((m, i) => {
              const Icon = [UserRound, Users, Flag][i];
              return (
                <button
                  key={m}
                  className="choice enter"
                  onClick={() => {
                    if (!i) act("switch", {}, openMap);
                    else {
                      select(i);
                      set("");
                      go("groups");
                    }
                  }}
                >
                  <Icon />
                  <div>
                    {m}
                    <p>{options[i]}</p>
                  </div>
                  <ArrowUpRight />
                </button>
              );
            })}
          </section>
        )}
        {page === "groups" && (
          <section className="menu">
            {title("Your", "crew")}
            <p>
              {modes[pending]} · Each crew gets a separate map. Members see your
              live blocks.
            </p>
            <button
              className="primary"
              onClick={() => {
                invite("");
                go("join");
              }}
            >
              Join with invite
              <ArrowRight />
            </button>
            {world?.groups
              .filter((g) => g.mode === pending)
              .map((g) => (
                <button
                  className="choice"
                  key={g.id}
                  onClick={() => act("switch", { room: g.id }, openMap)}
                >
                  <Users />
                  <div>{g.name}</div>
                  <ArrowRight />
                </button>
              ))}
            {field("New " + modes[pending] + " group", () =>
              act("create", { name: input.trim(), mode: pending }, openMap),
            )}
          </section>
        )}
        {(active || page === "home") && (
          <>
            <article className="hero enter">
              <Athlete sport={sport} />
              <small>
                {active
                  ? running
                    ? demo
                      ? "● LIVE DEMO"
                      : track.locked
                        ? "● LIVE GPS"
                        : track.status.startsWith("Location blocked")
                          ? "GPS BLOCKED"
                          : "ACQUIRING GPS"
                    : "Ⅱ PAUSED"
                  : modes[mode] + " / TODAY"}
              </small>
              {active || daily ? (
                <h2>
                  {((active ? meters : daily) / 1000).toFixed(2)} <em>KM</em>
                </h2>
              ) : (
                <h2>
                  One street
                  <br />
                  at a time<em>.</em>
                </h2>
              )}
              <div className="metrics">
                {active
                  ? clock(seconds) +
                    "  ·  " +
                    sports[sport] +
                    "  ·  +" +
                    blocks(count - prev)
                  : clock(sum(today, "seconds")) +
                    "  ·  " +
                    today.length +
                    (today.length === 1 ? " session" : " sessions") +
                    "  ·  +" +
                    blocks(sum(today, "blocks"))}
              </div>
            </article>
            {!active && (
              <div className="switcher">
                <button aria-pressed={!demo} onClick={() => preview(false)}>
                  Live GPS
                </button>
                <button aria-pressed={demo} onClick={() => preview(true)}>
                  Demo
                </button>
              </div>
            )}
            <div className="map enter" key={String(demo) + room + world?.month}>
              <div className="legend">
                <small>
                  {group || "Solo"} /{" "}
                  {demo
                    ? "DEMO"
                    : active
                      ? track.approximate
                        ? "APPROXIMATE"
                        : track.locked
                          ? "GPS"
                          : "LOCATING"
                      : located
                        ? "DEVICE LOCATION"
                        : world?.race
                          ? "RACE AREA"
                          : saved.length
                            ? "MY MAP"
                            : "KOLHAPUR PREVIEW"}
                </small>
                <small>
                  {count}
                  {demo ? " / 24 BLOCKS" : count === 1 ? " BLOCK" : " BLOCKS"}
                </small>
              </div>
              {demo ? (
                <Course count={count} team={!!mode} />
              ) : (
                <StreetMap
                  onLocate={setLocated}
                  active={active}
                  approximate={active ? track.approximate : undefined}
                  saved={saved}
                  target={world?.race?.target}
                  covered={world?.race?.covered}
                  fusion={fusion}
                  shared={shared}
                  colors={mode > 0 ? colors : {}}
                  fresh={active ? newCells : []}
                  segments={active ? track.segments : []}
                />
              )}
            </div>
            {!demo && world?.race && (
              <div className="notice">
                Race · {world.race.covered.length}/{world.race.target.length}{" "}
                blocks ·{" "}
                {world.race.ended
                  ? "Finished"
                  : world.race.end
                    ? "Live"
                    : "Pending"}
              </div>
            )}
            <footer>
              {!demo && active && (
                <div className="signal" role="status">
                  <div>
                    {running ? track.status : "GPS paused"}
                    {running && !track.locked && (
                      <button className="retry" onClick={retry}>
                        Retry GPS
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      run(false);
                      request("discard", { room }).catch(() =>
                        fail("Live preview will expire shortly."),
                      );
                      reset();
                      go("home");
                    }}
                  >
                    Discard
                  </button>
                </div>
              )}
              {active ? (
                <div className="controls">
                  <button
                    disabled={busy}
                    className="round"
                    aria-label={running ? "Pause" : "Resume"}
                    onClick={() => run(!running)}
                  >
                    {running ? <Pause /> : <Play />}
                  </button>
                  <button
                    disabled={busy || (demo ? !seconds : !track.meters)}
                    className="primary"
                    onClick={finish}
                  >
                    Finish {sports[sport].toLowerCase()} <Flag />
                  </button>
                </div>
              ) : (
                <>
                  {!demo && (
                    <div className="notice">
                      {online ? "● Live" : "Reconnecting…"} ·{" "}
                      {native
                        ? mode > 0
                          ? "GPS works screen-off · Crew sees your blocks"
                          : "Start GPS before locking your screen"
                        : mode > 0
                          ? "Your crew sees your live blocks"
                          : "GPS starts on tap · Keep screen open"}
                    </div>
                  )}
                  <div className="sports">
                    {sports.map((s, i) => {
                      const Icon = [Footprints, PersonStanding, Bike][i];
                      return (
                        <button
                          key={s}
                          aria-pressed={sport === i}
                          onClick={() => pick(i)}
                        >
                          <Icon size={19} />
                          {s}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    className="primary"
                    disabled={starting}
                    onClick={async () => {
                      if (!demo && !window.isSecureContext && !window.TurfGPS) {
                        fail(
                          "Live GPS needs HTTPS or localhost. Use Demo on this network link.",
                        );
                        return;
                      }
                      startingNow(true);
                      fail("");
                      workout.current = demo ? "" : crypto.randomUUID();
                      try {
                        if (!demo)
                          await request("begin", {
                            room,
                            id: workout.current,
                            sport,
                          });
                      } catch (e) {
                        fail((e as Error).message);
                        return;
                      } finally {
                        startingNow(false);
                      }
                      reset();
                      tick(0);
                      run(true);
                      go("active");
                    }}
                  >
                    Start {demo ? "demo " : ""}
                    {sports[sport].toLowerCase()}
                    <ArrowUpRight />
                  </button>
                </>
              )}
            </footer>
          </>
        )}
        {done && last && (
          <>
            <section className="receipt enter">
              <small>
                {demo ? "DEMO" : "GPS"} / {sports[sport]} COMPLETE
              </small>
              {!demo ? (
                <Replay item={last} />
              ) : (
                <>
                  <Athlete />
                  {title("+" + blocks(last.blocks), "claimed")}
                </>
              )}
              <p>
                {last.meters.toFixed(0)} m · {clock(seconds)} active
              </p>
              <hr />
              <strong>
                Today · {daily.toFixed(0)} m · {blocks(sum(today, "blocks"))}{" "}
                gained
              </strong>
            </section>
            <button className="primary" onClick={() => go("home")}>
              Back to map
              <ArrowRight />
            </button>
          </>
        )}
        {page === "crew" && world && mode > 0 && (
          <section className="menu">
            {title(group, "crew")}
            {mode === 2 && <Race world={world} busy={busy} act={act} />}
            <p>
              {mode === 1
                ? "Friends only · No leaderboard"
                : "Monthly team race"}{" "}
              · {online ? "Connected" : "Reconnecting"}
            </p>
            <article className="invite">
              <small>Invite code</small>
              <h3>{world.r.code}</h3>
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      location.origin +
                        location.pathname +
                        "#join=" +
                        world.r.code,
                    );
                    copy("Link copied");
                  } catch {
                    copy("Select the code above to share");
                  }
                }}
              >
                {copied || "Copy invite link"}
                <ArrowUpRight />
              </button>
            </article>
            <p>
              Anyone with this code can join and see your crew’s blocks. Share
              it privately.
            </p>
            <small>
              {world.members.length} members · {blocks(saved.length)} together
            </small>
            {world.members.map((m) => (
              <div key={m.id} className="person">
                <i style={{ background: memberColor(m.id) }} />
                {m.name}
                {m.id === world.id ? " (you)" : ""}
                {world.peers.some((peer) => peer.player === m.id) && (
                  <em>Moving</em>
                )}
              </div>
            ))}
            <button
              className="quiet"
              onClick={() => {
                select(mode);
                set("");
                go("groups");
              }}
            >
              Switch or create group
            </button>
          </section>
        )}
        {page === "rank" && mode !== 1 && world && (
          <section className="menu">
            {title(mode === 0 ? "Solo" : "Group", "standings")}
            {!demo ? (
              <>
                <p>
                  {world.month} · {online ? "Live" : "Reconnecting"} · Most
                  unique blocks wins. Ties share the win. Resets on the 1st at
                  midnight IST.
                </p>
                {world.winners.length > 0 && (
                  <div className="invite">
                    <small>Last month’s winners</small>
                    <p>
                      {world.winners.map((w) => w.name).join(", ")} ·{" "}
                      {blocks(world.winners[0].score)}
                    </p>
                  </div>
                )}
                {!world.board.length && (
                  <p>Finish a GPS session to open this month’s standings.</p>
                )}
                {world.board.map((row) => (
                  <div className="choice" key={row.id}>
                    <em>
                      {world.board.findIndex((x) => x.score === row.score) + 1}
                    </em>
                    <div>
                      {row.name}
                      {row.id === room ? " ★" : ""}
                      <p>#{row.id.slice(0, 6)}</p>
                    </div>
                    {blocks(row.score)}
                  </div>
                ))}
              </>
            ) : (
              <>
                <p>{group} · Monthly demo · Sample rivals</p>
                <p>
                  {mode === 2 ? "Your crew shares one score. " : ""}First to 24
                  blocks wins. Otherwise, most blocks at month end wins.
                </p>
                {ranks
                  .sort((a, b) => b[1] - a[1])
                  .map(([who, n], i) => (
                    <div className="choice enter" key={who}>
                      <em>0{i + 1}</em>
                      <div>{who}</div>
                      {n}/24
                    </div>
                  ))}
              </>
            )}
          </section>
        )}
        {page === "profile" && (
          <section className="menu">
            {title("Your", "profile")}
            <p>
              {name} #{world?.id.slice(0, 8)} · Browser profile
            </p>
            <button className="choice" onClick={() => go("venue")}>
              <Layers />
              <div>
                Switch mode
                <p>
                  {modes[mode]} {group}
                </p>
              </div>
              <ArrowRight />
            </button>
            {world && <Logout user={world.id} name={name} />}
            {replay ? (
              <>
                <Replay key={replay.id} item={replay} />
                <button className="quiet" onClick={() => inspect(null)}>
                  Close replay
                </button>
              </>
            ) : (
              <p>{demo ? "Demo" : "GPS"} history · This month</p>
            )}
            {!entries.length && <p>No sessions yet.</p>}
            {entries
              .slice()
              .reverse()
              .map((e, i) => (
                <button
                  key={i}
                  disabled={demo}
                  className="choice"
                  onClick={() => {
                    inspect(e);
                    window.scrollTo(0, 0);
                  }}
                >
                  <div>
                    {sports[e.sport]}
                    <p>
                      {e.day} · {clock(e.seconds)}
                    </p>
                  </div>
                  {e.meters.toFixed(0)} m {!demo && <Play size={16} />}
                </button>
              ))}
          </section>
        )}
        {dashboard && !active && !done && (
          <nav>
            {[
              "home",
              ...(mode > 0 ? ["crew"] : []),
              ...(mode !== 1 ? ["rank"] : []),
              "profile",
            ].map((tab, i) => {
              const Icon = {
                home: MapIcon,
                rank: Trophy,
                crew: Users,
                profile: UserRound,
              }[tab]!;
              return (
                <button
                  key={tab}
                  aria-pressed={page === tab}
                  onClick={() => {
                    inspect(null);
                    go(tab);
                  }}
                >
                  <Icon size={19} />
                  {
                    {
                      home: "Map",
                      rank: "Ranks",
                      crew: "Crew",
                      profile: "You",
                    }[tab]
                  }
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </main>
  );
}
