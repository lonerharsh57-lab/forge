// Shared validation/merging of locally and remotely stored journals.
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isRecord = (o) =>
  o !== null && typeof o === "object" && !Array.isArray(o);
const num = (x, min, max, int = false) =>
  typeof x === "number" &&
  Number.isFinite(x) &&
  x >= min &&
  x <= max &&
  (!int || Number.isInteger(x));
// Exercise IDs are append-only: saved journals reference the numeric index.
// [name, primary label, technique cue, {muscle: set credit}, [sets, min reps, max reps]]
const baseMoves = [
  [
    "incline dumbbell press",
    "chest",
    "plant your feet and lower under control. log the weight of one dumbbell.",
    { chest: 1, frontdelts: 0.5, triceps: 0.5 },
    [3, 8, 12],
  ],
  [
    "chest press",
    "chest",
    "align handles with mid chest and keep shoulders against the pad.",
    { chest: 1, frontdelts: 0.5, triceps: 0.5 },
    [3, 8, 12],
  ],
  [
    "lateral raise",
    "shoulders",
    "lead with elbows to shoulder height. avoid swinging.",
    { sidedelts: 1 },
    [3, 12, 20],
  ],
  [
    "rope pushdown",
    "triceps",
    "keep elbows close and extend smoothly.",
    { triceps: 1 },
    [3, 10, 15],
  ],
  [
    "lat pulldown",
    "back",
    "bring elbows towards ribs. use a controlled return.",
    { lats: 1, biceps: 0.5, upperback: 0.5, forearms: 0.5 },
    [3, 8, 12],
  ],
  [
    "seated cable row",
    "back",
    "pull towards the waist with a steady torso.",
    { upperback: 1, lats: 0.5, biceps: 0.5, reardelts: 0.5, forearms: 0.5 },
    [3, 8, 12],
  ],
  [
    "reverse fly",
    "rear delts",
    "open arms with soft elbows and control the return.",
    { reardelts: 1, upperback: 0.5 },
    [3, 12, 20],
  ],
  [
    "hammer curl",
    "biceps",
    "palms inward. keep upper arms still.",
    { biceps: 1, forearms: 1 },
    [3, 10, 15],
  ],
  [
    "goblet squat",
    "quads",
    "hold the weight close and track knees over toes.",
    { quads: 1, glutes: 0.5, core: 0.5 },
    [3, 8, 12],
  ],
  [
    "romanian deadlift",
    "hamstrings",
    "push hips back with soft knees. stop before your back rounds.",
    { hamstrings: 1, glutes: 1, upperback: 0.5, forearms: 0.5 },
    [3, 8, 12],
  ],
  [
    "leg curl",
    "hamstrings",
    "align knees with the machine pivot and keep hips down.",
    { hamstrings: 1 },
    [3, 10, 15],
  ],
  [
    "calf raise",
    "calves",
    "pause at the top and lower under control.",
    { calves: 1 },
    [3, 10, 15],
  ],
  [
    "cable crunch",
    "abs",
    "bring ribs towards pelvis without pulling on your neck.",
    { core: 1 },
    [3, 10, 15],
  ],
  [
    "leg press",
    "quads",
    "keep hips on pad and feet flat throughout.",
    { quads: 1, glutes: 0.5 },
    [3, 8, 12],
  ],
  [
    "shoulder press",
    "shoulders",
    "keep ribs down and use a comfortable range.",
    { frontdelts: 1, sidedelts: 0.5, triceps: 0.5 },
    [2, 8, 12],
  ],
  [
    "dumbbell curl",
    "biceps",
    "keep wrists neutral and avoid swinging. log one dumbbell.",
    { biceps: 1, forearms: 0.5 },
    [3, 10, 15],
  ],
  [
    "push-up",
    "chest",
    "brace from shoulders to heels. enter zero for bodyweight.",
    { chest: 1, frontdelts: 0.5, triceps: 0.5, core: 0.5 },
    [3, 8, 15],
  ],
  [
    "split squat",
    "legs",
    "keep front heel grounded. count reps per side.",
    { quads: 1, glutes: 1 },
    [3, 8, 12],
  ],
  [
    "glute bridge",
    "glutes",
    "squeeze glutes at the top without arching your back.",
    { glutes: 1, hamstrings: 0.5 },
    [3, 10, 15],
  ],
  [
    "barbell squat",
    "quads",
    "use safety pins, brace and descend to a comfortable depth.",
    { quads: 1, glutes: 0.5, core: 0.5 },
    [3, 6, 10],
  ],
  [
    "flat barbell bench press",
    "chest",
    "use safeties or a spotter. log total barbell load, including the bar.",
    { chest: 1, frontdelts: 0.5, triceps: 0.5 },
    [3, 6, 10],
  ],
  [
    "neutral-grip pulldown",
    "lats",
    "drive elbows down and return fully with control.",
    { lats: 1, biceps: 0.5, forearms: 0.5 },
    [3, 8, 12],
  ],
  [
    "chest-supported row",
    "upper back",
    "keep chest against the pad and squeeze shoulder blades.",
    { upperback: 1, lats: 0.5, reardelts: 0.5, biceps: 0.5, forearms: 0.5 },
    [3, 8, 12],
  ],
  [
    "cable chest fly",
    "chest",
    "keep a soft elbow bend and use a comfortable stretch.",
    { chest: 1 },
    [2, 10, 15],
  ],
  [
    "overhead cable triceps extension",
    "triceps",
    "keep upper arms steady and extend elbows smoothly.",
    { triceps: 1 },
    [2, 10, 15],
  ],
  [
    "preacher curl",
    "biceps",
    "support upper arms and avoid forcing the bottom range.",
    { biceps: 1, forearms: 0.5 },
    [2, 10, 15],
  ],
  [
    "cable lateral raise",
    "side delts",
    "lead with the elbow and avoid leaning or shrugging.",
    { sidedelts: 1 },
    [2, 12, 20],
  ],
  [
    "barbell hip thrust",
    "glutes",
    "brace ribs down and reach hip extension without arching.",
    { glutes: 1, hamstrings: 0.5 },
    [3, 8, 12],
  ],
  [
    "seated leg curl",
    "hamstrings",
    "secure thigh pad and control the full comfortable range.",
    { hamstrings: 1 },
    [3, 10, 15],
  ],
  [
    "seated calf raise",
    "calves",
    "control the stretch and squeeze at the top.",
    { calves: 1 },
    [3, 12, 20],
  ],
  [
    "hanging knee raise",
    "abs",
    "curl pelvis up and keep swinging to a minimum.",
    { core: 1, forearms: 0.5 },
    [2, 10, 15],
  ],
];
const presets = {
  push: [0, 1, 2, 3],
  pull: [4, 5, 6, 7],
  "legs & abs": [19, 9, 10, 11, 12],
  upper: [20, 21, 22, 23, 14, 26, 24, 25],
  lower: [13, 17, 27, 28, 29, 30],
  "full body a": [19, 0, 5, 10, 2, 12],
  "full body b": [9, 20, 4, 13, 24, 11],
  "full body c": [17, 1, 22, 27, 25, 30],
  recovery: [],
};
const groups = [
  ["chest", "chest", "front"],
  ["frontdelts", "front delts", "front"],
  ["sidedelts", "side delts", "front"],
  ["reardelts", "rear delts", "back"],
  ["upperback", "upper back", "back"],
  ["lats", "lats", "back"],
  ["biceps", "biceps", "front"],
  ["triceps", "triceps", "back"],
  ["forearms", "forearms", "front"],
  ["core", "core", "front"],
  ["quads", "quads", "front"],
  ["hamstrings", "hamstrings", "back"],
  ["glutes", "glutes", "back"],
  ["calves", "calves", "back"],
];

const foods = [
  ["oats · dry", 379, 13.2, 67.7, 6.5],
  ["whole milk", 61, 3.2, 4.8, 3.3],
  ["banana", 89, 1.1, 22.8, 0.3],
  ["white rice · cooked", 130, 2.7, 28, 0.3],
  ["chicken breast · cooked", 165, 31, 0, 3.6],
  ["egg · boiled", 155, 12.6, 1.1, 10.6],
  ["lentils · cooked", 116, 9, 20, 0.4],
  ["plain yogurt", 61, 3.5, 4.7, 3.3],
  ["peanut butter", 588, 25, 20, 50],
  ["tomato", 18, 0.9, 3.9, 0.2],
  ["firm tofu", 144, 17, 2.8, 8.7],
  ["almonds", 579, 21, 22, 50],
];
groups[0][1] = "mid & lower chest";
groups[9][1] = "abdominals";
groups.push(
  ["upperchest", "upper chest", "front"],
  ["obliques", "obliques", "front"],
  ["lowerback", "lower back", "back"],
  ["traps", "trapezius", "back"],
);
const groupName = (id) => groups.find((g) => g[0] === id)?.[1] || id;
const tiers = [
  "iron",
  "bronze",
  "silver",
  "gold",
  "platinum",
  "diamond",
  "titanium",
  "master",
  "grandmaster",
  "immortal",
];
const thresholds = [0, 3, 8, 16, 28, 44, 64, 90, 125, 175];
const week5 = [
  "push",
  "pull",
  "legs & abs",
  "recovery",
  "upper",
  "lower",
  "recovery",
];
const splits = {
  3: [
    "full body a",
    "recovery",
    "full body b",
    "recovery",
    "full body c",
    "recovery",
    "recovery",
  ],
  4: [
    "upper",
    "lower",
    "recovery",
    "upper b",
    "lower b",
    "recovery",
    "recovery",
  ],
  5: week5,
  6: ["push", "pull", "legs & abs", "push b", "pull b", "legs b", "recovery"],
};
const kit = [
  "dumbbell",
  "machine",
  "dumbbell",
  "cable",
  "cable",
  "cable",
  "dumbbell",
  "dumbbell",
  "dumbbell",
  "barbell",
  "machine",
  "bodyweight",
  "cable",
  "machine",
  "dumbbell",
  "dumbbell",
  "bodyweight",
  "dumbbell",
  "bodyweight",
  "barbell",
  "barbell",
  "cable",
  "dumbbell",
  "cable",
  "cable",
  "machine",
  "cable",
  "barbell",
  "machine",
  "machine",
  "bodyweight",
];
baseMoves.forEach((e, i) => e.push(kit[i]));
Object.assign(baseMoves[0][3], { upperchest: 1 });
for (const i of [1, 16, 20, 23]) baseMoves[i][3].upperchest = 0.5;
for (const i of [5, 6, 9, 22]) baseMoves[i][3].traps = 0.5;
for (const i of [9, 19]) baseMoves[i][3].lowerback = 0.5;
for (const i of [12, 17, 30]) baseMoves[i][3].obliques = 0.5;
const extra = [
  [
    "dumbbell shrug",
    "traps",
    "dumbbell",
    "lift shoulders vertically. avoid rolling them.",
  ],
  [
    "side plank hip lift",
    "obliques",
    "bodyweight",
    "stack hips and raise them smoothly. count each side.",
    "core",
  ],
  [
    "back extension",
    "lowerback",
    "machine",
    "hinge at the hips and finish in line with the legs. avoid hyperextension.",
    "glutes",
  ],
  [
    "band row",
    "upperback",
    "band",
    "check the anchor. bring elbows toward your ribs without leaning back.",
    "lats",
    "biceps",
  ],
  [
    "band pull-apart",
    "reardelts",
    "band",
    "hold at chest height and separate hands without arching.",
    "upperback",
  ],
  [
    "floor press",
    "chest",
    "dumbbell",
    "keep wrists stacked and gently touch upper arms to the floor.",
    "triceps",
  ],
  [
    "assisted pull-up",
    "lats",
    "machine",
    "log assistance. lower under control and avoid swinging.",
    "biceps",
    "upperback",
  ],
  [
    "reverse lunge",
    "quads",
    "bodyweight",
    "take a comfortable step back. keep the front foot planted. count each side.",
    "glutes",
  ],
  [
    "dead bug",
    "core",
    "bodyweight",
    "lower opposite arm and leg without arching. count each side.",
    "obliques",
  ],
  [
    "bird dog",
    "lowerback",
    "bodyweight",
    "reach opposite limbs from all fours. keep hips level. count each side.",
    "core",
    "glutes",
  ],
  [
    "pike push-up",
    "frontdelts",
    "bodyweight",
    "raise hips. lower head slowly between hands without loading the neck.",
    "triceps",
  ],
  [
    "towel sliding curl",
    "hamstrings",
    "bodyweight",
    "from a bridge, slide heels in on a clear smooth surface. avoid dropping hips.",
    "glutes",
  ],
  [
    "band curl",
    "biceps",
    "band",
    "stand on the band securely. keep elbows still.",
    "forearms",
  ],
  [
    "band chest press",
    "chest",
    "band",
    "secure band behind your upper back and press forward without shrugging.",
    "triceps",
  ],
  [
    "one-arm row",
    "lats",
    "dumbbell",
    "brace on a bench and pull toward the hip. count each side.",
    "biceps",
    "upperback",
  ],
  [
    "incline push-up",
    "chest",
    "bodyweight",
    "use a stable elevated surface. keep your body aligned.",
    "triceps",
  ],
  [
    "wrist curl",
    "forearms",
    "dumbbell",
    "support the forearm. move only the wrist through a comfortable range.",
  ],
  [
    "wall slide",
    "traps",
    "bodyweight",
    "slide arms up the wall without arching.",
    "upperback",
  ],
  [
    "prone reverse snow angel",
    "upperback",
    "bodyweight",
    "lie face down and sweep arms out slowly. keep neck relaxed.",
    "reardelts",
  ],
  [
    "close-grip push-up",
    "triceps",
    "bodyweight",
    "keep elbows close without forcing wrists together.",
    "chest",
  ],
  [
    "squat",
    "quads",
    "bodyweight",
    "sit between the hips and keep heels planted.",
    "glutes",
  ],
  [
    "single-leg calf raise",
    "calves",
    "bodyweight",
    "use a stable support. count each side and avoid bouncing.",
  ],
  [
    "band lateral raise",
    "sidedelts",
    "band",
    "stand on the band. lead with elbows without swinging.",
  ],
  [
    "low-to-high fly",
    "upperchest",
    "cable",
    "bring handles up and inward with soft elbows. avoid shrugging.",
    "chest",
  ],
  [
    "pull-up",
    "lats",
    "bodyweight",
    "use a secure bar. avoid kipping.",
    "biceps",
    "upperback",
  ],
  [
    "dumbbell romanian deadlift",
    "hamstrings",
    "dumbbell",
    "slide weights down thighs with soft knees. stop before the back rounds.",
    "glutes",
    "lowerback",
  ],
  [
    "reverse crunch",
    "core",
    "bodyweight",
    "curl the pelvis slowly. avoid using momentum.",
    "obliques",
  ],
  [
    "standing band pulldown",
    "lats",
    "band",
    "use a tested high anchor. pull elbows down without rocking.",
    "biceps",
  ],
];
for (const [name, id, equip, cue, ...secondary] of extra)
  baseMoves.push([
    name,
    groupName(id),
    cue,
    { [id]: 1, ...Object.fromEntries(secondary.map((g) => [g, 0.5])) },
    [3, 8, 15],
    equip,
  ]);
Object.assign(presets, {
  "upper b": [0, 4, 5, 2, 3, 7],
  "lower b": [19, 9, 10, 11, 32],
  "push b": [20, 23, 14, 26, 24],
  "pull b": [21, 22, 31, 25, 47],
  "legs b": [13, 17, 27, 28, 29, 32],
});
presets.lower = [13, 17, 27, 28, 29, 32];
const names = ["breakfast", "lunch", "snack", "dinner"];
foods.forEach((f, i) =>
  f.push([10.1, 0, 2.6, 0.4, 0, 0, 7.9, 0, 6, 1.2, 2.3, 12.5][i]),
);
foods.push(
  ["chapati", 285, 9, 51, 6, 7],
  ["dal · cooked", 110, 6, 16, 3, 4],
  ["paneer", 265, 18, 2, 21, 0],
  ["curd", 61, 3.5, 5, 3, 0],
  ["chicken biryani", 180, 9, 22, 6, 1],
  ["idli", 145, 4, 29, 1, 1],
  ["plain dosa", 185, 4, 31, 5, 1.5],
  ["vegetable poha", 150, 3, 25, 4.5, 2],
  ["upma", 135, 3, 21, 4, 2],
  ["rice · dry", 365, 7, 80, 0.7, 1.3],
  ["chicken breast · raw", 120, 22.5, 0, 2.6, 0],
  ["chana · cooked", 164, 9, 27, 2.6, 7.6],
  ["rajma · cooked", 127, 8.7, 23, 0.5, 6.4],
  ["sambar", 68, 3, 10, 2, 2],
  ["roasted peanuts", 587, 24, 21, 50, 8],
  ["whole wheat bread", 247, 13, 41, 4, 7],
  ["potato · boiled", 87, 2, 20, 0.1, 1.8],
  ["ghee", 900, 0, 0, 100, 0],
  ["cooking oil", 884, 0, 0, 100, 0],
  ["spinach · cooked", 23, 3, 4, 0.3, 2.4],
  ["apple", 52, 0.3, 14, 0.2, 2.4],
  ["moong · dry", 347, 24, 63, 1, 16],
  ["wheat atta", 340, 13, 72, 2.5, 11],
  ["buttermilk", 40, 3, 5, 1, 0],
);
const blank = () => ({ sets: [], food: [], water: 0 });
const initial = () => ({
  version: 4,
  days: {},
  week: [...week5],
  weight: 55,
  kcal: 2300,
  protein: 88,
  custom: [],
  moves: [],
  routines: {},
  recipes: [],
  prefs: {
    unit: "kg",
    rest: 120,
    step: 2.5,
    experience: "regular",
    goal: "muscle",
    priority: "balanced",
    minutes: 60,
    equipment: "gym",
    recovery: "normal",
  },
});
const clone = (o) => JSON.parse(JSON.stringify(o));
function migrate(input) {
  if (input.version === 4) return clone(input);
  if (
    input.version != null ||
    !Array.isArray(input.custom) ||
    !Array.isArray(input.week) ||
    !isRecord(input.days)
  )
    throw Error("unsupported journal");
  const j = { ...initial(), ...clone(input) };
  for (const f of j.custom) f.push(null);
  for (const d of Object.values(j.days)) {
    for (const f of d.food) {
      if (f.i >= 12) {
        if (f.i >= 12 + j.custom.length) throw Error("unknown food");
        f.i += foods.length - 12;
      }
    }
    for (const s of d.sets)
      if (!num(s.i, 0, 30, true)) throw Error("unknown legacy movement");
  }
  return j;
}
const validDate = (x) =>
  typeof x === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  isFinite(Date.parse(x)) &&
  new Date(x + "T12:00Z").toISOString().slice(0, 10) === x;
function validSnapshot(x) {
  try {
    const str = (s, n = 90) => typeof s === "string" && s.length <= n;
    const arr = (v, fn, n = 1000) =>
      Array.isArray(v) && v.length <= n && v.every(fn);
    const plan = (k) => typeof k === "string" && own(presets, k);
    const idx = (i) => num(i, 0, baseMoves.length + x.moves.length - 1, true);
    const food = (f) =>
      isRecord(f) &&
      num(f.i, 0, foods.length + x.custom.length - 1, true) &&
      num(f.g, 1, 5000) &&
      num(f.m, 0, 3, true) &&
      typeof f.ate === "boolean";
    const list = (a) => arr(a, idx) && new Set(a).size === a.length;
    const p = x.prefs;
    return (
      x.version === 4 &&
      num(x.weight, 30, 350) &&
      num(x.kcal, 1, 10000) &&
      num(x.protein, 1, 600) &&
      arr(x.week, plan, 7) &&
      x.week.length === 7 &&
      isRecord(p) &&
      ["kg", "lb"].includes(p.unit) &&
      num(p.rest, 0, 900, true) &&
      num(p.step, 0.01, 100) &&
      num(p.minutes, 10, 240) &&
      ["goal", "experience", "priority", "recovery", "equipment"].every((k) =>
        str(p[k]),
      ) &&
      arr(
        x.moves,
        (e) =>
          Array.isArray(e) &&
          str(e[0]) &&
          str(e[1]) &&
          str(e[2], 500) &&
          isRecord(e[3]) &&
          Object.keys(e[3]).length > 0 &&
          Object.entries(e[3]).every(
            ([k, v]) => groups.some((g) => g[0] === k) && [1, 0.5].includes(v),
          ) &&
          arr(e[4], (v) => num(v, 1, 200, true), 3) &&
          e[4].length === 3 &&
          str(e[5]),
      ) &&
      arr(
        x.custom,
        (f) =>
          Array.isArray(f) &&
          str(f[0]) &&
          f.length >= 6 &&
          f.slice(1, 5).every((n) => num(n, 0, 1100)) &&
          (f[5] === null || num(f[5], 0, 100)) &&
          (f[6] == null || str(f[6])),
      ) &&
      arr(
        x.recipes,
        (r) => str(r.name) && arr(r.items, food) && r.items.length > 0,
      ) &&
      isRecord(x.routines) &&
      Object.entries(x.routines).every(
        ([k, v]) => /^[0-6]$/.test(k) && list(v),
      ) &&
      isRecord(x.days) &&
      Object.entries(x.days).every(
        ([k, d]) =>
          validDate(k) &&
          isRecord(d) &&
          num(d.water, 0, 100000) &&
          (!own(d, "kg") || num(d.kg, 30, 350)) &&
          (!own(d, "plan") || plan(d.plan)) &&
          (!own(d, "moves") || list(d.moves)) &&
          (!own(d, "finished") || typeof d.finished === "boolean") &&
          ["started", "elapsed", "until"].every(
            (k) => !own(d, k) || num(d[k], 0, 1e15),
          ) &&
          (!d.notes ||
            (isRecord(d.notes) &&
              Object.values(d.notes).every((t) => str(t, 1000)))) &&
          arr(
            d.sets,
            (s) =>
              idx(s.i) &&
              num(s.k, 0, 1000) &&
              num(s.r, 1, 200, true) &&
              num(s.left, 0, 10, true) &&
              (!own(s, "kind") ||
                [
                  "working",
                  "warm-up",
                  "drop",
                  "superset a",
                  "superset b",
                ].includes(s.kind)) &&
              (!own(s, "side") || ["both", "left", "right"].includes(s.side)) &&
              (!own(s, "at") || num(s.at, 0, 1e15)),
          ) &&
          arr(d.food, food),
      )
    );
  } catch {
    return false;
  }
}
const training = (s) => s.kind !== "warm-up" && s.kind !== "drop";
const rank = (n) => {
  let l = thresholds.findLastIndex((v) => n >= v),
    next = thresholds[l + 1];
  return {
    level: l,
    name: tiers[l],
    count: n,
    left: next ? next - n : 0,
    pct: next ? ((n - thresholds[l]) / (next - thresholds[l])) * 100 : 100,
  };
};
function credits(sets, ex) {
  const totals = {};
  for (let s of sets.filter(training))
    for (let [id, n] of Object.entries(ex[s.i][3]))
      totals[id] =
        (totals[id] || 0) + n * (s.side && s.side !== "both" ? 0.5 : 1);
  return totals;
}
function profile(j, end) {
  let ex = baseMoves.concat(j.moves),
    counts = Object.fromEntries(groups.map(([id]) => [id, 0])),
    done = 0;
  for (let [k, d] of Object.entries(j.days))
    if (!end || k <= end) {
      if (d.finished && d.sets.some(training)) done++;
      for (let [id, n] of Object.entries(credits(d.sets, ex)))
        if (n >= 2) counts[id]++;
    }
  return {
    overall: rank(done),
    muscles: Object.fromEntries(
      Object.entries(counts).map(([id, n]) => [id, rank(n)]),
    ),
  };
}
function routine(j, idx) {
  if (own(j.routines, idx)) return j.routines[idx];
  const p = j.prefs,
    ex = baseMoves.concat(j.moves),
    chosen = [];
  const allowed = (e, i) =>
    p.equipment === "gym" ||
    (e[5] === "bodyweight" && ![30, 55].includes(i)) ||
    p.equipment === e[5];
  for (let i of presets[j.week[idx]]) {
    const id = Object.keys(ex[i][3])[0];
    let v = allowed(ex[i], i)
      ? i
      : ex.findIndex(
          (e, k) => allowed(e, k) && e[3][id] === 1 && !chosen.includes(k),
        );
    if (v >= 0 && !chosen.includes(v)) chosen.push(v);
  }
  const score = (i) => ex[i][3][p.priority] || 0;
  return chosen
    .sort((a, b) => score(b) - score(a))
    .slice(0, Math.max(1, Math.floor(p.minutes / 7)));
}
function prescription(e, p) {
  let [n, min, max] = e[4];
  if (
    p.goal === "strength" &&
    ["barbell", "machine"].includes(e[5]) &&
    min <= 8
  ) {
    min = 5;
    max = 8;
  }
  if (p.experience === "beginner") n = Math.min(n, 2);
  if (p.recovery === "easy") n = Math.max(1, n - 1);
  return [n, min, max];
}
const round = (n) => Math.round(n * 100) / 100;
function coach(e, p, current, prior, now = Date.now()) {
  const [n, min, max] = prescription(e, p),
    a = current.filter(training),
    prev = prior.filter(training),
    done = a.length >= n;
  const seq = a.length ? a : prev,
    last = seq.at(-1),
    assisted = e[0] === "assisted pull-up";
  let kg = last?.k ?? 0,
    reps = last?.r ?? min,
    why = "choose a comfortable load with about two clean reps left.";
  if (last) {
    const hard = last.left < 2 || last.r < min,
      ready =
        seq.length >= n &&
        seq.slice(-n).every((s) => s.r >= max && s.left >= 2 && s.k === kg);
    const drop =
      seq.length > 1 && seq.at(-2).k === kg && seq.at(-2).r - last.r >= 3;
    if (hard || p.recovery === "easy") {
      let delta = assisted ? p.step : -p.step;
      kg = round(Math.max(0, kg + delta));
      reps = min;
      why =
        kg === last.k
          ? "use an easier variation or stop."
          : "ease the effort. " +
            (assisted ? "increase assistance." : "reduce the load.");
    } else if (ready && (done || !a.length) && kg > 0 && p.step <= kg * 0.1) {
      kg = round(kg + (assisted ? -1 : 1) * p.step);
      reps = min;
      why = assisted
        ? "try one step less assistance."
        : "all target sets reached the top with reserve. try one small increase.";
    } else if (drop && a.length && !done)
      why = "reps fell quickly. take extra rest or finish here.";
    else {
      reps = Math.min(
        max,
        reps + (last.left >= 3 || !a.length || done ? 1 : 0),
      );
      why = ready
        ? "repeat with control. use a smaller increment before increasing."
        : "hold the load and keep two clean reps in reserve.";
    }
    if (a.length && !done && last.at && now - last.at < p.rest * 1000)
      why = "rest first. " + why;
  }
  return { kg, reps, done, why };
}
function totals(items, db) {
  return [1, 2, 3, 4, 5].map((i) =>
    items.reduce((v, x) => v + ((db[x.i][i] || 0) * x.g) / 100, 0),
  );
}
if (typeof module !== "undefined")
  module.exports = {
    migrate,
    validSnapshot,
    profile,
    coach,
    initial,
    blank,
    baseMoves,
    foods,
    totals,
    splits,
    routine,
  };
