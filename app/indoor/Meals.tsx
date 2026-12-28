import { request } from "../network";
import { useState, useEffect, useRef } from "react";
import { ArrowRight, Heart, RefreshCw, Settings2 } from "lucide-react";
import {
  foods,
  dayNutrition,
  patterns,
  filters,
  learn,
  generate,
  choose,
  type Plan,
} from "./plan";

const labels = ["Breakfast", "Lunch", "Snack", "Dinner"];
export default function Meals({
  age,
  plan,
  week,
  gain,
  save,
  calendar,
  index,
}: {
  age: number | null;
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
  const [busy, wait] = useState(false);
  const [adult, confirm] = useState(age != null && age >= 18);
  const [error, fail] = useState("");
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  if (age != null && age < 18)
    return (
      <>
        <small>Meal coach</small>
        <h2>Meal planning</h2>
        <p>
          This weight-focused planner is designed for adults. For personalised
          meal advice, talk with a parent or guardian and a qualified dietitian.
        </p>
      </>
    );
  async function build(ai: boolean) {
    if (!valid || !adult || busy) return;
    const base = generate(
      { ...draft, gain, weights: plan?.weights || {} },
      week,
    );
    fail("");
    wait(true);
    window.scrollTo(0, 0);
    try {
      const result = ai
        ? await request("mealPlan", { plan: base, adult })
        : null;
      if (!active.current) return;
      save(ai ? { ...base, menu: result.menu, source: "groq" } : base);
      edit(false);
      say("");
      window.scrollTo(0, 0);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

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
        <fieldset
          disabled={busy}
          style={{ padding: 0, border: 0, margin: 0, minWidth: 0 }}
        >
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
          {age == null && (
            <button
              className="tile"
              aria-pressed={adult}
              onClick={() => confirm(!adult)}
            >
              {adult ? "✓ " : ""}I’m 18 or older
            </button>
          )}
          <p>
            Groq receives your goal, meal times, food filters and dish
            preferences. Your name, age and location stay private.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button
            className="primary"
            disabled={!valid || !adult || busy}
            onClick={() => build(true)}
          >
            {busy ? "Planning seven days…" : "Build with Groq"}
            <ArrowRight />
          </button>
          <button
            className="bare"
            disabled={!valid || !adult || busy}
            onClick={() => build(false)}
          >
            Build locally instead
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
        </fieldset>
      </>
    );
  const current =
    plan.week === week && plan.gain === gain
      ? plan
      : generate({ ...plan, gain }, week);
  const nutrition = dayNutrition(current, index);
  return (
    <>
      <div className="line">
        <small>{patterns[current.pattern]} / Meal coach</small>
        <button
          aria-label="Edit meal preferences"
          className="round"
          onClick={() => {
            fail("");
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
      <small>
        {current.source === "groq"
          ? "Groq · AI plan"
          : current.source === "mixed"
            ? "Groq · Updated locally"
            : "Local plan"}
      </small>
      {calendar}
      <section
        className="fuel-total"
        aria-label="Estimated daily nutrition"
        key={index}
      >
        <small>Day {index + 1} / Estimated total</small>
        <div className="fuel-values">
          <div>
            <strong>{nutrition.kcal.toLocaleString("en-IN")}</strong> kcal
          </div>
          <div>
            <strong>{nutrition.protein}</strong> g protein
          </div>
        </div>
        <p>4 meals · Includes sides</p>
      </section>
      <div className="line">
        <h3>Your meals</h3>
        <button
          className="bare"
          onClick={() => {
            fail("");
            set(current);
            edit(true);
            window.scrollTo(0, 0);
          }}
        >
          Rebuild this week <RefreshCw size={16} />
        </button>
      </div>
      {labels.map((l, j) => {
        const i = index * 4 + j,
          id = current.menu[i],
          meal = nutrition.meals[j];
        function feedback(like: boolean) {
          const next = learn(current, id, like);
          const menu = [...current.menu];
          if (!like) menu[i] = choose(next, i, menu, id);
          const updated = generate({ ...next, menu }, week, 4 * (index + 1));
          save({
            ...updated,
            source:
              current.source === "groq" || current.source === "mixed"
                ? "mixed"
                : "local",
          });
          say(
            (like ? "Liked" : "Swapped") +
              " · " +
              (index < 6
                ? "Later days updated"
                : "Preference saved for next week"),
          );
        }
        return (
          <article className="tile fuel-card" key={l}>
            <div className="line">
              <small>
                {current.times[j]} / {l}
              </small>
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
            <div className="dish">{foods[id].name}</div>
            {meal.side && (
              <p>
                + {meal.side.grams} g {meal.side.name}
              </p>
            )}
            <div className="fuel-details">
              <span>{meal.grams} g serving</span>
              <b>≈ {meal.kcal} kcal</b>
              <b>{meal.protein} g protein</b>
            </div>
          </article>
        );
      })}
      <p>
        Estimates assume one prepared serving per dish. Ingredients, oil and
        portion sizes change the numbers. These totals are not personal intake
        targets.
      </p>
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
