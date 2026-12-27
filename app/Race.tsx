import { previewCenter } from "./tracking";
import { useState } from "react";
import dynamic from "next/dynamic";
import { gridDisk, latLngToCell, cellToLatLng } from "h3-js";
import type { Snapshot } from "./network";
const MapView = dynamic(() => import("./StreetMap"), { ssr: false });
export function Race({
  world: w,
  act,
  busy,
}: {
  world: Snapshot;
  act: (a: string, data: object, done: (s: Snapshot) => void) => void;
  busy: boolean;
}) {
  const race = w.race;
  const [center, locate] = useState(
    w.cells.at(-1)?.cell || latLngToCell(...previewCenter, 11),
  );
  const [radius, size] = useState(1),
    [days, duration] = useState(7),
    [code, enter] = useState(""),
    [edit, setup] = useState(false),
    [note, hint] = useState("");
  const send = (action: string) =>
    act(action, { room: w.r.id, days, radius, center, code }, () => {
      setup(false);
      enter("");
      hint("");
    });
  const target = gridDisk(center, radius);
  return (
    <section className="race">
      <small>Head-to-head · Group race</small>
      {race && (
        <>
          <h3>
            {race.ended
              ? race.winners.length
                ? race.winners.join(" & ") + " won"
                : "No blocks claimed"
              : race.end
                ? "Race live"
                : "Waiting for a rival"}
          </h3>
          {!race.end ? (
            <>
              <p>
                Send this race code to another crew captain. Their entry starts
                the {race.days}-day clock.
              </p>
              <strong className="racecode">{race.code}</strong>
              {w.captain && (
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => send("cancelRace")}
                >
                  Cancel invitation
                </button>
              )}
            </>
          ) : (
            <p>
              {race.ended ? "Ended" : "Ends"}{" "}
              {new Date(race.end).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </p>
          )}
          {race.teams.map((t) => (
            <div key={t.id} className="racebar">
              <b>
                {t.name} · {t.score}/{race.target.length}
              </b>
              <em>{Math.floor((100 * t.score) / race.target.length)}%</em>
              <progress value={t.score} max={race.target.length} />
            </div>
          ))}
          <p>
            First to cover every outlined block wins. Otherwise the highest
            coverage at the deadline wins. Tied crews share the win.
          </p>
        </>
      )}
      {(!race || race.ended) &&
        (w.captain ? (
          <>
            {!edit ? (
              <button className="primary" onClick={() => setup(true)}>
                Set up or join a race ↗
              </button>
            ) : (
              <>
                <label>
                  Rival’s race code
                  <input
                    placeholder="12-character race code"
                    value={code}
                    onChange={(e) => enter(e.target.value)}
                  />
                </label>
                <button
                  className="quiet"
                  disabled={busy || !code.trim()}
                  onClick={() => send("joinRace")}
                >
                  Join race and start clock
                </button>
                <h3>Host a race</h3>
                <p>
                  Tap the map to place the boundary. Pick public, accessible
                  streets. Skip unsafe blocks.
                </p>
                <div className="picker">
                  <MapView
                    target={target}
                    choose={locate}
                    saved={[]}
                    fresh={[]}
                    shared={[]}
                    colors={{}}
                    segments={[]}
                  />
                </div>
                <button
                  className="quiet"
                  onClick={() =>
                    navigator.geolocation?.getCurrentPosition(
                      (p) => {
                        locate(
                          latLngToCell(
                            p.coords.latitude,
                            p.coords.longitude,
                            11,
                          ),
                        );
                        hint("");
                      },
                      () => hint("Location unavailable. Tap the map instead."),
                    )
                  }
                >
                  Centre on my location
                </button>
                {note}
                <div className="sports">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      aria-pressed={radius === n}
                      onClick={() => size(n)}
                    >
                      {gridDisk(center, n).length} blocks
                    </button>
                  ))}
                </div>
                <label>
                  Duration in days · 1 to 31
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={days || ""}
                    onChange={(e) => duration(+e.target.value)}
                  />
                </label>
                <button
                  className="primary"
                  disabled={
                    busy || days < 1 || days > 31 || !Number.isInteger(days)
                  }
                  onClick={() => send("hostRace")}
                >
                  Create race code
                </button>
                <button className="quiet" onClick={() => setup(false)}>
                  Cancel
                </button>
              </>
            )}
          </>
        ) : (
          <p>Ask the group creator to host or join a race.</p>
        ))}
    </section>
  );
}
