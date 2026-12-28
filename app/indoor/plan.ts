export const moves = [
  [
    "Dumbbell squat",
    "Quads",
    "Build thigh strength for standing up.",
    "Stand hip-width with weights by your sides. Keep your whole foot down.",
    "Sit down and back, knees following your toes. Push the floor away to stand.",
  ],
  [
    "Calf raise",
    "Calves",
    "Strengthen the ankle push-off used in walking.",
    "Stand tall on flat ground. Start without weights near a support.",
    "Lift both heels slowly. Pause, then lower with control.",
  ],
  [
    "Floor press",
    "Chest",
    "Build pushing strength through the chest and triceps.",
    "Lie on your back with knees bent. Elbows rest slightly away from your body, wrists above elbows.",
    "Press up over your chest. Lower until your upper arms gently touch the floor.",
  ],
  [
    "Lateral raise",
    "Shoulders",
    "Train the side of your shoulders for lifting the arms.",
    "Stand tall with very light weights and soft elbows.",
    "Raise your arms slightly forward of your sides to shoulder height. Lower without swinging.",
  ],
  [
    "Romanian deadlift",
    "Hamstrings",
    "Train the back of your thighs and hips for lifting.",
    "Stand with soft knees, weights in front of your thighs.",
    "Push your hips back with a neutral spine. Keep weights close. Stop at a gentle stretch, then stand.",
  ],
  [
    "Wide squat",
    "Glutes",
    "Train hip extension and inner thigh control.",
    "Take a comfortable wide stance, toes slightly out. Hold light weights inside your legs.",
    "Bend hips and knees together, tracking over your toes. Stand through both feet.",
  ],
  [
    "Bent-over row",
    "Back",
    "Build pulling strength in the mid-back and lats.",
    "Hinge with soft knees and a neutral spine. Let weights hang below shoulders.",
    "Draw elbows back towards your hips. Lower slowly without rocking.",
  ],
  [
    "Hammer curl",
    "Biceps",
    "Strengthen elbow flexion and grip.",
    "Stand tall with palms facing in and elbows by your ribs.",
    "Bend elbows to bring weights toward shoulders. Keep wrists straight. Lower slowly.",
  ],
  [
    "Front raise",
    "Shoulders",
    "Train the front of your shoulders.",
    "Start with light weights just in front of your thighs, hands facing in.",
    "Lift forward no higher than your shoulders, keeping ribs down. Lower slowly.",
  ],
  [
    "Reverse fly",
    "Back",
    "Train the upper back and rear shoulders.",
    "Hinge at the hips with very light weights below shoulders and elbows soft.",
    "Open your arms to the sides, gently squeezing shoulder blades. Lower slowly.",
  ],
];
export const titles = [
  "Legs",
  "Chest & shoulders",
  "Recovery",
  "Hips & legs",
  "Recovery",
  "Back & arms",
  "Recovery",
];
export const routine = (gain: boolean) => [
  [0, 1],
  [2, gain ? 8 : 3],
  [],
  [4, 5],
  [],
  [6, 7, ...(gain ? [9] : [])],
  [],
];
export const dayNumber = (d = new Date()) =>
  Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
export const dayDate = (n: number) =>
  new Date(n * 86400000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const tiers = ["Silver", "Gold", "Platinum", "Celestial"];
export const countWeek = (
  start: number,
  days: number[][],
  log: Record<number, number[]>,
) =>
  days.filter(
    (ids, i) => ids.length && ids.every((id) => log[start + i]?.includes(id)),
  ).length;

// Each entry declares the ingredients used for filtering and shared taste features.
export const filters = ["Dairy", "Wheat", "Soy", "Peanuts"];
export const patterns = ["Plant-based", "Vegetarian", "With eggs", "Omnivore"];
export const foods = [
  ["Moong chilla, tomato chutney & orange", "moong lentils fruit"],
  ["Vegetable poha with cooked peas & sprouts", "rice peas lentils"],
  ["Idli with vegetable sambar", "rice lentils sambar"],
  ["Besan pancakes with spinach & guava", "chana greens fruit"],
  ["Bajra upma with chickpeas & carrots", "millet chana"],
  ["Ragi dosa & mixed dal", "millet lentils"],
  ["Oats with curd, banana & seeds", "dairy oats fruit"],
  ["Egg bhurji with wholemeal toast & tomato", "egg wheat"],
  ["Tofu scramble & jowar roti", "soy millet"],
  ["Rajma, rice & cucumber salad", "beans rice"],
  ["Chana masala, jowar bhakri & cabbage", "chana millet"],
  ["Moong khichdi with spinach & carrots", "moong rice greens"],
  ["Matki usal, rice & koshimbir", "beans rice"],
  ["Masoor dal, bajra roti & okra", "lentils millet"],
  ["Rice, sambar & green beans", "rice lentils sambar"],
  ["Chickpea pulao & carrot salad", "rice chana"],
  ["Black-eyed peas, jowar roti & pumpkin", "beans millet"],
  ["Palak paneer, chapati & cucumber", "greens dairy wheat"],
  ["Tofu, rice & stir-fried vegetables", "soy rice"],
  ["Egg curry, chapati & green beans", "egg wheat"],
  ["Grilled chicken, rice & mixed greens", "meat rice greens"],
  ["Fish curry, rice & cabbage", "meat rice fish"],
  ["Banana & roasted chana", "fruit chana"],
  ["Guava & pumpkin seeds", "fruit seeds"],
  ["Sweet potato & lemon chickpeas", "chana potato"],
  ["Corn, cucumber & cooked moong chaat", "moong corn"],
  ["Apple & peanut butter", "fruit peanuts"],
  ["Curd with banana & flax", "fruit dairy"],
  ["Boiled egg & orange", "egg fruit"],
  ["Steamed edamame & lime", "soy beans"],
  ["Dates & sunflower seeds", "fruit seeds"],
].map(([name, tags], id) => ({
  name,
  tags: tags.split(" "),
  id,
  slot: id < 9 ? 0 : id < 22 ? 1 : 2,
}));
export type Plan = {
  source?: "local" | "groq" | "mixed";
  gain?: boolean;
  pattern: number;
  avoid: string[];
  times: string[];
  weights: Record<string, number>;
  menu: number[];
  week: number;
};
export function options(p: Plan, slot: number) {
  return foods.filter(
    (f) =>
      f.slot === (slot === 3 ? 1 : slot) &&
      !f.tags.some(
        (t) =>
          p.avoid.includes(t) ||
          ({ dairy: 1, egg: 2, meat: 3 }[t] ?? 0) > p.pattern,
      ),
  );
}
const features = (id: number) => ["dish" + id, ...foods[id].tags];
function score(p: Plan, id: number) {
  return features(id).reduce((v, t) => v + (p.weights[t] || 0), 0);
}
// Online logistic regression. Update shared ingredient weights with explicit feedback.
export function learn(p: Plan, id: number, like: boolean) {
  const error = Number(like) - 1 / (1 + Math.exp(-score(p, id)));
  const weights = { ...p.weights };
  for (const t of features(id))
    weights[t] = (weights[t] || 0) + error * (t.startsWith("dish") ? 2 : 0.45);
  return { ...p, weights };
}
export function choose(p: Plan, i: number, menu: number[], exclude = -1) {
  const value = (id: number) =>
    score(p, id) +
    (foods[id].tags.some((t) =>
      (p.gain
        ? ["seeds", "peanuts", "dairy", "potato"]
        : ["greens", "lentils", "beans"]
      ).includes(t),
    )
      ? 0.34
      : 0) +
    0.22 * Math.sin(id * 31 + i * 13 + p.week * 17) -
    menu.reduce(
      (cost, x, j) =>
        cost + (x === id ? 1.3 + (Math.abs(j - i) < 8 ? 3 : 0) : 0),
      0,
    );
  const candidates = options(p, i % 4).filter(
    (f) =>
      f.id !== exclude &&
      !menu.slice(i - (i % 4), i - (i % 4) + 4).includes(f.id),
  );
  return candidates.sort((a, b) => value(b.id) - value(a.id))[0].id;
}
export function generate(p: Plan, week: number, keep = 0) {
  const menu = p.menu.slice(0, keep);
  for (let i = keep; i < 28; i++) menu.push(choose({ ...p, week }, i, menu));
  return { ...p, week, menu, source: "local" as const };
}
