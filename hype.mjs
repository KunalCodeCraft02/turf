import { routine, titles, countWeek } from "./app/indoor/plan.ts";
import { examples } from "./app/hypeExamples.ts";
export const hypeSchema = `
CREATE TABLE IF NOT EXISTS hype_settings(player TEXT PRIMARY KEY REFERENCES players(id),voice TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hype_cards(player TEXT REFERENCES players(id),day TEXT,kind TEXT,at INTEGER,voice TEXT,fact TEXT,caption TEXT,liked INTEGER DEFAULT 0,PRIMARY KEY(player,day,kind));
CREATE TABLE IF NOT EXISTS hype_social(player TEXT,day TEXT,kind TEXT,room TEXT,rival TEXT,blocks INTEGER,PRIMARY KEY(player,day,kind));
`;
const voices = ["Off", ...Object.keys(examples)];
// Only new, verified claims can cause a social event. Solo rivals must share a group.
export async function captureNews(run, room, id, day, blocks) {
  if (!blocks || room.mode === 2) return;
  if (room.mode === 1) {
    await run(
      `INSERT OR REPLACE INTO hype_social
 SELECT m.player,?,'territory',m.room,?,? FROM members m JOIN hype_settings h ON h.player=m.player
 WHERE m.room=? AND m.player<>? AND h.voice<>'Off'`,
      day,
      id,
      blocks,
      room.id,
      id,
    );
  } else {
    await run(
      `WITH scores AS (SELECT room,count(*) n FROM claims WHERE month=? GROUP BY room)
 INSERT OR REPLACE INTO hype_social
 SELECT DISTINCT f.player,?,'rank',f.player,?,0 FROM members me
 JOIN members f ON me.room=f.room AND f.player<>me.player
 JOIN hype_settings h ON h.player=f.player AND h.voice<>'Off'
 JOIN scores mine ON mine.room=me.player JOIN scores theirs ON theirs.room=f.player
 WHERE me.player=? AND mine.n-?<=theirs.n AND mine.n>theirs.n`,
      day.slice(0, 7),
      day,
      id,
      id,
      blocks,
    );
  }
  await run("DELETE FROM hype_social WHERE day<?", day);
}
export function moments(
  data,
  today,
  meters,
  hour,
  preferred = 18,
  outdoorDays = [],
) {
  const events = [];
  const add = (kind, fact) => events.push({ kind, fact });
  const idx = data && today >= data.start ? (today - data.start) % 7 : -1;
  const moves = (d) =>
    routine((data.startedGoals?.[d] ?? data.goal) === 1)[(d - data.start) % 7];
  const complete = (d) =>
    data &&
    d >= data.start &&
    moves(d).length &&
    moves(d).every((id) => data.log[d]?.includes(id));
  const active = (d) =>
    !!complete(d) || outdoorDays.includes(d) || (d === today && meters > 0);
  const streak = Array.from({ length: 7 }, (_, i) => today - i).every(active);
  const score =
    idx < 0
      ? 0
      : countWeek(
          today - idx,
          Array.from({ length: 7 }, (_, i) => moves(today - idx + i)),
          data.log,
        );
  if (complete(today) && score === 4)
    add("weekly", "All 4 workouts complete this week");
  if (streak && !active(today - 7)) add("streak", "7 active days in a row");
  if (meters >= 5000)
    add("five", (meters / 1000).toFixed(2) + " km outdoors today");
  if (complete(today) && score !== 4)
    add(
      idx === 0 || idx === 3 ? "legday" : "gym",
      titles[idx] + " complete · " + score + "/4 sessions this week",
    );
  if (meters > 0 && meters < 5000)
    add("outdoor", Math.round(meters) + " m recorded outdoors today");
  if (
    events.length ||
    idx < 0 ||
    !moves(today).length ||
    data.log[today]?.length ||
    hour < 10
  )
    return events;
  const yesterday = today - 1;
  const missed =
    yesterday >= data.start &&
    moves(yesterday).length &&
    !data.log[yesterday]?.length;
  if (missed && new Date(yesterday * 86400000).getUTCDay() === 1)
    add("monday", "No Monday workout logged · Today: " + titles[idx]);
  else if (
    today - data.start >= 3 &&
    [1, 2, 3].every((i) => !data.log[today - i]?.length) &&
    [1, 2, 3].some((i) => moves(today - i).length)
  )
    add("absent", "No gym check-ins for 3 days · Today: " + titles[idx]);
  else if (missed && idx === 1)
    add("legs", "No leg workout logged yesterday · Today: " + titles[idx]);
  else if (hour >= preferred)
    add(
      "plan",
      titles[idx] + " on today’s calendar · " + score + "/4 sessions logged",
    );
  return events;
}
export function moment(...args) {
  return moments(...args)[0];
}
const jokes = {
  legday: [
    examples["Meme Lord"],
    "🦵 Stairs tomorrow? Suddenly the lift looks amazing.",
  ],
  weekly: [
    "👑 Your consistency deserves its own Netflix documentary.",
    "👑 Four episodes. Zero skips. What a season!",
  ],
  five: [
    "🔥 Five kilometres? Who hurt you, bro?",
    "🔥 Five kilometres! Even the map wants a break.",
  ],
  streak: [
    "🗿 Character development detected.",
    "🔥 Seven days straight. Your calendar is on fire.",
  ],
  monday: [
    "Monday was a free trial. Tuesday starts now.",
    "Monday left the chat. Tuesday just joined.",
  ],
  absent: [
    examples.Savage,
    "💀 Your gym membership just asked if you two are still friends.",
  ],
  legs: [
    "🦵 Leg day called. It wants a spot on your calendar.",
    "🦵 Leg day went missing. Today’s plan is ready.",
  ],
  gym: [
    "💪 Workout complete. Main character energy.",
    "🔥 You showed up. Roll the victory credits.",
  ],
  outdoor: [
    "🌍 The map just got a little more you.",
    "🔥 Fresh air and fresh stats. Nice combo.",
  ],
  plan: [
    "📅 Your workout is waiting. Ready when you are.",
    "📅 Today’s workout just entered the chat.",
  ],
  territory: [
    "🚨 Your friend is becoming the landlord of your map.",
    "🗺️ Your friend just gave the map a makeover.",
  ],
  rank: [
    "🚨 Your rival just unlocked a new achievement. Your move.",
    "🏁 Plot twist on the solo leaderboard. Your move.",
  ],
};
const warm = {
  legday: "🦵 Leg day done! Enjoy that victory walk.",
  weekly: examples.Bestie,
  five: "🔥 Five kilometres! That’s worth celebrating.",
  streak: "🌟 A whole week of showing up. Proud of you!",
  monday: "A fresh Tuesday is here. Go at your pace.",
  absent: "Welcome back! Your plan is here when you’re ready.",
  legs: "New day, fresh start. No catching up needed.",
  gym: "💪 You showed up. Take a moment to enjoy it.",
  outdoor: "🌳 Nice work getting outside today!",
  plan: "Today’s plan is ready whenever you are.",
  territory: "🗺️ Your shared map is growing!",
  rank: "🏁 A friendly change on the solo board!",
};
const desi = {
  legday: examples["Desi Bro"],
  weekly: "👑 Chaar workouts done! Apni series kab aa rahi hai?",
  five: "🔥 Paanch kilometre! Aaj toh map bhi thak gaya.",
  streak: "🔥 Saat din, full consistency. Kya baat hai!",
  monday: "Monday gaya, Tuesday abhi baaki hai!",
  absent: "Bhai, gym ka attendance register tujhe yaad kar raha hai.",
  legs: "Kal leg day miss hua? Aaj ka plan ready hai.",
  gym: "💪 Workout khatam. Aaj ka scene set!",
  outdoor: "🔥 Aaj toh map pe apna raaj hai!",
  plan: "Aaj ka workout ready hai. Chalein?",
  territory: "🚨 Dost toh map ka landlord ban raha hai!",
  rank: "🏁 Dost aage nikal gaya. Ab teri baari!",
};
function fallback(voice, kind, cards) {
  if (voice === "Bestie") return warm[kind];
  if (voice === "Discipline")
    return kind === "five" ? examples.Discipline : warm[kind];
  if (voice === "Desi Bro") return desi[kind];
  const variants = jokes[kind];
  return (
    variants.find((s) => !cards.slice(0, 3).some((c) => c.caption === s)) ??
    variants[0]
  );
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
  if (b.voice === "Off")
    await run("DELETE FROM hype_social WHERE player=?", id);
  for (const c of cards)
    if (c.kind === "legs" && !c.fact.includes("Today:"))
      c.caption = fallback(c.voice, "legs", []);
  const result = { voice, cards };
  const hour = hourAt(now);
  if (!b.check || voice === "Off" || hour < 8 || hour >= 21) return result;
  const recent = cards.filter((c) => c.day === day);
  if (recent.length >= 2 || now - (cards[0]?.at ?? 0) < 3600000) return result;
  const progress = await get(
    "SELECT progress FROM indoor_profiles WHERE player=?",
    id,
  );
  const today = Date.parse(day) / 86400000;
  const history = await all(
    "SELECT day,SUM(meters) meters FROM workouts WHERE player=? AND day BETWEEN ? AND ? GROUP BY day HAVING SUM(meters)>0",
    id,
    new Date((today - 7) * 86400000).toISOString().slice(0, 10),
    day,
  );
  const meters = history.find((h) => h.day === day)?.meters ?? 0;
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
  const candidates = moments(
    progress && JSON.parse(progress.progress),
    today,
    meters,
    hour,
    preferred,
    history.map((h) => Date.parse(h.day) / 86400000),
  );
  const news = await all(
    `SELECT n.kind,n.blocks,p.name FROM hype_social n JOIN players p ON p.id=n.rival
 WHERE n.player=? AND n.day=? AND (n.kind='territory' OR
 (SELECT COUNT(*) FROM claims WHERE month=? AND room=n.rival)>(SELECT COUNT(*) FROM claims WHERE month=? AND room=n.player))`,
    id,
    day,
    day.slice(0, 7),
    day.slice(0, 7),
  );
  for (const n of news)
    candidates.push({
      kind: n.kind,
      fact:
        n.kind === "rank"
          ? n.name + " passed you on the solo board"
          : n.name +
            " captured " +
            n.blocks +
            " new " +
            (n.blocks === 1 ? "block" : "blocks") +
            " on your shared map",
    });
  const reminders = ["absent", "plan", "monday", "legs"];
  const event = candidates.find(
    (e) =>
      !recent.some(
        (c) =>
          c.kind === e.kind ||
          (reminders.includes(c.kind) && reminders.includes(e.kind)),
      ) &&
      !(
        e.kind === "absent" &&
        cards.some((c) => c.kind === "absent" && now - c.at < 3 * 86400000)
      ),
  );
  if (!event) return result;
  const { kind, fact } = event;
  const caption = fallback(voice, kind, cards);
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
    generate: adult && ["gym", "plan", "outdoor"].includes(kind),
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
              "Write one funny line under 80 characters. Simple everyday words only. No hashtags, obscure references or named characters. Bestie is warm, Discipline is direct, Desi Bro is playful Hinglish, Savage gently roasts the calendar only, Meme Lord uses internet humour. Celebrate logged wins. Missing logs never mean failure. No insults, profanity, body or appearance comments, pressure, medical advice, numbers, invented facts, links or exercise instructions. Avoid previous lines.",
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
      text.length > 85 ||
      text.includes("#") ||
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
