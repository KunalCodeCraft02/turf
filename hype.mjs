import { routine, titles, countWeek } from "./app/indoor/plan.ts";
export const hypeSchema = `
CREATE TABLE IF NOT EXISTS hype_settings(player TEXT PRIMARY KEY REFERENCES players(id),voice TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hype_cards(player TEXT REFERENCES players(id),day TEXT,kind TEXT,at INTEGER,voice TEXT,fact TEXT,caption TEXT,liked INTEGER DEFAULT 0,PRIMARY KEY(player,day,kind));
`;
const voices = [
  "Off",
  "Bestie",
  "Meme Lord",
  "Discipline",
  "Desi Bro",
  "Savage",
];
export function moment(data, today, meters, hour, preferred = 18) {
  const idx = data ? (today - data.start) % 7 : -1;
  if (idx >= 0) {
    const base = today - idx;
    const days = routine(data.goal === 1).map(
      (_, i) => routine((data.startedGoals?.[base + i] ?? data.goal) === 1)[i],
    );
    const done = (i) => days[i].every((id) => data.log[base + i]?.includes(id));
    const score = countWeek(base, days, data.log);
    if (days[idx].length && done(idx))
      return {
        kind: "gym",
        fact: titles[idx] + " complete · " + score + "/4 sessions this week",
      };
    if (meters > 0)
      return {
        kind: "outdoor",
        fact: Math.round(meters) + " m recorded outdoors today",
      };
    if (!days[idx].length || data.log[today]?.length) return;
    if (idx === 1 && !data.log[today - 1]?.length && hour >= 10)
      return { kind: "legs", fact: "Yesterday’s leg day has no check-ins" };
    if (hour >= preferred)
      return {
        kind: "plan",
        fact:
          titles[idx] +
          " on today’s calendar · " +
          score +
          "/4 sessions logged",
      };
  } else if (meters > 0)
    return {
      kind: "outdoor",
      fact: Math.round(meters) + " m recorded outdoors today",
    };
}
const lines = {
  Bestie: [
    "You showed up. That deserves a little victory dance.",
    "Your calendar is here whenever you’re ready. No catch-up needed.",
  ],
  Discipline: [
    "Session logged. Take a moment to enjoy the win.",
    "Check the plan. Choose what works for you today.",
  ],
  "Meme Lord": [
    "Main character energy. Roll the credits.",
    "POV: your workout calendar just sent a friend request.",
  ],
  "Desi Bro": [
    "Aaj toh fitness ka scene set hai, boss!",
    "Bhai, calendar ne attendance maangi hai.",
  ],
  Savage: [
    "Plot twist. The workout actually happened.",
    "Your workout is still in the group chat waiting for a reply.",
  ],
};
function fallback(voice, kind) {
  if (kind === "legs" && voice === "Desi Bro")
    return "Inspector Chingam ka naya case: leg day ki attendance kidhar gayi?";
  if (kind === "legs" && voice === "Savage")
    return "Inspector Chingam is on the case. Leg day left no witnesses.";
  return lines[voice][Number(kind === "legs" || kind === "plan")];
}
const hourAt = (t) => new Date(t + 19800000).getUTCHours();
export async function hype({ get, run, all, check }, p, b, now, day) {
  const id = p.id,
    adult = p.age >= 18;
  if (b.voice !== undefined) {
    check(
      voices.includes(b.voice) &&
        (adult || ["Bestie", "Off"].includes(b.voice)),
    );
    await run("INSERT OR REPLACE INTO hype_settings VALUES(?,?)", id, b.voice);
  }
  if (b.like !== undefined) {
    check(Number.isSafeInteger(b.like));
    await run(
      "UPDATE hype_cards SET liked=1 WHERE player=? AND at=?",
      id,
      b.like,
    );
  }
  const voice =
    (await get("SELECT voice FROM hype_settings WHERE player=?", id))?.voice ??
    "Off";
  const cards = await all(
    "SELECT day,kind,at,voice,caption,fact,liked FROM hype_cards WHERE player=? ORDER BY at DESC LIMIT 12",
    id,
  );
  const result = { voice, cards };
  const hour = hourAt(now);
  if (!b.check || voice === "Off" || hour < 8 || hour >= 21) return result;
  const recent = cards.filter((c) => c.day === day);
  if (recent.length >= 2 || now - (cards[0]?.at ?? 0) < 3600000) return result;
  const progress = await get(
    "SELECT progress FROM indoor_profiles WHERE player=?",
    id,
  );
  const { meters } = await get(
    "SELECT SUM(meters) meters FROM workouts WHERE player=? AND day=?",
    id,
    day,
  );
  const likes = cards.filter((c) => c.liked);
  const preferred = likes.length
    ? Math.min(
        19,
        Math.max(
          10,
          Math.round(
            likes.reduce((n, c) => n + hourAt(c.at), 0) / likes.length,
          ),
        ),
      )
    : 18;
  let event = moment(
    progress && JSON.parse(progress.progress),
    Date.parse(day) / 86400000,
    meters,
    hour,
    preferred,
  );
  if (
    event?.kind === "gym" &&
    meters > 0 &&
    recent.some((c) => c.kind === "gym")
  )
    event = moment(null, 0, meters, hour);
  if (
    !event ||
    recent.some(
      (c) =>
        c.kind === event.kind ||
        (["legs", "plan"].includes(c.kind) &&
          ["legs", "plan"].includes(event.kind)),
    )
  )
    return result;
  const { kind, fact } = event;
  let caption = fallback(voice, kind);
  const alternatives = [
    "Your progress has entered the chat.",
    "A little calendar cameo. Your pace, your call.",
    "Small steps get their own highlight reel.",
    "Your fitness diary waves hello.",
  ];
  if (cards.slice(0, 3).some((c) => c.caption === caption))
    caption = alternatives.find(
      (s) => !cards.slice(0, 3).some((c) => c.caption === s),
    );
  await run(
    "INSERT INTO hype_cards(player,day,kind,at,voice,fact,caption) VALUES(?,?,?,?,?,?,?)",
    id,
    day,
    kind,
    now,
    voice,
    fact,
    caption,
  );
  await run(
    "DELETE FROM hype_cards WHERE player=? AND at<?",
    id,
    now - 30 * 86400000,
  );
  return {
    voice,
    cards: [
      { ...event, voice, day, caption, at: now, liked: 0 },
      ...cards.slice(0, 11),
    ],
    fresh: true,
    generate: adult && !(kind === "legs" && caption.includes("Chingam")),
    owner: id,
  };
}
// The reservation above commits before contacting Groq. No identity, GPS or meals leave TURF.
export async function renderHype(result, save) {
  const { owner, generate, ...out } = result;
  if (!generate || !process.env.GROQ_API_KEY) return out;
  const [card, ...prior] = out.cards;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(9000),
      headers: {
        Authorization: "Bearer " + process.env.GROQ_API_KEY.trim(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        reasoning_effort: "low",
        max_completion_tokens: 700,
        messages: [
          {
            role: "system",
            content:
              "Write ONE original TURF fitness meme caption under 105 characters, plain text. Bestie is warm, Discipline is direct, Desi Bro is playful Hinglish, Savage gently roasts the calendar only, Meme Lord uses internet humour. Celebrate logged wins. Missing logs never mean failure. No insults, profanity, body or appearance comments, pressure, medical advice, numbers, invented facts, links or exercise instructions. Avoid previous lines.",
          },
          {
            role: "user",
            content: JSON.stringify({
              voice: card.voice,
              event:
                card.kind === "outdoor"
                  ? "Outdoor activity recorded"
                  : card.fact.split(" · ")[0],
              avoid: prior.slice(0, 4).map((c) => c.caption),
            }),
          },
        ],
      }),
    });
    if (!res.ok) return out;
    const text = (await res.json()).choices[0].message.content.trim();
    if (
      text.length < 8 ||
      text.length > 110 ||
      /https?|www\.|[<>\n\d]|\b(fat|skinny|weak|lazy|loser|body|weight|calories|ugly|shame|chicken legs|stick legs|punish|failure|idiot)\b/i.test(
        text,
      ) ||
      prior.some((c) => c.caption === text)
    )
      return out;
    await save(
      "UPDATE hype_cards SET caption=? WHERE player=? AND at=?",
      text,
      owner,
      card.at,
    );
    card.caption = text;
  } catch {
    /* Keep the reserved offline caption on provider failure. */
  }
  return out;
}
