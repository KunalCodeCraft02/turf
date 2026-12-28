import { loading } from "./actionLoading";
import { useEffect, useState, useRef } from "react";
import { Download, RotateCcw, Share2 } from "lucide-react";
import type { Point } from "./tracking";

export type Summary = {
  id?: string;
  meters: number;
  seconds: number;
  sport: number;
  blocks: number;
  day: string;
};
export function remember(id: string, segments: Point[][]) {
  // Keep a simplified relative sketch, never the GPS origin or timestamps.
  const [lat, lng] = segments[0][0],
    scale = Math.cos((lat * Math.PI) / 180);
  const paths = segments.map((path) =>
    path.map(([y, x]) => [(x - lng) * scale, lat - y]),
  );
  const flat = paths.flat(),
    xs = flat.map((p) => p[0]),
    ys = flat.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const k = Math.min(760 / (w || 0.00000001), 390 / (h || 0.00000001));
  const sketch = paths.map((path) =>
    path.map(([a, b]) => [
      Math.round(500 + (a - x - w / 2) * k),
      Math.round(490 + (b - y - h / 2) * k),
    ]),
  );
  localStorage.setItem("sketch:" + id, JSON.stringify(sketch));
}
export function Replay({ item }: { item: Summary }) {
  const ref = useRef<HTMLCanvasElement>(null),
    [play, start] = useState(0),
    [status, set] = useState("");
  const [paths] = useState<Point[][]>(() =>
    JSON.parse(localStorage.getItem("sketch:" + item.id) || "[]"),
  );
  const [show, toggle] = useState(true);
  const sport = ["WALK", "RUN", "CYCLE"][item.sport];
  const finishFrame = useRef(() => {});
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!,
      duration = matchMedia("(prefers-reduced-motion:reduce)").matches
        ? 1
        : 2600;
    let raf = 0,
      from = 0;
    const points = paths.flat().length;
    function draw(now: number) {
      if (!from) from = now;
      const t = Math.min(1, (now - from) / duration);

      const lime = "#b7ff00";
      g.fillStyle = "#0d140f";
      g.fillRect(0, 0, 1000, 1100);
      const glow = g.createRadialGradient(480, 490, 10, 480, 490, 530);
      glow.addColorStop(0, "#203817");
      glow.addColorStop(1, "#0d140f");
      g.fillStyle = glow;
      g.fillRect(0, 170, 1000, 600);
      g.fillStyle = "#ffffff23";
      for (let i = 40; i < 990; i += 32)
        for (let j = 202; j < 750; j += 32) g.fillRect(i, j, 3, 3);
      function text(
        v: string,
        x: number,
        y: number,
        size: number,
        c = "#f4f7f2",
        font = "Anton",
      ) {
        g.fillStyle = c;
        g.font = size + "px " + font + ",sans-serif";
        g.fillText(v, x, y);
      }
      text("/// TURF.", 55, 110, 68, lime);
      text(sport + "    /    " + item.day, 530, 105, 32);
      if (show && points) {
        let left = Math.max(1, Math.ceil(t * points)),
          head = paths[0][0];
        g.lineCap = "round";
        g.lineJoin = "round";
        for (const line of paths) {
          g.beginPath();
          line.forEach((p) => g.lineTo(...p));
          g.strokeStyle = "#ffffff22";
          g.lineWidth = 10;
          g.stroke();
          if (left > 0) {
            g.beginPath();
            for (const p of line.slice(0, left)) {
              head = p;
              g.lineTo(...p);
            }
            g.strokeStyle = lime;
            g.shadowColor = lime;
            g.shadowBlur = 18;
            g.stroke();
            g.shadowBlur = 0;
            left -= line.length;
          }
        }
        g.beginPath();
        g.arc(...head, 17, 0, Math.PI * 2);
        g.fillStyle = "white";
        g.fill();
      } else {
        text("+" + item.blocks, 65, 605, 330, lime);
        text("BLOCKS CLAIMED", 70, 710, 64);
      }
      text((item.meters / 1000).toFixed(2), 55, 956, 145);
      text("KILOMETRES", 60, 1035, 33, lime);
      text(
        Math.floor(item.seconds / 60) +
          ":" +
          String(item.seconds % 60).padStart(2, "0"),
        490,
        950,
        86,
      );
      text("MIN : SEC", 490, 1035, 33, lime);
      text("+" + item.blocks, 775, 950, 86);
      text("BLOCKS", 775, 1035, 33, lime);
      if (t < 1 && show && points) raf = requestAnimationFrame(draw);
    }
    finishFrame.current = () => {
      cancelAnimationFrame(raf);
      from = 1;
      draw(1 + duration);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [play, show, paths, item.id]);
  function share(save: boolean) {
    finishFrame.current();
    if (save && !window.TurfGPS) {
      const a = document.createElement("a");
      a.href = ref.current!.toDataURL("image/png");
      a.download = "TURF-" + item.day + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      set("PNG saved for sharing.");
      return;
    }
    if (window.TurfGPS?.savePng) {
      window.TurfGPS.savePng(
        ref.current!.toDataURL("image/png").split(",")[1],
        save,
      );
      return;
    }
    const done = loading("Preparing your card", 150);
    ref.current!.toBlob(async (blob) => {
      done();
      if (!blob) return;
      const file = new File([blob], "TURF-" + item.day + ".png", {
        type: "image/png",
      });
      if (!save && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      set("PNG saved for sharing.");
    });
  }
  return (
    <section className="replay">
      <canvas
        width={1000}
        height={1100}
        ref={ref}
        aria-label={sport + " activity card"}
      />
      {paths.length > 0 && (
        <div className="sports">
          <button
            onClick={() => {
              toggle(true);
              start(play + 1);
              set("");
            }}
          >
            <RotateCcw size={16} />
            Replay
          </button>
          <button onClick={() => toggle(!show)}>
            {show ? "Hide route" : "Show route"}
          </button>
        </div>
      )}
      <div className="controls">
        <button className="primary" onClick={() => share(false)}>
          Share card
          <Share2 size={18} />
        </button>
        <button
          className="round"
          aria-label="Save PNG"
          onClick={() => share(true)}
        >
          <Download />
        </button>
      </div>
      {status && <p>{status}</p>}
    </section>
  );
}
