import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { Pause, Play, Rotate3D } from "lucide-react";
import { moves } from "./plan";

const V = T.Vector3,
  up = new V(0, 1, 0);
const silver = 0xb7c1bf,
  red = 0xff253c,
  black = 0x28332f,
  lime = 0xb7ff00;
export default function Model({ id }: { id: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [play, setPlay] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [slow, setSlow] = useState(false);
  const [turn, rotate] = useState(0);
  const [phase, step] = useState(0);
  const progress = useRef(0);
  useEffect(() => {
    const el = canvas.current!,
      scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    const gl = el.getContext("webgl2", { alpha: true, antialias: true });
    const renderer = gl
      ? new T.WebGLRenderer({
          canvas: el,
          context: gl,
          alpha: true,
          antialias: true,
        })
      : null;
    const ctx = renderer ? null : el.getContext("2d");
    const sun = new T.DirectionalLight(0xffffff, 2.35),
      rim = new T.DirectionalLight(0xcbffa5, 2.4);
    sun.position.set(2, 4, 3);
    rim.position.set(-3, 2, -4);
    scene.add(new T.HemisphereLight(0xffffff, 0x778888, 1.6), sun, rim);
    const ball = new T.SphereGeometry(1, 24, 16),
      rod = new T.CylinderGeometry(1, 1, 1, 24);
    const parts: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
    let n = 0;
    const floor = id === 2;
    function segment(
      a: T.Vector3,
      b: T.Vector3,
      r: number,
      color = silver,
      straight = false,
      depth = r,
    ) {
      let mesh = parts[n++];
      if (!mesh) {
        mesh = new T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>(
          straight ? rod : ball,
          new T.MeshStandardMaterial({ roughness: 0.57, metalness: 0.18 }),
        );
        parts.push(mesh);
        scene.add(mesh);
      }
      mesh.material.color.setHex(color);
      mesh.position.lerpVectors(a, b, 0.5);
      mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      mesh.scale.set(r, a.distanceTo(b) * (straight ? 1 : 0.58), depth);
    }
    const offset = (v: T.Vector3, x = 0, y = 0, z = 0) =>
      v.clone().add(new V(x, y, z));
    function pose(t: number) {
      n = 0;
      const squat = id === 0 || id === 5,
        hinge = id === 4 || id === 6 || id === 9;
      const lift = id === 1 ? 0.085 * t : 0;
      const shin = squat ? 0.49 * t : hinge ? 0.16 : 0,
        thigh = squat ? 1.17 * t : hinge ? 0.23 + 0.36 * (id === 4 ? t : 1) : 0;
      const angle = floor
        ? -Math.PI / 2
        : squat
          ? 0.43 * t
          : hinge
            ? 1.02 * (id === 4 ? t : 1)
            : 0;
      const ky = 0.105 + lift + 0.43 * Math.cos(shin),
        kz = 0.43 * Math.sin(shin);
      const hip = floor
        ? new V(0, 0.135, 0.12)
        : new V(0, ky + 0.43 * Math.cos(thigh), kz - 0.43 * Math.sin(thigh));
      const body = (x: number, y: number, z = 0) =>
        offset(
          hip,
          x,
          y * Math.cos(angle) - z * Math.sin(angle),
          z * Math.cos(angle) + y * Math.sin(angle),
        );
      segment(body(0, 0.01), body(0, 0.36), 0.148, silver, false, 0.108);
      segment(body(0, 0.21), body(0, 0.56), 0.211, silver, false, 0.123);
      segment(body(0, -0.095), body(0, 0.105), 0.17, black, false, 0.127);
      segment(body(0, 0.5), body(0, 0.69), 0.067);
      segment(
        body(0, 0.623, 0.02),
        body(0, 0.85, 0.02),
        0.099,
        silver,
        false,
        0.108,
      );
      segment(
        body(0, 0.728, 0.108),
        body(0, 0.757, 0.108),
        0.06,
        black,
        false,
        0.022,
      );
      for (const s of [-1, 1]) {
        const h = body(s * 0.092, 0),
          k = floor
            ? new V(s * 0.125, 0.46, 0.4)
            : new V(s * (id === 5 ? 0.235 : 0.13), ky, kz);
        const ankle = floor
          ? new V(s * 0.13, 0.095, 0.63)
          : new V(s * (id === 5 ? 0.245 : 0.14), 0.105 + lift, 0);
        segment(h, h.clone().lerp(k, 0.43), 0.098, black);
        segment(h.clone().lerp(k, 0.29), k, 0.083, id === 0 ? red : silver);
        segment(k, ankle, 0.057);
        segment(
          offset(k, 0, -0.03, -0.03),
          offset(ankle, 0, 0.095, -0.02),
          0.056,
          id === 1 ? red : silver,
        );
        if (id === 4)
          segment(
            offset(h.clone().lerp(k, 0.31), 0, 0, -0.062),
            offset(k, 0, 0.04, -0.042),
            0.056,
            red,
          );
        segment(
          body(0.081 * s, 0.012, -0.071),
          body(0.081 * s, -0.106, -0.068),
          0.08,
          id === 5 ? red : black,
        );
        segment(
          offset(ankle, 0, -0.035, -0.055),
          offset(ankle, 0, -0.05 - lift, 0.15),
          0.059,
          black,
        );
        segment(
          body(0.09 * s, 0.37, 0.083),
          body(0.09 * s, 0.53, 0.08),
          0.097,
          id === 2 ? red : silver,
          false,
          0.047,
        );
        segment(
          body(0.097 * s, 0.24, -0.074),
          body(0.114 * s, 0.535, -0.083),
          0.083,
          id === 6 || id === 9 ? red : silver,
          false,
          0.046,
        );
        const shoulder = body(s * 0.211, 0.49);
        const spread = id === 3 || id === 9 ? 1.52 * t : 0,
          front = id === 8 ? 1.54 * t : 0;
        const elbow = floor
          ? offset(
              shoulder,
              s * 0.196 * Math.cos(-0.24 + 1.81 * t),
              0.29 * Math.sin(-0.24 + 1.81 * t),
              0.214 * Math.cos(-0.24 + 1.81 * t),
            )
          : id === 6
            ? offset(
                shoulder,
                s * 0.04,
                -0.287 * Math.cos(t * 1.5),
                -0.287 * Math.sin(t * 1.5),
              )
            : offset(
                shoulder,
                s * (0.019 + 0.276 * Math.sin(spread)),
                -0.29 * Math.cos(spread) * Math.cos(front),
                0.29 * Math.sin(front) + 0.03 * Math.sin(spread),
              );
        const bend =
          id === 4
            ? 0.61 - 0.84 * t
            : id === 8
              ? front + 0.43 * (1 - t)
              : id === 7
                ? 2.36 * t
                : front + 0.095;
        const hand = floor
          ? offset(elbow, 0, 0.285, 0)
          : id === 6
            ? offset(elbow, 0, -0.28, 0.025)
            : offset(
                elbow,
                s *
                  (0.27 * Math.sin(spread) +
                    (id === 5 ? -0.122 : id === 4 || id === 8 ? -0.104 : 0)),
                -0.28 * Math.cos(bend) * Math.cos(spread),
                0.28 * Math.sin(bend) + 0.028,
              );
        segment(shoulder, elbow, 0.063, id === 7 ? red : silver);
        segment(
          shoulder.clone().lerp(elbow, -0.19),
          shoulder.clone().lerp(elbow, 0.33),
          0.077,
          id === 3 || id === 8 ? red : silver,
        );
        segment(elbow, hand, 0.047);
        segment(offset(hand, 0, -0.049), offset(hand, 0, 0.049), 0.045);
        const end = (l: number) =>
          floor || id === 4 || id === 8
            ? offset(hand, l)
            : offset(hand, 0, 0, l);
        segment(end(-0.117), end(0.117), 0.018, black, true);
        for (const sign of [-1, 1]) {
          segment(end(sign * 0.065), end(sign * 0.125), 0.074, black, true);
          segment(end(sign * 0.126), end(sign * 0.131), 0.044, lime, true);
        }
      }
    }
    let frame = 0,
      last = performance.now();
    function draw(now: number) {
      if (play)
        progress.current =
          (progress.current + Math.min(80, now - last) / (slow ? 8000 : 4000)) %
          1;
      last = now;
      const t = (1 - Math.cos(progress.current * 2 * Math.PI)) / 2;
      step(t > 0.5 ? 1 : 0);
      pose(t);
      const a =
        (floor ? 1.25 : [1, 4, 5, 6, 9].includes(id) ? 2.43 : 0.56) +
        (turn * Math.PI) / 2;
      const cy = floor ? 0.44 : id === 6 || id === 9 ? 0.76 : 0.89;
      cam.position.set(Math.sin(a) * 4, cy + 0.78, Math.cos(a) * 4);
      cam.lookAt(0, cy, 0);
      cam.updateMatrixWorld();
      if (renderer) renderer.render(scene, cam);
      else if (ctx) {
        const project = (v: T.Vector3) => v.project(cam);
        const w = el.width,
          h = el.height;
        ctx.clearRect(0, 0, w, h);
        ctx.lineCap = "round";
        for (const m of [...parts].sort(
          (a, b) =>
            project(b.position.clone()).z - project(a.position.clone()).z,
        )) {
          const v = up
            .clone()
            .applyQuaternion(m.quaternion)
            .multiplyScalar(m.scale.y * 0.7);
          const p = project(m.position.clone().sub(v)),
            q = project(m.position.clone().add(v));
          ctx.strokeStyle = "#" + m.material.color.getHexString();
          ctx.lineWidth = (m.scale.x * h) / cam.top;
          ctx.beginPath();
          ctx.moveTo(((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2);
          ctx.lineTo(((1 + q.x) * w) / 2, ((1 - q.y) * h) / 2);
          ctx.stroke();
        }
      }
      if (play) frame = requestAnimationFrame(draw);
    }
    function resize() {
      const w = el.clientWidth,
        h = el.clientHeight;
      cam.top = Math.max(floor ? 0.84 : 1.04, ((floor ? 1.12 : 1) * h) / w);
      cam.bottom = -cam.top;
      cam.right = (cam.top * w) / h;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      if (renderer) {
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(w, h, false);
      } else {
        el.width = w * 2;
        el.height = h * 2;
      }
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    const obs = new ResizeObserver(resize);
    obs.observe(el);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
      parts.forEach((m) => m.material.dispose());
      ball.dispose();
      rod.dispose();
      renderer?.dispose();
    };
  }, [id, play, slow, turn]);
  return (
    <>
      <div className="studio">
        <canvas ref={canvas} aria-label={moves[id][0] + " demonstration"} />
        <small>0{phase + 1} / 02</small>
        <div className="toolbar">
          <button
            onClick={() => setPlay(!play)}
            aria-label={play ? "Pause" : "Play"}
          >
            {play ? <Pause /> : <Play />}
          </button>
          <button onClick={() => setSlow(!slow)}>{slow ? "0.5×" : "1×"}</button>
          <button aria-label="Rotate view" onClick={() => rotate(turn + 1)}>
            <Rotate3D />
          </button>
        </div>
      </div>
      <h3 className="muscle">● {moves[id][1]}</h3>
      <p>{moves[id][2]}</p>
      {moves[id].slice(3).map((cue, i) => (
        <p className={phase === i ? "lit" : ""} key={cue}>
          <em>0{i + 1} </em>
          {cue}
        </p>
      ))}
    </>
  );
}
