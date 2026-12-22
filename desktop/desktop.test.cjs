const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawnSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { createJournal, decode, encode } = require("./storage.cjs");
const {
  initial,
  validSnapshot,
  baseMoves,
  foods,
  totals,
  profile,
  splits,
  routine,
  coach,
  blank,
} = require("./engine.js");
const set = (r = 10, left = 2, k = 15, i = 0) => ({ i, k, r, left });
function file(t) {
  let dir = fs.mkdtempSync(path.join(os.tmpdir(), "forge-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "journal.sqlite");
}
test("legacy custom food and exercise IDs survive migration", () => {
  let d = {
    days: {
      "2026-01-01": {
        sets: [set()],
        water: 0,
        food: [{ i: 12, g: 100, m: 1, ate: true }],
      },
    },
    custom: [["test", 100, 3, 5, 2]],
    week: initial().week,
    kcal: 2200,
    protein: 90,
    weight: 55,
  };
  for (const obj of [d, { data: d }]) {
    const j = decode(JSON.stringify(obj));
    assert.equal(j.days["2026-01-01"].food[0].i, foods.length);
    assert.equal(j.days["2026-01-01"].sets[0].i, 0);
    assert.deepEqual(decode(encode(j)), j);
  }
});
test("reject invalid day, input and broken references", () => {
  for (const invalid of [
    { version: 5 },
    { days: { "2026-02-31": blank() } },
    { days: { "2026-02-28": { ...blank(), sets: [set(-2)] } } },
    { routines: { 0: [1000] } },
    { week: Array(7).fill("constructor") },
  ])
    assert.equal(validSnapshot({ ...initial(), ...invalid }), false);
  assert.throws(() => decode("{"));
});
test("crash after committed set and inside uncommitted transaction", (t) => {
  let f = file(t);
  let r = spawnSync(
    process.execPath,
    [
      "-e",
      `let f=process.argv[1],j=require('./storage.cjs').createJournal(f),d=require('./engine.js').initial();d.days['2026-01-01']={water:0,food:[],started:1000,sets:[{i:0,k:15,r:10,left:2}]};j.save(d);let raw=new (require('node:sqlite').DatabaseSync)(f);raw.exec("BEGIN IMMEDIATE;DELETE FROM revisions");process.exit(29)`,
      f,
    ],
    { cwd: __dirname },
  );
  assert.equal(r.status, 29);
  let j = createJournal(f);
  assert.equal(j.load().data.days["2026-01-01"].sets[0].k, 15);
  j.close();
});
test("encrypted adapter, deduplication, corruption detection and recovery", (t) => {
  const f = file(t),
    box = {
      encryptString: (s) => Buffer.from(s),
      decryptString: (v) => v.toString(),
    };
  let j = createJournal(f, box),
    d = initial(),
    a = j.save(d);
  assert.equal(a, j.save(d));
  d.weight = 66;
  let b = j.save(d);
  assert.throws(() => j.save({}));
  j.close();
  const raw = new DatabaseSync(f);
  assert.ok(
    raw
      .prepare("select contents from revisions")
      .get()
      .contents.startsWith("dpapi:"),
  );
  raw.prepare("update revisions set checksum='invalid' where id=?").run(b);
  raw.close();
  j = createJournal(f, box);
  assert.throws(() => j.load());
  j.restore(a);
  assert.equal(j.load().data.weight, 55);
  assert.equal(j.history().length, 3);
  j.close();
});
test("planned splits, distinct default lifts and custom days", () => {
  let d = initial();
  assert.equal(routine(d, 0)[0], 0);
  assert.equal(routine(d, 4)[0], 20);
  for (let n of [3, 4, 5, 6]) {
    d.week = splits[n];
    assert.equal(d.week.filter((_, i) => routine(d, i).length).length, n);
  }
  d.routines[0] = [10, 12];
  assert.deepEqual(routine(d, 0), [10, 12]);
});
test("one rank day per region, warmups excluded, prior date comparison", () => {
  let j = initial();
  for (let i = 1; i <= 3; i++)
    j.days["2026-01-0" + i] = {
      ...blank(),
      finished: true,
      sets: Array(15)
        .fill(set())
        .concat(Array(6).fill({ ...set(10, 2, 20, 19), kind: "warm-up" })),
    };
  assert.equal(profile(j).muscles.upperchest.name, "bronze");
  assert.equal(profile(j).muscles.quads.count, 0);
  assert.equal(profile(j, "2026-01-02").overall.name, "iron");
});
test("double progression, fatigue, assistance, and rest", () => {
  let p = { ...initial().prefs, step: 1 },
    c = (s, i = 0) => coach(baseMoves[i], p, s, []);
  assert.equal(c([set(10), set(8)]).kg, 15);
  assert.equal(c([set(12)]).kg, 15);
  assert.equal(c(Array(3).fill(set(12))).kg, 16);
  assert.equal(c([set(6, 0)]).kg, 14);
  assert.equal(c([set(4, 0)], 37).kg, 16);
  assert.match(c([{ ...set(), at: Date.now() }]).why, /rest first/);
  assert.equal(c([set(11), set(8)]).why.includes("extra rest"), true);
});
test("nutrition scales per gram", () =>
  assert.deepEqual(
    totals([{ i: 0, g: 200 }], foods).slice(0, 4),
    [758, 26.4, 135.4, 13],
  ));
test("all 18 regions selectable and anatomy paths change with rank", () => {
  const vm = require("node:vm");
  const src = ["assets.js", "engine.js", "anatomy.js"]
    .map((f) => fs.readFileSync(path.join(__dirname, f), "utf8"))
    .join("\n;");
  vm.runInNewContext(
    src +
      `
 let levels=profile(initial()).muscles
 let render=()=>['front','back'].map(v=>mapBody(v,levels,'')).join('')
 const a=render()
 for(const [id,r] of Object.entries(levels)){
 assert.ok(a.includes("inspect('"+id+"'"),id);r.level=8
 assert.notEqual(render().match(/ d="[^"]+"/g).join(),a.match(/ d="[^"]+"/g).join());r.level=0
 }`,
    { assert },
  );
});
