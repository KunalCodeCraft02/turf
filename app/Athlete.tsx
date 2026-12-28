"use client";
import { useEffect, useRef } from "react";
import { MathUtils, Vector3 as V, Quaternion } from "three";

const { sin, cos, PI } = Math;
const up = new V(0, 1, 0);
const add = (p: V, x: number, y: number, z = 0) =>
  new V(p.x + x, p.y + y, p.z + z);
const mix = (a: V, b: V, t: number) => a.clone().lerp(b, t);
// Solve knees and elbows in the plane of each limb.
function joint(a: V, b: V, length: number, sign: number) {
  const d = b.clone().sub(a);
  return mix(a, b, 0.5).add(
    new V(d.y, -d.x, 0)
      .normalize()
      .multiplyScalar(
        sign * Math.sqrt(Math.max(0, length * length - d.lengthSq() / 4)),
      ),
  );
}
function cloud() {
  let seed = 52;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  return Array.from({ length: 10500 }, () => {
    const u = rand() * 2 - 1,
      phi = rand() * 2 * PI,
      r = Math.sqrt(1 - u * u) * (0.66 + 0.34 * rand());
    return {
      v: new V(r * cos(phi), u, r * sin(phi)),
      phase: rand() * PI * 2,
      size: rand(),
      drift: rand(),
    };
  });
}
function logo() {
  const el = document.createElement("canvas");
  el.width = 600;
  el.height = 200;
  const c = el.getContext("2d")!;
  c.fillStyle = "white";
  c.transform(1, 0, -0.14, 1, 28, 0);
  c.font = "164px Anton, sans-serif";
  c.textBaseline = "middle";
  c.fillText("TURF.", 180, 106, 407);
  for (let i = 0; i < 3; i++) c.fillRect(21 + i * 48, 37, 32, 125);
  const data = c.getImageData(0, 0, 600, 200).data,
    points: number[] = [];
  for (let i = 3; i < data.length; i += 4)
    if (data[i] > 125) points.push((i - 3) / 4);
  return points;
}
export default function Athlete({ sport }: { sport?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext("2d")!,
      dots = cloud();
    const compact = !!el.closest(".hero");
    const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    let word = logo();
    document.fonts.ready.then(() => {
      word = logo();
    });
    const colors = ["#486b09", "#7cb60b", "#adf300", "#d6ff51", "#f6ffce"];
    let frame = 0,
      last = -100,
      start = performance.now(),
      visible = false;
    const vec = new V(),
      rotation = new Quaternion();
    function draw(now: number) {
      if (!visible || document.hidden) return;
      if (!reduced) frame = requestAnimationFrame(draw);
      if (now - last < (compact ? 48 : 32)) return;
      last = now;
      const t = reduced ? 0 : (now - start) / 1000,
        cycle = t % 12;
      const mode =
        sport === undefined ? Math.floor(cycle / 3) : sport === 2 ? 2 : 0;
      const lift = mode === 1,
        bike = mode === 2,
        walk = sport === 0;
      const phase = cycle % 3,
        fade =
          sport !== undefined || reduced
            ? 0
            : MathUtils.smoothstep(0.59 - Math.min(phase, 3 - phase), 0, 0.59);
      const angle = lift ? 1.15 + 0.2 * sin(t) : 0.39 + 0.17 * sin(t * 1.65);
      const zoom = bike ? 1.92 : lift ? 2.03 : 2.32;
      ctx.clearRect(0, 0, 800, 580);
      const glow = ctx.createRadialGradient(400, 276, 5, 400, 276, 285);
      glow.addColorStop(0, "#94ec001c");
      glow.addColorStop(1, "#8bff0000");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 800, 580);
      let idx = 0;
      function dot(x: number, y: number, z: number, bright = 0) {
        const n = dots[idx++ % dots.length];
        const scatter = fade * (40 + n.drift * 325);
        const X = 400 + x * (1 - fade) + cos(n.phase + t) * scatter,
          Y = 290 + y * (1 - fade) + sin(n.phase + t) * scatter * 0.82;
        const size = (compact ? 2.9 : 2.05) + n.size * 2.25;
        ctx.fillStyle =
          colors[
            Math.max(
              0,
              Math.min(
                4,
                Math.floor(1.55 + z * 0.031 + n.size * 1.6 + bright - fade),
              ),
            )
          ];
        ctx.fillRect(X, Y, size, size);
      }
      function project(x: number, y: number, z: number, b = 0) {
        dot(
          (x * cos(angle) - z * sin(angle)) * zoom,
          (y - (x * sin(angle) + z * cos(angle)) * 0.085) * zoom,
          (z * cos(angle) + x * sin(angle)) * zoom,
          b,
        );
      }
      function bone(
        a: V,
        b: V,
        width: number,
        depth: number,
        count: number,
        light = 0,
      ) {
        const mid = mix(a, b, 0.5),
          dir = b.clone().sub(a),
          len = dir.length() * 0.58;
        rotation.setFromUnitVectors(up, dir.normalize());
        for (let i = 0; i < count; i++) {
          const q = dots[idx % dots.length].v;
          vec
            .set(q.x * width, q.y * len, q.z * depth)
            .applyQuaternion(rotation)
            .add(mid);
          project(vec.x, vec.y, vec.z, light);
        }
      }
      function ball(p: V, r: number, n: number, b = 0) {
        bone(add(p, 0, -r), add(p, 0, r), r, r, n, b);
      }
      function line(a: V, b: V) {
        bone(a, b, 1.3, 1.3, 125);
      }
      if (mode === 3) {
        for (let i = 0; i < 5300; i++) {
          const n = dots[i],
            v = word[Math.floor(n.drift * word.length)];
          dot(
            ((v % 600) - 300) * 1.04,
            (Math.floor(v / 600) - 100) * 1.04,
            15 * sin(n.phase + t),
          );
        }
      } else {
        const k = t * (walk ? 5 : bike ? 7 : 9),
          press = (1 - cos(t * 3.5)) * 0.5;
        const tilt = lift ? 0 : bike ? 0.93 : walk ? 0.085 : 0.31;
        const hip = new V(
          bike ? -25 : lift ? 0 : -8,
          lift ? 13 : bike ? -14 : 6 + 4 * cos(2 * k),
          0,
        );
        const chest = add(hip, 65 * sin(tilt), -65 * cos(tilt));
        const head = add(chest, 6 + 9 * sin(tilt), -27);
        bone(hip, mix(hip, chest, 0.62), 13, 17, 590);
        bone(mix(hip, chest, 0.31), add(chest, 0, -6), 17, 26, 1180);
        bone(add(hip, 0, -11), add(hip, 0, 12), 17, 19, 430, -1);
        bone(chest, head, 8, 8, 180);
        bone(add(head, -2, -14), add(head, 2, 14), 13, 12, 670);
        bone(add(head, 12, -2), add(head, 15, 4), 3, 4, 48);
        if (bike) {
          const rear = new V(-82, 61),
            front = new V(86, 61),
            hub = new V(-1, 61),
            bar = new V(81, -40);
          for (const wheel of [rear, front]) {
            for (let i = 0; i < 550; i++) {
              const f = (i * 2 * PI) / 550,
                r = 46 + dots[i].v.x * 2;
              project(wheel.x + r * cos(f), wheel.y + r * sin(f), 0);
            }
            for (let j = 0; j < 9; j++) {
              const f = k * 0.45 + (j * PI * 2) / 9;
              for (let i = 0; i < 18; i++)
                project(
                  wheel.x + i * 2.5 * cos(f),
                  wheel.y + i * 2.5 * sin(f),
                  0,
                  -1,
                );
            }
          }
          const seat = add(hip, 0, 14),
            fork = new V(69, -14);
          for (const [a, b] of [
            [rear, hub],
            [rear, seat],
            [seat, hub],
            [hub, fork],
            [fork, front],
            [fork, bar],
            [seat, fork],
          ])
            line(a, b);
        }
        for (const s of [-1, 1]) {
          const f = k + (s < 0 ? PI : 0),
            root = add(hip, 0, 0, s * 10);
          const foot = lift
            ? new V(0, 101, s * 24)
            : bike
              ? new V(-1 + 26 * cos(f), 53 + 26 * sin(f), s * 10)
              : new V(
                  (walk ? 30 : 58) * cos(f) - 10,
                  91 -
                    (walk ? 16 : 54) * Math.max(0, -sin(f)) -
                    9 * cos(f) ** 2,
                  s * 10,
                );
          const knee = joint(root, foot, 47, 1);
          bone(root, knee, 11, 10, 525);
          bone(root, mix(root, knee, 0.46), 12, 11, 195, -1.55);
          ball(knee, 7, 82);
          bone(knee, foot, 6, 6, 260);
          bone(knee, mix(knee, foot, 0.65), 8, 7.5, 165);
          bone(add(foot, -5, 1), add(foot, 17, 6), 5.6, 6, 175, 1);
          const shoulder = add(chest, 0, 0, 23 * s);
          ball(shoulder, 9, 155);
          let elbow: V, hand: V;
          if (lift) {
            const theta = 1.85 - 1.7 * press;
            elbow = add(shoulder, 4, -31 * cos(theta), s * 31 * sin(theta));
            hand = add(elbow, 0, -30);
            const a = add(hand, -15, 0),
              b = add(hand, 15, 0);
            line(a, b);
            for (const end of [a, b])
              bone(add(end, -5, 0), add(end, 5, 0), 11, 11, 220, 1);
          } else if (bike) {
            hand = new V(81, -40, s * 18);
            elbow = joint(shoulder, hand, 32, -1);
          } else {
            const swing = (walk ? 0.48 : 1.04) * cos(f);
            elbow = add(shoulder, -32 * sin(swing), 32 * cos(swing));
            hand = add(
              elbow,
              31 * cos(swing + (walk ? 0.86 : 0)),
              31 * sin(swing + (walk ? 0.86 : 0)),
            );
          }
          bone(shoulder, elbow, 7.8, 7.2, 240);
          bone(elbow, hand, 5.8, 5.6, 185);
          ball(hand, 5.7, 80, 1);
        }
      }
      for (let i = 0; i < 180; i++) {
        const n = dots[i],
          a = n.phase + t * 0.4,
          r = 90 + n.drift * 227;
        ctx.fillStyle = i % 8 ? "#aaff0044" : "#ccff74";
        ctx.fillRect(400 + r * cos(a), 290 + r * 0.65 * sin(a), 2, 2);
      }
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = -100;
      draw(performance.now());
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, [sport]);
  return <canvas width="800" height="580" aria-hidden ref={ref} />;
}
