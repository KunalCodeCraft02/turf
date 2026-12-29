import Hype from "../Hype";
import { Waiting } from "../ActionLoader";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Dumbbell,
  Utensils,
  Medal,
  Check,
  Play,
  Flame,
  TrendingUp,
  Leaf,
} from "lucide-react";
import {
  moves,
  dayNumber,
  dayDate,
  routine,
  titles,
  tiers,
  countWeek,
  type Plan,
} from "./plan";
import Logout from "../Logout";
import Meals from "./Meals";
import "./gym.css";
const Model = dynamic(() => import("./Model"), {
  ssr: false,
  loading: () => <Waiting label="Loading demonstration" />,
});
import Storage from "./Storage";
export type Data = {
  goal?: number;
  startedGoals?: Record<number, number>;
  start: number;
  log: Record<number, number[]>;
  plan?: Plan;
};
const goals = ["Lose fat & build strength", "Gain weight & build muscle"];
const tabs = ["Week", "Learn", "Meals", "Progress"];
const quotes = [
  "One promise kept.",
  "You came back. That counts.",
  "Three days built a rhythm.",
  "You owned the whole week.",
];
function Badge({ score, week }: { score: number; week: number }) {
  const color = ["#667269", "#dbe5eb", "#ffcb55", "#85fff1", "#d8a4ff"][score];
  return (
    <div
      className="prize"
      style={{ "--foil": color } as React.CSSProperties}
      key={score}
    >
      <small>
        Week {week + 1} / {score} of 4
      </small>
      <h2>{quotes[score - 1] || "Your first mark awaits."}</h2>
      <svg viewBox="-88 -88 176 176" aria-hidden="true">
        <defs>
          <linearGradient id="metal" x2=".8" y2="1">
            <stop stopColor="white" />
            <stop offset=".36" stopColor={color} />
            <stop offset=".64" stopColor="#354041" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
        </defs>
        {Array.from({ length: 40 }, (_, i) => (
          <path
            key={i}
            d="M0 -71V-84"
            transform={"rotate(" + 9 * i + ")"}
            stroke={color}
            opacity={i % 2 ? 0.3 : 1}
          />
        ))}
        <path fill="url(#metal)" d="M0 -69L56 -39L61 26L0 71L-61 26L-56 -39Z" />
        <path fill="#0a0f0e" d="M0 -57L46 -32L50 21L0 58L-50 21L-46 -32Z" />
        <g fill="url(#metal)">
          {Array.from({ length: 4 + score }, (_, i) => (
            <path
              d="M0 -45L11 -11L0 0L-11 -11Z"
              transform={"rotate(" + (360 * i) / (4 + score) + ")"}
              key={i}
            />
          ))}
        </g>
        <circle r="9" fill={color} />
      </svg>
      <h2>{tiers[score - 1] || "Unranked"}</h2>
      <p>
        {score === 4
          ? "All four workouts complete"
          : "Next up · " + tiers[score]}
      </p>
    </div>
  );
}
export default function Indoor({
  user,
  age,
  name,
  exit,
}: {
  user: string;
  age: number | null;
  name: string;
  exit: () => void;
}) {
  return (
    <Storage key={user} user={user} exit={exit}>
      {(data, save, status) => (
        <Training
          age={age}
          data={data}
          save={save}
          status={
            <div className="line">
              {status}
              <Hype adult={(age ?? 0) >= 18} user={user} />
              <Logout user={user} name={name} indoor />
            </div>
          }
          exit={exit}
        />
      )}
    </Storage>
  );
}
function Training({
  age,
  data,
  save,
  status,
  exit,
}: {
  age: number | null;
  data: Data;
  save: (d: Data) => void;
  status: React.ReactNode;
  exit: () => void;
}) {
  const [today, time] = useState(dayNumber);
  const [selecting, select] = useState(data.goal === undefined);
  const [tab, show] = useState(0),
    [move, open] = useState(-1),
    [filter, choose] = useState("All");
  const [day, pick] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => time(dayNumber()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, move, selecting]);
  const { goal, start, log } = data,
    gain = goal === 1;
  const schedule = (first: number) =>
    routine(gain).map((list, i) =>
      data.startedGoals?.[first + i] === undefined
        ? list
        : routine(data.startedGoals[first + i] === 1)[i],
    );
  const week = Math.max(0, Math.floor((day - start) / 7)),
    base = start + 7 * week,
    index = Math.max(0, day - base);
  const current = Math.max(0, Math.floor((today - start) / 7));
  const days = schedule(base);
  const ids = days[index],
    done = log[day] || [],
    score = countWeek(base, days, log);
  function toggle(id: number) {
    if (day > today || !ids.includes(id)) return;
    save({
      ...data,
      startedGoals: {
        ...data.startedGoals,
        [day]: data.startedGoals?.[day] ?? goal!,
      },
      log: {
        ...log,
        [day]: done.includes(id) ? done.filter((n) => n !== id) : [...done, id],
      },
    });
  }
  const reps =
    (week === 0 ? "1 set" : "1–2 sets") +
    " × " +
    ((data.startedGoals?.[day] ?? goal) === 1 ? "8" : "8–10") +
    " reps";
  const calendar = (
    <>
      <div className="line period">
        <button
          className="bare"
          aria-label="Previous week"
          disabled={week === 0}
          onClick={() => pick(day - 7)}
        >
          <ChevronLeft />
        </button>
        <button className="bare" onClick={() => pick(today)}>
          Week {week + 1} · {dayDate(base)} – {dayDate(base + 6)}
        </button>
        <button
          className="bare"
          aria-label="Next week"
          disabled={week >= (tab === 2 ? current : current + 1)}
          onClick={() => pick(day + 7)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="dates" key={base}>
        {days.map((list, i) => {
          const n = base + i,
            date = new Date(n * 86400000),
            complete =
              list.length > 0 && list.every((id) => log[n]?.includes(id));
          return (
            <button
              key={n}
              style={{ animationDelay: 30 * i + "ms" }}
              aria-label={
                dayDate(n) + " " + titles[i] + (complete ? " complete" : "")
              }
              aria-current={today === n ? "date" : undefined}
              aria-pressed={day === n}
              onClick={() => pick(n)}
            >
              {date
                .toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })
                .slice(0, 2)}
              <b>{date.getUTCDate()}</b>
              {complete ? (
                <Check size={14} />
              ) : list.length ? (
                <span>•</span>
              ) : (
                <Leaf size={12} />
              )}
            </button>
          );
        })}
      </div>
    </>
  );
  function row(id: number) {
    const checked = done.includes(id);
    return (
      <div className="line tile" key={id}>
        <button className="bare stretch" onClick={() => open(id)}>
          <span className="watch">
            <Play size={16} fill="currentColor" />
          </span>
          <div>
            {moves[id][0]}
            <p>
              {moves[id][1]}
              {tab === 0 ? " · " + reps : ""}
            </p>
          </div>
        </button>
        {tab === 0 ? (
          <button
            role="checkbox"
            aria-label={moves[id][0] + " done"}
            aria-checked={checked}
            className="box"
            disabled={day > today}
            onClick={() => toggle(id)}
          >
            {checked && <Check size={18} />}
          </button>
        ) : (
          <ChevronRight size={16} />
        )}
      </div>
    );
  }
  useEffect(() => {
    const view = () => {
      open(-1);
      pick(dayNumber());
      show(0);
      select(goal === undefined);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hype-plan", view);
    return () => window.removeEventListener("hype-plan", view);
  }, [goal]);
  function back() {
    if (move >= 0) open(-1);
    else if (selecting && goal !== undefined) select(false);
    else exit();
  }
  return (
    <div className="gym">
      <header>
        <button aria-label="Back" className="round" onClick={back}>
          <ArrowLeft />
        </button>
        <b className="brand">
          <i />
          TURF<em>.</em>
        </b>
        {status}
      </header>
      <section className="gbody" key={tab + "-" + move + "-" + selecting}>
        {selecting ? (
          <>
            <small>Strength club / Beginner</small>
            <h1>
              Choose your
              <br />
              focus<em>.</em>
            </h1>
            <p>
              Four training days. Three recovery days. Start today with a pair
              of light dumbbells.
            </p>
            {goals.map((g, i) => (
              <button
                className="goal"
                key={i}
                onClick={() => {
                  save({
                    ...data,
                    goal: i,
                    start: goal === undefined ? today : start,
                  });
                  select(false);
                  show(0);
                  pick(today);
                }}
              >
                {i ? <TrendingUp /> : <Flame />}
                <div>
                  {g}
                  <p>
                    {i
                      ? "Extra pulling work and energy-rich meals"
                      : "Strength practice and balanced plates"}
                  </p>
                </div>
                <ArrowUpRight />
              </button>
            ))}
            <p>
              For adults starting strength training.{" "}
              {goal !== undefined &&
                "Switching updates meals and unstarted workouts. Started workouts keep their original plan."}{" "}
              Progress, badges and meals save to your TURF profile. Keep your
              browser cookie to retain access.
            </p>
          </>
        ) : move >= 0 ? (
          <>
            <small>Form lab / Dumbbells</small>
            <h2>
              {moves[move][0]}
              <em>.</em>
            </h2>
            <Model id={move} />
            {tab === 0 && day <= today && (
              <button
                className="primary"
                onClick={() => {
                  toggle(move);
                  open(-1);
                }}
              >
                {done.includes(move)
                  ? "Undo completion"
                  : "Mark done · " + reps}
                <Check />
              </button>
            )}
            <p>
              Practice without weights first. Stop if you feel pain. Ask a
              trainer to check your form.
            </p>
          </>
        ) : tab === 0 ? (
          <>
            <div className="line">
              <small>{goals[goal!]}</small>
              <button className="bare" onClick={() => select(true)}>
                Change
              </button>
            </div>
            {calendar}
            <div className="focus" key={day}>
              <small>
                {day === today ? "Today · " : ""}Day {day - start + 1} /{" "}
                {dayDate(day)}
              </small>
              <h2>
                {titles[index]}
                <em>.</em>
              </h2>
              <p>
                {ids.length
                  ? ids.every((id) => done.includes(id))
                    ? "Session complete · " + tiers[score - 1]
                    : ids.length + " exercises · " + reps
                  : "Rest or take an easy walk."}
              </p>
              <div className="meter">
                {[0, 1, 2, 3].map((i) => (
                  <i
                    key={i}
                    style={{
                      background: i < score ? "var(--lime)" : undefined,
                    }}
                  />
                ))}
              </div>
              <small>{score} / 4 sessions this week</small>
            </div>
            {ids.length > 0 && (
              <>
                <h3>{day > today ? "Preview" : "Your workout"}</h3>
                {ids.map(row)}
                <p>
                  {week
                    ? "Add a second set only if the first feels comfortable."
                    : "Warm up with easy movement. Practice without weights before lifting."}{" "}
                  Rest between sets as needed. Stop if you feel pain.
                </p>
              </>
            )}
            {score > 0 && (
              <button className="primary" onClick={() => show(3)}>
                See my {tiers[score - 1]} card <Medal />
              </button>
            )}
          </>
        ) : tab === 1 ? (
          <>
            <small>Form lab / {moves.length} dumbbell moves</small>
            <h2>
              Learn the lift<em>.</em>
            </h2>
            <p>
              Choose a move to see its main muscle group in red. Rotate the
              model for another angle.
            </p>
            <div className="chips">
              {["All", ...new Set(moves.map((m) => m[1]))].map((f) => (
                <button
                  aria-pressed={filter === f}
                  key={f}
                  onClick={() => choose(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {moves.map((m, i) =>
              filter === "All" || m[1] === filter ? row(i) : null,
            )}
          </>
        ) : tab === 2 ? (
          <Meals
            age={age}
            plan={data.plan}
            week={week}
            gain={gain}
            save={(plan) => save({ ...data, plan })}
            calendar={calendar}
            index={index}
          />
        ) : (
          <>
            <small>Progress / Weekly collection</small>
            {calendar}
            <Badge score={score} week={week} />
            <p>
              Earn Silver, Gold, Platinum and Celestial after 1, 2, 3 and 4 full
              workouts. Recovery days are yours.
            </p>
            <h3>Training history</h3>
            {Array.from({ length: current + 1 }, (_, i) => current - i).map(
              (w) => {
                const n = countWeek(
                  start + 7 * w,
                  schedule(start + 7 * w),
                  log,
                );
                return (
                  <button
                    className="tile"
                    key={w}
                    onClick={() => {
                      pick(start + w * 7);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Week {w + 1}
                    <em>{tiers[n - 1] || "—"}</em>
                    {n}/4
                  </button>
                );
              },
            )}
            <p>Weekly badges are saved with your workouts.</p>
          </>
        )}
      </section>
      {!selecting && move < 0 && (
        <nav aria-label="Indoor">
          {[CalendarDays, Dumbbell, Utensils, Medal].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                show(i);
                open(-1);
                pick(today);
                window.scrollTo(0, 0);
              }}
            >
              <Icon size={21} />
              {tabs[i]}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
