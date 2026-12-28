import { greatCircleDistance, latLngToCell } from "h3-js";

export type Point = [number, number];
export const previewCenter: Point = [16.705, 74.243];
export const maxAccuracy = 35;
export function accuracyLabel(m: number) {
  return (
    "±" + (m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.ceil(m) + " m")
  );
}
export type Fix = { xy: Point; time: number; accuracy: number };
export type Track = {
  nativeMs?: number;
  lastNativeFix?: number;
  anchor?: Fix;
  approximate?: Fix;
  segments: Point[][];
  meters: number;
  cells: string[];
  status: string;
  locked: boolean;
};
export function empty(): Track {
  return {
    segments: [],
    meters: 0,
    cells: [],
    status: "Finding GPS…",
    locked: false,
  };
}
export function gap(t: Track, status: string): Track {
  return {
    ...t,
    anchor: undefined,
    lastNativeFix: undefined,
    approximate: undefined,
    locked: false,
    status,
  };
}

// Positions only earn cells after measurable movement. Never bridge signal gaps.
export function advance(t: Track, f: Fix, sport: number, now: number): Track {
  return applyFix(t, f, sport, now);
}

// The foreground service validates fix age on arrival. Replaying a locked-screen
// batch uses each original timestamp for both distance checks and active time.
export function replayNative(
  track: Track,
  fixes: number[][],
  sport: number,
): Track {
  if (!fixes.length) return track;
  const cells = new Set(track.cells);
  const segments = track.segments.slice();
  if (segments.length) segments[segments.length - 1] = segments.at(-1)!.slice();
  let t = { ...track, segments };
  let elapsed = track.nativeMs ?? 0,
    previous = track.lastNativeFix;
  for (const [lat, lng, accuracy, time] of fixes) {
    if (previous !== undefined && time <= previous) continue;
    const next = applyFix(
      t,
      { xy: [lat, lng], accuracy, time },
      sport,
      time,
      cells,
    );
    if (next === t) continue;
    t = next;
    if (t.locked && previous !== undefined && time - previous <= 30000)
      elapsed += time - previous;
    previous = t.locked ? time : undefined;
  }
  return {
    ...t,
    cells: cells.size === track.cells.length ? track.cells : Array.from(cells),
    nativeMs: elapsed,
    lastNativeFix: previous,
  };
}
function applyFix(
  t: Track,
  f: Fix,
  sport: number,
  now: number,
  batch?: Set<string>,
): Track {
  const a = t.anchor;
  if (
    !Number.isFinite(f.time) ||
    f.time > now + 2000 ||
    !f.xy.every(Number.isFinite) ||
    Math.abs(f.xy[0]) > 90 ||
    Math.abs(f.xy[1]) > 180 ||
    !Number.isFinite(f.accuracy) ||
    f.accuracy <= 0
  )
    return t;
  if (f.time < now - 15000 || (a && f.time <= a.time)) return t;
  if (t.approximate && f.time < t.approximate.time) return t;
  if (f.accuracy > maxAccuracy) {
    const old = t.approximate;
    const best =
      old && now - old.time < 15000 && old.accuracy < f.accuracy ? old : f;
    return {
      ...gap(
        t,
        "Approximate " +
          accuracyLabel(best.accuracy) +
          " · Tracking starts at ±35 m or better",
      ),
      approximate: best,
    };
  }
  const status = "GPS ±" + Math.ceil(f.accuracy) + " m";
  const dt = a ? (f.time - a.time) / 1000 : 0;
  if (!a || dt > 30)
    return {
      ...t,
      status,
      locked: true,
      approximate: undefined,
      anchor: f,
      segments: [...t.segments, [f.xy]],
    };
  const d = greatCircleDistance(a.xy, f.xy, "m");
  if (d < Math.max(4, Math.max(f.accuracy, a.accuracy) * 0.65))
    return { ...t, status };
  if (d / dt > [4, 10, 25][sport]) return { ...t, status: "GPS jump ignored" };
  const cells = batch ?? new Set(t.cells);
  const n = Math.ceil(d / 8);
  for (let i = 0; i <= n; i++) {
    const lat = a.xy[0] + ((f.xy[0] - a.xy[0]) * i) / n;
    const lng = a.xy[1] + ((f.xy[1] - a.xy[1]) * i) / n;
    cells.add(latLngToCell(lat, lng, 11));
  }
  const segments = batch ? t.segments : t.segments.slice();
  if (batch) segments.at(-1)!.push(f.xy);
  else segments[segments.length - 1] = [...segments.at(-1)!, f.xy];
  return {
    segments,
    anchor: f,
    status,
    locked: true,
    cells: batch ? t.cells : [...cells],
    meters: t.meters + d,
  };
}
