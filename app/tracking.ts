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
    approximate: undefined,
    locked: false,
    status,
  };
}

// Positions only earn cells after measurable movement. Never bridge signal gaps.
export function advance(t: Track, f: Fix, sport: number, now: number): Track {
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
  const cells = new Set(t.cells);
  const n = Math.ceil(d / 8);
  for (let i = 0; i <= n; i++) {
    const lat = a.xy[0] + ((f.xy[0] - a.xy[0]) * i) / n;
    const lng = a.xy[1] + ((f.xy[1] - a.xy[1]) * i) / n;
    cells.add(latLngToCell(lat, lng, 11));
  }
  const segments = t.segments.slice();
  segments[segments.length - 1] = [...segments.at(-1)!, f.xy];
  return {
    segments,
    anchor: f,
    status,
    locked: true,
    cells: [...cells],
    meters: t.meters + d,
  };
}
