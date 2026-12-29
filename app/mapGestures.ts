import L from "leaflet";

// Leaflet 1.x requests only the unrotated viewport. Include the corners
// swept by a twist without changing fitBounds or the control positions.
export class StreetTiles extends L.TileLayer {
  _getTiledPixelBounds(center: L.LatLng) {
    const proto = L.TileLayer.prototype as L.TileLayer & {
      _getTiledPixelBounds(c: L.LatLng): L.Bounds;
    };
    const bounds = proto._getTiledPixelBounds.call(this, center);
    const size = bounds.getSize();
    const radius = Math.hypot(size.x, size.y) / 2;
    const half = L.point(radius, radius);
    return L.bounds(
      bounds.getCenter().subtract(half),
      bounds.getCenter().add(half),
    );
  }
}

export function gestures(
  map: L.Map,
  manual: () => void,
  pick?: (p: L.LatLng) => void,
) {
  const el = map.getContainer();
  const pane = map.getPane("mapPane")!;
  const frame = L.DomUtil.create("div", "bearing-frame", el);
  frame.appendChild(pane);
  const north = L.DomUtil.create("button", "north round", el);
  north.type = "button";
  north.setAttribute("aria-label", "Reset north");
  north.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1 6 12h12Z"/><path fill="#aaa" d="M12 23 6 12h12Z"/></svg>';
  let angle = 0;
  function rotate(a: number) {
    angle = a;
    frame.style.transform = "rotate(" + a + "rad)";
    north.hidden = Math.abs(Math.sin(a / 2)) < 0.001;
    north.firstElementChild!.setAttribute("style", frame.style.cssText);
  }
  north.onclick = () => rotate(0);
  rotate(0);
  const fingers = new Map<number, L.Point>();
  function position(e: PointerEvent) {
    return L.DomEvent.getMousePosition(e, el).subtract(
      map.getSize().divideBy(2),
    );
  }
  function measure() {
    const [a, b = a] = fingers.values();
    const d = b.subtract(a);
    return {
      mid: a.add(b).divideBy(2),
      span: Math.max(1, a.distanceTo(b)),
      direction: Math.atan2(d.y, d.x),
    };
  }
  function local(p: L.Point, a: number) {
    return L.point(
      p.x * Math.cos(a) + p.y * Math.sin(a),
      p.y * Math.cos(a) - p.x * Math.sin(a),
    );
  }
  let start: ReturnType<typeof measure>,
    bearing = 0,
    zoom = 0,
    anchor: L.LatLng;
  let moved = false,
    raf = 0;
  function base() {
    start = measure();
    bearing = angle;
    zoom = map.getZoom();
    anchor = map.unproject(
      map.project(map.getCenter()).add(local(start.mid, bearing)),
    );
  }
  function render() {
    raf = 0;
    const now = measure();
    const z = Math.min(
      map.getMaxZoom(),
      Math.max(map.getMinZoom(), zoom + Math.log2(now.span / start.span)),
    );
    const twist = now.direction - start.direction;
    const delta = Math.atan2(Math.sin(twist), Math.cos(twist));
    rotate(bearing + Math.sign(delta) * Math.max(0, Math.abs(delta) - 0.045));
    const pixel = map.project(anchor, z).subtract(local(now.mid, angle));
    map.setView(map.unproject(pixel, z), z, { animate: false });
  }
  function flush() {
    if (raf) {
      cancelAnimationFrame(raf);
      render();
    }
  }
  function down(e: PointerEvent) {
    if (
      e.button !== 0 ||
      fingers.size >= 2 ||
      (e.target as Element).closest(".leaflet-control,button")
    )
      return;
    flush();
    map.stop();
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, position(e));
    moved = fingers.size === 2;
    if (moved) manual();
    base();
  }
  function move(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    const p = position(e);
    if (!moved && start.mid.distanceTo(p) < 4) return;
    if (!moved) manual();
    moved = true;
    fingers.set(e.pointerId, p);
    if (!raf) raf = requestAnimationFrame(render);
  }
  function up(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    flush();
    fingers.delete(e.pointerId);
    if (fingers.size) base();
    else if (!moved && e.type === "pointerup") pick?.(anchor);
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  el.addEventListener("pointerdown", down, options);
  el.addEventListener("pointermove", move, options);
  for (const event of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    el.addEventListener(event, up, options);
  return () => {
    controller.abort();
    cancelAnimationFrame(raf);
    el.appendChild(pane);
    frame.remove();
    north.remove();
  };
}
