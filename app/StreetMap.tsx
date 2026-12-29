import { gestures, StreetTiles } from "./mapGestures";
import { loading } from "./actionLoading";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { cellToBoundary, cellToLatLng, latLngToCell } from "h3-js";
import { LocateFixed } from "lucide-react";
import {
  type Point,
  type Fix,
  accuracyLabel,
  previewCenter,
  maxAccuracy,
} from "./tracking";

type Props = {
  onLocate?: (found: boolean) => void;
  active?: boolean;
  approximate?: Fix;
  target?: string[];
  covered?: string[];
  choose?: (s: string) => void;
  fusion?: Record<string, string[]>;
  colors: Record<string, string>;
  shared: string[];
  saved: string[];
  fresh: string[];
  segments: Point[][];
};
export default function StreetMap({
  onLocate,
  active = false,
  approximate,
  target,
  covered,
  choose,
  fusion,
  shared,
  colors,
  saved,
  fresh,
  segments,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const painted = useRef(new Map<string, L.Polygon>());
  const follow = useRef(true);
  const marker = useRef<L.Marker>(null);
  const routes = useRef<L.Polyline[]>([]);
  const [offline, setOffline] = useState(false);
  const [preview, show] = useState<Fix>();
  const [message, hint] = useState("");
  const fix = active ? approximate : preview;
  const locate = (manual = false) => {
    if (window.TurfGPS) {
      hint("Start a session to locate with phone GPS");
      return;
    }
    if (!window.isSecureContext || !navigator.geolocation) {
      hint("Use HTTPS or localhost for GPS");
      return;
    }
    hint("Locating…");
    const stop = manual ? loading("Finding your location") : () => {};
    const timer = setTimeout(stop, 16000);
    function done() {
      clearTimeout(timer);
      stop();
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: c, timestamp }) => {
        done();
        onLocate?.(true);
        show({
          xy: [c.latitude, c.longitude],
          accuracy: c.accuracy,
          time: timestamp,
        });
        hint(
          (c.accuracy > maxAccuracy ? "Approximate " : "Location ") +
            accuracyLabel(c.accuracy),
        );
      },
      (err) => {
        done();
        hint(
          err.code === 1
            ? "Allow location in your browser"
            : "Location unavailable · tap to retry",
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  };
  useEffect(() => {
    if (active || choose || target?.length || saved.length || window.TurfGPS)
      return;
    let alive = true;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => {
        if (alive && p.state === "granted") locate();
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const point = segments.at(-1)?.at(-1);
  useEffect(() => {
    const m = L.map(host.current!, {
      zoomControl: false,
      dragging: false,
      touchZoom: false,
      boxZoom: false,
      doubleClickZoom: "center",
      scrollWheelZoom: "center",
      zoomSnap: 0,
      zoomAnimation: false,
      renderer: L.svg({ padding: 0.8 }),
      attributionControl: false,
      minZoom: 3,
      maxZoom: 20,
    }).setView(
      saved.length ? cellToLatLng(saved.at(-1)!) : previewCenter,
      saved.length ? 17 : 14,
    );
    map.current = m;
    const cleanup = gestures(
      m,
      () => {
        follow.current = false;
      },
      choose ? (p) => choose(latLngToCell(p.lat, p.lng, 11)) : undefined,
    );
    L.control.attribution({ prefix: false }).addTo(m);
    L.control.zoom({ position: "bottomleft" }).addTo(m);
    new StreetTiles("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxNativeZoom: 19,
      maxZoom: 20,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    })
      .on("tileerror", () => setOffline(true))
      .on("tileload", () => setOffline(false))
      .addTo(m);

    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(host.current!);
    return () => {
      cleanup();
      resize.disconnect();
      m.remove();
      painted.current.clear();
      routes.current = [];
      marker.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!;
    if (!target?.length) return;
    const area = L.featureGroup().addTo(m);
    for (const c of target) {
      const hit = covered?.includes(c);
      L.polygon(cellToBoundary(c), {
        interactive: false,
        color: hit ? "#b7ff00" : "#fff6bd",
        weight: 2,
        opacity: 0.85,
        dashArray: hit ? undefined : "5 4",
        fillOpacity: hit ? 0.36 : 0.06,
      }).addTo(area);
    }
    if (!point && follow.current)
      m.fitBounds(area.getBounds(), {
        padding: [36, 36],
        animate: false,
        maxZoom: 18,
      });
    return () => {
      area.remove();
    };
  }, [target?.join(), covered?.join()]);
  const wasApprox = useRef(false);
  useEffect(() => {
    if (active) follow.current = true;
  }, [active]);
  const zoomToFix = (f: Fix) => {
    const m = map.current!;
    const bounds = L.latLng(f.xy).toBounds(2 * f.accuracy);
    m.fitBounds(bounds, { maxZoom: 17, padding: [30, 30], animate: false });
  };
  useEffect(() => {
    if (!fix) return;
    const m = map.current!,
      color = fix.accuracy > maxAccuracy ? "#ffba59" : "#b7ff00";
    const ring = L.circle(fix.xy, {
      radius: fix.accuracy,
      color,
      fillOpacity: 0.15,
      weight: 2,
      dashArray: "5 5",
      interactive: false,
      className: "accuracy-ring",
    }).addTo(m);
    const pin = L.circleMarker(fix.xy, {
      radius: 5,
      color: "#fff",
      weight: 2,
      fillColor: color,
      fillOpacity: 1,
      interactive: false,
    }).addTo(m);
    if (follow.current) zoomToFix(fix);
    if (active) wasApprox.current = true;
    return () => {
      ring.remove();
      pin.remove();
    };
  }, [fix, active]);
  const stripes = useRef(
    new Map<string, { key: string; group: L.LayerGroup }>(),
  );
  useEffect(() => {
    const m = map.current!;
    const layers = stripes.current;
    for (const [cell, row] of layers)
      if (row.key !== fusion?.[cell]?.join()) {
        row.group.remove();
        layers.delete(cell);
      }
    for (const [cell, colors] of Object.entries(fusion || {})) {
      if (colors.length < 2 || layers.has(cell)) continue;
      const group = L.layerGroup().addTo(m),
        o = cellToLatLng(cell),
        edge = cellToBoundary(cell);
      edge.forEach((v, i) =>
        L.polygon([o, v, edge[(i + 1) % edge.length]], {
          interactive: false,
          stroke: false,
          fillColor: colors[i % colors.length],
          fillOpacity: 0.64,
          className: "fusion",
        }).addTo(group),
      );
      layers.set(cell, { key: colors.join(), group });
    }
  }, [fusion]);
  useEffect(() => {
    const m = map.current!;
    function paint(cell: string, live: boolean, i: number) {
      const existing = painted.current.get(cell);
      const tint = colors[cell] || "var(--tone)";
      if (existing) {
        if (existing.options.color !== tint) existing.setStyle({ color: tint });
        return;
      }

      const polygon = L.polygon(cellToBoundary(cell), {
        interactive: false,
        weight: 1.4,
        color: tint,
        fillOpacity: live ? 0.42 : 0.24,
        opacity: 0.78,
        className: live ? "capture" : "owned",
      }).addTo(m);
      painted.current.set(cell, polygon);
      if (live)
        (polygon.getElement() as SVGElement).style.animationDelay =
          Math.min(i * 65, 400) + "ms";
    }
    const visible = new Set([...saved, ...fresh, ...shared]);
    for (const [cell, layer] of painted.current)
      if (!visible.has(cell)) {
        layer.remove();
        painted.current.delete(cell);
      }
    if (
      follow.current &&
      !target?.length &&
      !point &&
      !painted.current.size &&
      visible.size
    )
      m.setView(cellToLatLng([...visible].at(-1)!), 17, { animate: false });
    shared.forEach((c, i) => paint(c, true, i));
    saved.forEach((c) => paint(c, false, 0));
    fresh
      .filter((c) => !painted.current.has(c))
      .forEach((c, i) => paint(c, true, i));
  }, [saved, fresh, shared, colors, point]);
  useEffect(() => {
    if (fix) marker.current?.setOpacity(0);
    else marker.current?.setOpacity(1);
    if (!point || fix) return;
    const m = map.current!;
    const first = !marker.current;
    if (first) {
      marker.current = L.marker(point, {
        interactive: false,
        icon: L.divIcon({
          className: "runner",
          html: "<i></i>",
          iconSize: [18, 18],
        }),
      }).addTo(m);
      if (follow.current) m.setView(point, 17, { animate: false });
    }
    if (wasApprox.current) {
      if (follow.current) m.setView(point, 17, { animate: false });
      wasApprox.current = false;
    }
    if (follow.current && !first)
      m.panInside(point, { padding: [85, 85], animate: false });
    const idx = segments.length - 1;
    const line = (routes.current[idx] ??= L.polyline([], {
      color: "var(--tone)",
      weight: 4,
      interactive: false,
      className: "trail",
    }).addTo(m));
    line.bringToFront();
    const path = segments[idx];
    const before = path.at(-2);
    if (!before || matchMedia("(prefers-reduced-motion:reduce)").matches) {
      marker.current!.setLatLng(point);
      line.setLatLngs(path);
      return;
    }
    const start = performance.now();
    let frame: number;
    function animate(now: number) {
      const r = Math.min(1, (now - start) / 650);
      const xy: Point = [
        before![0] + (point![0] - before![0]) * r,
        before![1] + (point![1] - before![1]) * r,
      ];
      marker.current!.setLatLng(xy);
      line.setLatLngs([...path.slice(0, -1), xy]);
      if (r < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [point, segments, fix]);
  return (
    <>
      <div
        className="street"
        ref={host}
        aria-label="Street map and captured territory"
      />
      {offline && (
        <span className="offline">
          Map tiles unavailable · check connection
        </span>
      )}
      {message && !active && (
        <span role="status" className="mapAccuracy">
          {message}
        </span>
      )}
      {!choose && (point || fix || !active) && (
        <button
          className="locate round"
          aria-label={active ? "Follow my location" : "Find my location"}
          onClick={() => {
            follow.current = true;
            if (!active) locate(true);
            else if (fix) zoomToFix(fix);
            else if (point) map.current!.setView(point, 17);
          }}
        >
          <LocateFixed size={19} />
        </button>
      )}
    </>
  );
}
