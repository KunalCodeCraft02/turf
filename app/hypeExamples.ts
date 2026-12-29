export const examples: Record<string, string> = {
  "Meme Lord": "🦵 Tomorrow’s staircase is your final boss.",
  Savage: "💀 Bro bought a gym membership for the aesthetic.",
  "Desi Bro": "🦵 Aaj leg day ho gaya. Kal seedhiyan boss fight hain!",
  Bestie:
    "👑 Four workouts down. Your consistency deserves its own Netflix documentary.",
  Discipline: "🔥 Five kilometres logged. That’s how consistency is built.",
};
export function preview(voice: string) {
  const fact =
    voice === "Savage"
      ? "No gym check-ins for 3 days"
      : voice === "Bestie"
        ? "All 4 workouts complete"
        : voice === "Discipline"
          ? "5 km outdoors"
          : "Leg day complete";
  return { fact, caption: examples[voice] ?? examples["Meme Lord"] };
}
