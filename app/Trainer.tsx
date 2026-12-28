"use client";
import { useEffect, useRef } from "react";
import * as T from "three";

const V = T.Vector3,
  lime = 0xb7ff00,
  ink = 0x121912;
// Heel to toe sections: distance, half width, sole rocker, upper height.
const profile = [
  [-1.78, 0.02, 0.07, 0.08],
  [-1.73, 0.23, 0.05, 0.47],
  [-1.6, 0.39, 0.03, 0.95],
  [-1.4, 0.46, 0.01, 1.06],
  [-1.08, 0.48, 0, 0.96],
  [-0.8, 0.466, 0.02, 0.89],
  [-0.56, 0.45, 0.045, 1.03],
  [-0.33, 0.445, 0.053, 1.14],
  [0.05, 0.47, 0.028, 0.88],
  [0.42, 0.54, 0, 0.61],
  [0.8, 0.58, 0, 0.46],
  [1.12, 0.564, 0.02, 0.393],
  [1.43, 0.47, 0.09, 0.32],
  [1.64, 0.32, 0.2, 0.21],
  [1.74, 0.17, 0.29, 0.12],
  [1.78, 0.01, 0.34, 0.025],
];
function section(x: number) {
  const i = Math.max(
    0,
    profile.findLastIndex((k) => k[0] <= x),
  );
  const a = profile[i],
    b = profile[i + 1] || a;
  return a.map((v, j) =>
    T.MathUtils.lerp(v, b[j], (x - a[0]) / (b[0] - a[0] || 1)),
  );
}
function surface(x: number, t: number) {
  const [, w, r, h] = section(x);
  return new V(
    x,
    r + h * Math.sin((t * Math.PI) / 2),
    w * Math.cos((t * Math.PI) / 2) ** 0.78,
  );
}
function knit() {
  const c = document.createElement("canvas");
  c.width = 1536;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#baff04";
  g.fillRect(0, 0, 1536, 512);
  for (let j = 0; j < 512; j += 9)
    for (let i = 0; i < 1536; i += 10) {
      g.fillStyle =
        "rgba(31,54,5," + (0.29 + 0.15 * Math.cos(i * 0.045 + j * 0.04)) + ")";
      g.fillRect(i + (j % 2) * 5, j, 4, 6);
    }
  g.fillStyle = "#152016";
  const panel = new Path2D(
    "M0 0H310 Q355 255 675 359 L610 512H0Z M1200 512 Q1450 415 1470 0 H1536V512Z",
  );
  g.fill(panel);
  g.strokeStyle = "#536452";
  g.lineWidth = 4;
  for (let i = 0; i < 11; i++) {
    g.beginPath();
    g.moveTo(0, 70 + i * 30);
    g.quadraticCurveTo(230, 140 + i * 28, 290 + i * 22, 510);
    g.stroke();
  }
  g.save();
  g.setTransform(1, 0, -0.4, 1, 170, 0);
  g.fillStyle = "#c0ff00";
  g.font = "italic 1000 82px Arial";
  g.fillText("TURF.", 45, 383);
  g.restore();
  g.fillStyle = "#131b12";
  for (let i = 0; i < 3; i++) {
    const x = 530 + i * 99;
    g.beginPath();
    g.moveTo(x, 461);
    g.lineTo(x + 230, 190 - i * 23);
    g.lineTo(x + 301, 190 - i * 23);
    g.lineTo(x + 65, 461);
    g.fill();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function trainer() {
  const root = new T.Group(),
    map = knit();
  function mesh(geo: T.BufferGeometry, color: number, texture?: T.Texture) {
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.65,
        side: T.DoubleSide,
        map: texture || null,
      }),
    );
    root.add(m);
    return m;
  }
  function grid(
    fn: (x: number, t: number) => T.Vector3,
    color: number,
    texture?: T.Texture,
    reverse = false,
  ) {
    const geo = new T.PlaneGeometry(1, 1, 120, 32),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = geo.attributes.uv.getX(i),
        t = geo.attributes.uv.getY(i);
      const v = fn((u - 0.5) * 3.56, t);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    if (reverse) {
      const idx = geo.index!;
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i);
        idx.setX(i, idx.getX(i + 1));
        idx.setX(i + 1, a);
      }
    }
    geo.computeVertexNormals();
    return mesh(geo, color, texture);
  }
  function cord(
    points: T.Vector3[],
    radius: number,
    color: number,
    loop = false,
  ) {
    mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points, loop),
        48,
        radius,
        8,
        loop,
      ),
      color,
    );
  }
  for (const side of [1, -1]) {
    grid(
      (x, t) => {
        const v = surface(x, t);
        v.z *= side;
        return v;
      },
      0xffffff,
      map,
      side < 0,
    );
    for (const [a, b, col] of [
      [0, 0.06, ink],
      [0.06, 0.27, 0xe7f3dc],
      [0.27, 0.32, ink],
    ]) {
      grid(
        (x, t) => {
          const [, w, r] = section(x),
            d = b - (b - a) * t;
          return new V(
            x,
            r - d * (1 - 0.15 * x),
            side * w * (1.015 + 0.09 * Math.sin(d * 10)),
          );
        },
        col,
        undefined,
        side < 0,
      );
    }
    for (const d of [0.11, 0.15, 0.19, 0.23]) {
      cord(
        Array.from({ length: 32 }, (_, i) => {
          const x = -1.74 + (i * 3.48) / 31,
            [, w, r] = section(x);
          return new V(
            x,
            r - d * (1 - 0.15 * x),
            side * w * (1.015 + 0.09 * Math.sin(d * 10)),
          );
        }),
        0.009,
        0xa7b996,
      );
    }
    const rail = Array.from({ length: 10 }, (_, i) => {
      const v = surface(-0.45 + i * 0.108, 0.58);
      v.z *= side;
      return v;
    });
    cord(rail, 0.036, ink);
  }
  grid((x, t) => {
    const [, w, r] = section(x);
    return new V(x, r - 0.32 * (1 - 0.15 * x), (2 * t - 1) * w);
  }, ink);
  for (let i = 0; i < 17; i++) {
    const x = -1.6 + i * 0.2,
      [, w, r] = section(x);
    const tread = mesh(
      new T.BoxGeometry(0.155, 0.065, w * 1.76),
      i % 4 === 1 ? lime : ink,
    );
    tread.position.set(x, r - 0.325 * (1 - 0.15 * x), 0);
    tread.rotation.z = Math.atan(
      (section(x + 0.08)[2] - section(x - 0.08)[2]) / 0.16,
    );
  }
  const collar = mesh(new T.SphereGeometry(1, 40, 20), 0x070c08);
  collar.scale.set(0.54, 0.127, 0.34);
  collar.position.set(-1.07, 0.946, 0);
  collar.rotation.z = -0.075;
  cord(
    Array.from({ length: 40 }, (_, i) => {
      const a = (Math.PI * i) / 20;
      return new V(
        -1.07 + 0.516 * Math.cos(a),
        1.022 - 0.048 * Math.cos(a),
        0.33 * Math.sin(a),
      );
    }),
    0.073,
    ink,
    true,
  );
  cord(
    [
      new V(-1.62, 0.78, 0.11),
      new V(-1.72, 1.18, 0.07),
      new V(-1.73, 1.2, -0.08),
      new V(-1.62, 0.78, -0.11),
    ],
    0.035,
    lime,
  );
  for (let i = 0; i < 5; i++)
    for (const sign of [1, -1]) {
      const pts = Array.from({ length: 17 }, (_, j) => {
        const u = j / 16,
          x = -0.42 + 0.17 * i + 0.16 * u;
        const v = surface(x, 1 - 0.4 * Math.abs(2 * u - 1));
        v.z *= sign * Math.sign(2 * u - 1);
        v.y += sign === 1 ? 0.064 : 0.025;
        return v;
      });
      cord(pts, 0.026, ink);
    }
  return { root, map };
}
export default function Trainer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!,
      gl = el.getContext("webgl2", { alpha: true, antialias: true });
    if (!gl) {
      const c = el.getContext("2d");
      if (c) {
        c.fillStyle = "#b7ff00";
        c.fill(
          new Path2D(
            "M92 153 Q169 210 240 152 L306 124 Q452 269 650 297 Q735 317 707 388 H88Z",
          ),
        );
        c.fillStyle = "#efffe3";
        c.fillRect(86, 398, 620, 39);
        c.fillStyle = "#101810";
        c.font = "italic bold 78px Arial";
        c.fillText("TURF.", 140, 335);
      }
      return;
    }
    const renderer = new T.WebGLRenderer({
      canvas: el,
      context: gl,
      alpha: true,
      antialias: true,
    });
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-2.12, 2.12, 1.537, -1.537, 0.1, 20);
    cam.position.set(0, 0, 6);
    const { root, map } = trainer(),
      pivot = new T.Group();
    root.position.y = -0.39;
    pivot.add(root);
    const key = new T.DirectionalLight(0xffffff, 2.2),
      rim = new T.DirectionalLight(0xcaff70, 2.8);
    key.position.set(3, 5, 4);
    rim.position.set(-2, 2, -5);
    scene.add(pivot, key, rim, new T.HemisphereLight(0xffffff, 0x88967c, 1.45));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0,
      last = -100;
    function draw(ms: number) {
      if (!reduced) frame = requestAnimationFrame(draw);
      if (ms - last < 33 || document.hidden) return;
      last = ms;
      const t = ms * 0.001;
      pivot.rotation.set(
        0.32 + 0.11 * Math.sin(t),
        -0.38 + 0.33 * Math.sin(t * 0.75),
        -0.255 + 0.052 * Math.sin(t * 1.4),
        "ZYX",
      );
      pivot.position.y = 0.075 * Math.sin(t * 1.65);
      renderer.render(scene, cam);
    }
    draw(0);
    return () => {
      cancelAnimationFrame(frame);
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      map.dispose();
      renderer.dispose();
    };
  }, []);
  return <canvas ref={ref} width={800} height={580} aria-hidden />;
}
