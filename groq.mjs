import { options, patterns, foods } from "./app/indoor/plan.ts";
import { validatePlan } from "./indoor.mjs";

const slots = ["breakfast", "lunch", "snack", "dinner"];
const days = Array.from({ length: 7 }, (_, i) => "day" + (i + 1));
const object = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const unavailable = () =>
  Object.assign(
    new Error(
      "Groq couldn’t build a valid week. Try again or use the local planner.",
    ),
    { status: 503 },
  );

// Only a validated catalog selection is sent to the provider. Never forward raw request bodies.
export async function prepareMeals({ get, run, check }, player, body, now) {
  check(
    player.age == null ? body.adult === true : player.age >= 18,
    "This meal planner is for adults.",
    403,
  );
  const p = body.plan;
  validatePlan(p, check);
  check(typeof p.gain === "boolean");
  check(
    process.env.GROQ_API_KEY?.trim(),
    "Groq isn’t configured yet. You can build a local plan.",
    503,
  );
  const last = await get(
    "SELECT at FROM meal_requests WHERE player=?",
    player.id,
  );
  check(
    !last || now - last.at >= 15000,
    "Wait 15 seconds before generating another plan.",
    429,
  );
  await run(
    "INSERT OR REPLACE INTO meal_requests(player,at) VALUES(?,?)",
    player.id,
    now,
  );
  return {
    pattern: p.pattern,
    avoid: p.avoid,
    times: p.times,
    gain: p.gain,
    weights: p.weights,
  };
}

// Run after the database transaction commits so network latency never locks other workouts.
export async function buildMeals(p) {
  const eligible = slots.map((_, i) => options(p, i));
  const ids = eligible.map((list) => list.map((f) => String(f.id)));
  const day = object(
    Object.fromEntries(
      slots.map((s, i) => [s, { type: "string", enum: ids[i] }]),
    ),
  );
  const schema = object(Object.fromEntries(days.map((d) => [d, day])));
  const available = [...new Set(eligible.flat())];
  const input = {
    goal: p.gain
      ? "gradual weight gain with strength training"
      : "balanced meals for fat loss and strength training",
    pattern: patterns[p.pattern],
    avoid: p.avoid,
    schedule: Object.fromEntries(slots.map((s, i) => [s, p.times[i]])),
    dishes: available.map((f) => ({
      id: String(f.id),
      dish: f.name,
      preference: Math.sign(
        ["dish" + f.id, ...f.tags].reduce((n, k) => n + (p.weights[k] ?? 0), 0),
      ),
    })),
  };
  // A transient service failure or invalid week gets one retry within the original timeout.
  const signal = AbortSignal.timeout(25000);
  for (let attempt = 0; attempt < 2; attempt++) {
    let retryable = true;
    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + process.env.GROQ_API_KEY.trim(),
            "Content-Type": "application/json",
          },
          signal,
          redirect: "error",
          body: JSON.stringify({
            model: "openai/gpt-oss-20b",
            reasoning_effort: "low",
            max_completion_tokens: 3000,
            messages: [
              {
                role: "system",
                content:
                  "Create seven days of Indian meal ideas for an adult. Select only the permitted dish IDs for each slot. Vary grains, vegetables and protein sources. Prefer positive preferences over negative ones. Keep lunch and dinner different every day. Avoid repeating the same breakfast or primary meals on consecutive days. Respect the schedule and goal. Return only the requested JSON.",
              },
              { role: "user", content: JSON.stringify(input) },
            ],
            response_format: {
              type: "json_schema",
              json_schema: { name: "turf_week", strict: true, schema },
            },
          }),
        },
      );
      if (!response.ok) {
        retryable = response.status >= 500;
        if (response.status === 429)
          throw Object.assign(
            new Error("Groq is busy. Try again later or build locally."),
            { status: 429 },
          );
        throw unavailable();
      }
      const result = JSON.parse(
        (await response.json()).choices[0].message.content,
      );
      const menu = days.flatMap((d) =>
        slots.map((s, i) => {
          const id = result[d]?.[s];
          if (!ids[i].includes(id)) throw unavailable();
          return Number(id);
        }),
      );
      for (let i = 0; i < 28; i += 4)
        if (menu[i + 1] === menu[i + 3]) throw unavailable();
      return { menu };
    } catch (error) {
      if (!retryable) throw error;
      if (attempt || signal.aborted) throw unavailable();
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
}
