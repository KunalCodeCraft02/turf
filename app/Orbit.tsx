"use client";
import { useEffect, useRef } from "react";

// Project a knotted tube as depth-sorted, shaded cross sections.
export default function Orbit() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    let id = 0,
      last = -100;
    const draw = (ms: number) => {
      if (!reduced) id = requestAnimationFrame(draw);
      if (ms - last < 39 || document.hidden) return;
      last = ms;
      const t = ms * 0.00055;
      ctx.clearRect(0, 0, 800, 580);
      function point(u: number) {
        const r = 158 + 75 * Math.cos(3 * u + t);
        const x = r * Math.cos(2 * u),
          y = r * Math.sin(2 * u),
          z = 108 * Math.sin(3 * u + t);
        return {
          x: 400 + 1.29 * x + 0.22 * y,
          y: 290 + y * 0.79 - 0.69 * z - 0.22 * x,
          z: z * 0.79 + 0.69 * y,
        };
      }
      const parts = Array.from({ length: 192 }, (_, i) => {
        const u = (i * Math.PI) / 96,
          p = point(u),
          q = point(u + 0.004);
        return {
          ...p,
          a: Math.atan2(q.y - p.y, q.x - p.x),
          tilt:
            Math.abs(q.z - p.z) / Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z),
          u,
        };
      });
      for (const p of parts.sort((a, b) => a.z - b.z)) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        const radius = 63 + p.z * 0.055;
        ctx.scale(0.085 + 0.91 * p.tilt, 1);
        const gr = ctx.createLinearGradient(0, -radius, 0, radius);
        const light = 0.35 + 0.18 * Math.sin(p.a + t);
        gr.addColorStop(0, "#efffc7");
        gr.addColorStop(0.09, "#90bf04");
        gr.addColorStop(light, "#eaff99");
        gr.addColorStop(light + 0.12, "#b7ff00");
        gr.addColorStop(0.84, "#294000");
        gr.addColorStop(1, "#8abe02");
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.fillStyle = "rgba(1,9,0," + Math.max(0, 0.26 - p.z * 0.002) + ")";
        ctx.fill();
        ctx.strokeStyle = "#0b1405a8";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    };
    draw(0);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} width="800" height="580" aria-hidden />;
}
