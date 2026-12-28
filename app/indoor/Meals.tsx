import { useState } from "react";
import { ArrowRight, Heart, RefreshCw, Settings2 } from "lucide-react";
import {
  foods,
  patterns,
  filters,
  learn,
  generate,
  choose,
  type Plan,
} from "./plan";

const labels = ["Breakfast", "Lunch", "Snack", "Dinner"];
export default function Meals({
  plan,
  week,
  gain,
  save,
  calendar,
  index,
}: {
  plan?: Plan;
  week: number;
  gain: boolean;
  save: (p: Plan) => void;
  calendar: React.ReactNode;
  index: number;
}) {
  const [editing, edit] = useState(!plan);
  const [draft, set] = useState<Plan>(
    plan || {
      pattern: 1,
      avoid: [],
      times: ["08:00", "13:00", "16:30", "20:00"],
      weights: {},
      week,
      menu: [],
    },
  );
  const [notice, say] = useState("");
  const valid = draft.times.every(
    (t, i) => t && (!i || t > draft.times[i - 1]),
  );
  if (editing || !plan)
    return (
      <>
        <small>MEAL COACH / 3 QUESTIONS</small>
        <h2>
          Eat on your clock<em>.</em>
        </h2>
        <p>
          Meal ideas for adults. For allergies, medical diets or unintentional
          weight changes, seek personalised advice. Check ingredients yourself.
        </p>
        <h3>01　How do you eat?</h3>
        <div className="chips">
          {patterns.map((label, i) => (
            <button
              key={i}
              aria-pressed={draft.pattern === i}
              onClick={() => set({ ...draft, pattern: i })}
            >
              {label}
            </button>
          ))}
        </div>
        <h3>02　Anything to skip?</h3>
        <div className="chips">
          {filters.map((label) => {
            const t = label.toLowerCase(),
              on = draft.avoid.includes(t);
            return (
              <button
                key={t}
                aria-pressed={on}
                onClick={() =>
                  set({
                    ...draft,
                    avoid: on
                      ? draft.avoid.filter((x) => x !== t)
                      : [...draft.avoid, t],
                  })
                }
              >
                {label}
              </button>
            );
          })}
        </div>
        <h3>03　When do you usually eat?</h3>
        <div className="times">
          {labels.map((l, i) => (
            <label key={l}>
              {l}
              <input
                type="time"
                value={draft.times[i]}
                onChange={(e) =>
                  set({
                    ...draft,
                    times: draft.times.map((t, j) =>
                      i === j ? e.target.value : t,
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
        {!valid && <p>Use four times in order from breakfast to dinner.</p>}
        <button
          className="primary"
          disabled={!valid}
          onClick={() => {
            save(
              generate({ ...draft, gain, weights: plan?.weights || {} }, week),
            );
            edit(false);
            say("");
            window.scrollTo(0, 0);
          }}
        >
          Build my week <ArrowRight />
        </button>
        {plan && (
          <button
            className="bare"
            onClick={() => {
              set(plan);
              edit(false);
            }}
          >
            Cancel
          </button>
        )}
      </>
    );
  const current =
    plan.week === week && plan.gain === gain
      ? plan
      : generate({ ...plan, gain }, week);
  return (
    <>
      <div className="line">
        <small>{patterns[current.pattern]} / Meal coach</small>
        <button
          aria-label="Edit meal preferences"
          className="round"
          onClick={() => {
            set(current);
            edit(true);
          }}
        >
          <Settings2 />
        </button>
      </div>
      <h2>
        Fuel your week<em>.</em>
      </h2>
      {calendar}
      <p>
        {gain
          ? "Try adding an extra portion of your snack between meals, or add seeds or olive oil to a dish for more energy."
          : "Include protein with each main meal and fill about half your plate with vegetables at lunch and dinner."}
      </p>
      {labels.map((l, j) => {
        const i = index * 4 + j,
          id = current.menu[i];
        function feedback(like: boolean) {
          const next = learn(current, id, like);
          const menu = [...current.menu];
          if (!like) menu[i] = choose(next, i, menu, id);
          save(generate({ ...next, menu }, week, 4 * (index + 1)));
          say(
            (like ? "Liked" : "Swapped") +
              " · " +
              (index < 6
                ? "Later days updated"
                : "Preference saved for next week"),
          );
        }
        return (
          <div className="line tile" key={l}>
            <div className="stretch">
              <small>
                {current.times[j]} / {l}
              </small>
              <div>{foods[id].name}</div>
              {(j === 1 || j === 3) && (
                <p>
                  {gain
                    ? "Add a side of " +
                      (j === 1 ? "rice" : "roasted sweet potato")
                    : "Pair with " +
                      (j === 1 ? "cucumber salad" : "steamed vegetables")}
                </p>
              )}
            </div>
            <button
              className="bare"
              aria-label={"Like " + l}
              disabled={current.weights["dish" + id] > 0}
              onClick={() => feedback(true)}
            >
              <Heart
                fill={
                  current.weights["dish" + id] > 0 ? "currentColor" : "none"
                }
              />
            </button>
            <button
              className="bare"
              aria-label={"Swap " + l}
              onClick={() => feedback(false)}
            >
              <RefreshCw />
            </button>
          </div>
        );
      })}
      <p role="status">
        <em>{notice}</em>
      </p>
      <p>
        The on-device recommendation model learns ingredient preferences from
        likes and swaps. It replans later days and keeps your filters. Check
        recipes for allergens.
      </p>
    </>
  );
}
