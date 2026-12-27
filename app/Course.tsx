const route = [
  [5, 8],
  [5, 7],
  [6, 7],
  [7, 7],
  [8, 7],
  [8, 6],
  [9, 6],
  [9, 5],
  [9, 4],
  [8, 4],
  [8, 3],
  [7, 3],
  [6, 3],
  [5, 3],
  [4, 3],
  [4, 4],
  [3, 4],
  [3, 5],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 6],
  [6, 5],
  [7, 5],
];
export const length = route.length;
const xy = ([x, y]: number[]) => [x * 28 + 14, y * 26 + 13];
export default function Course({
  count,
  team,
}: {
  count: number;
  team: boolean;
}) {
  const [x, y] = xy(route[Math.max(count - 1, 0)]);
  return (
    <svg
      className="course"
      viewBox="0 0 392 286"
      role="img"
      aria-label={count + " of 24 demo blocks explored"}
    >
      <defs>
        <pattern
          id="street"
          width="40"
          height="54"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-26)"
        >
          <rect
            width="40"
            height="54"
            fill="#181c1e"
            stroke="#040506"
            strokeWidth="4"
          />
          <path
            d="M0 29H40M22 0V29M13 29V54"
            stroke="#0b0d0e"
            strokeWidth="2"
          />
        </pattern>
        <pattern
          id="cross"
          width="28"
          height="26"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 5V0H5" stroke="#ffffff55" fill="none" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#street)" />
      <path
        d="M-10 84Q80 22 170 58T410 12"
        fill="none"
        stroke="#060e17"
        strokeWidth="25"
      />
      <path
        d="M-5 235L103 184L244 182L403 92M57 -20L130 118L280 300M325 -5L267 172L330 300M0 107L392 270"
        stroke="#36393a"
        fill="none"
        strokeWidth="5"
      />
      <rect width="100%" height="100%" fill="url(#cross)" />
      <g fontSize="9" fontWeight="700" letterSpacing="2" fill="#adb2b2">
        <text x="33" y="131">
          WEST
        </text>
        <text x="178" y="40">
          RIVERSIDE
        </text>
        <text x="282" y="228">
          EAST END
        </text>
      </g>
      {team &&
        route
          .slice(8, 14)
          .map(([a, b]) => (
            <rect
              key={a + "-" + b}
              x={a * 28}
              y={b * 26}
              width="27"
              height="25"
              fill="#b8a0ff99"
            />
          ))}
      {route.slice(0, count).map(([a, b]) => (
        <rect
          className="cell"
          key={a + "-" + b}
          x={a * 28}
          y={b * 26}
          width="27"
          height="25"
          fill="var(--tone)"
          opacity=".53"
        />
      ))}
      <polyline
        points={route.slice(0, count).map(xy).join(" ")}
        fill="none"
        stroke="var(--tone)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <g
        style={{
          transform: "translate(" + x + "px," + y + "px)",
          transition: "transform .45s",
        }}
      >
        <circle className="pulse" r="16" fill="var(--tone)" />
        <circle r="7" fill="var(--tone)" stroke="white" strokeWidth="3" />
      </g>
    </svg>
  );
}
