"use strict";
const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  bridge = window.forgeDesktop;
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const icon = (k) => icons[k] || "",
  button = (t, fn, c = "", i = "", title = "") =>
    `<button type="button" class="${c}" onclick="${esc(fn)}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ""}>${icon(i)}${t}</button>`;
const tool = (i, t, fn) => button("", fn, "flat", i, t);
const input = (name, label, value = "", type = "text", more = "") =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${more}></label>`;
const number = (k, l, v, min = 0, max = 1000, step = "any") =>
  input(k, l, v, "number", `required min="${min}" max="${max}" step="${step}"`);
const select = (name, label, opts, val, fn = "") =>
  `<label>${label}<select name="${name}" onchange="${esc(fn)}">${opts
    .map((x) => {
      let [v, t] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(t)}</option>`;
    })
    .join("")}</select></label>`;
const bar = (v, max, c = "var(--green)") =>
  `<div class="bar"><i style="width:${Math.min(100, (100 * v) / (max || 1))}%;background:${c}"></i></div>`;
const metric = (l, v, u = "") =>
  `<div class="metric"><small>${l}</small><b>${v} <small>${u}</small></b></div>`;
const title = (l, a = "") => `<div class="split title"><h2>${l}</h2>${a}</div>`;
const tag = (t) => `<div class="label">${t}</div>`;
const date = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const today = () => date(new Date()),
  shift = (n, k = day) => {
    let d = new Date(k + "T12:00");
    d.setDate(d.getDate() + n);
    return date(d);
  },
  dow = (k) => (new Date(k + "T12:00").getDay() + 6) % 7;
const pages = [
    "Overview",
    "Workout",
    "Nutrition",
    "Progress",
    "Physique",
    "Settings",
  ],
  navIcons = [
    "layout-grid",
    "dumbbell",
    "utensils",
    "chart-no-axes-combined",
    "person-standing",
    "settings",
  ],
  weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
let db,
  day = today(),
  page = 0,
  view = "front",
  focus = "",
  compare = "",
  ex,
  food,
  p,
  stats,
  toastId,
  unsaved = false,
  loading = true;
const D = () => db.days[day] || blank(),
  dayRecord = () => (db.days[day] ??= blank()),
  dates = () => Object.keys(db.days).sort(),
  moves = () =>
    D().moves || [
      ...new Set([
        ...(D().plan ? presets[D().plan] : routine(db, dow(day))),
        ...D().sets.map((s) => s.i),
      ]),
    ];
const unit = () => (p.unit === "lb" ? 2.20462262185 : 1),
  load = (k) => round(k * unit()),
  fmt = (k) => load(k) + " " + p.unit;
const time = (ms) => {
  let t = Math.floor(Math.max(0, ms) / 1000);
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};
const sessions = () =>
  dates().filter((k) => db.days[k].sets.some(training) && db.days[k].finished);
const curSets = (i) => D().sets.filter((s) => s.i === i),
  prevDay = (i) =>
    dates()
      .reverse()
      .find(
        (k) => k < day && db.days[k].sets.some((s) => s.i === i && training(s)),
      );
const groupOptions = groups.map(([id, l]) => [id, l]);
function notify(t) {
  clearTimeout(toastId);
  $("#status").textContent = t;
  toastId = setTimeout(() => ($("#status").textContent = ""), 4200);
}
function pop(t, s) {
  dialog.innerHTML = title(t, tool("x", "Close", "dialog.close()")) + s;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function form(t, s, fn, submit = "Save") {
  pop(
    t,
    `<form>${s}<p role="alert"></p><button class="primary">${submit}</button></form>`,
  );
  dialog.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    let f = e.target;
    try {
      fn(Object.fromEntries(new FormData(f)), f);
    } catch (err) {
      f.querySelector("[role=alert]").textContent = err.message;
    }
  };
}
function save(close = true) {
  let r;
  try {
    if (loading || !validSnapshot(db)) throw Error("invalid journal entry");
    r = bridge.save(db);
    if (!r.ok) throw Error(r.error);
    unsaved = false;
  } catch (e) {
    unsaved = true;
    notify("save failed · " + e.message);
  }
  if (close) dialog.close();
  render();
  return !unsaved;
}
function go(i) {
  page = i;
  dialog.close();
  render();
  scrollTo(0, 0);
}
function pick(k) {
  if (validDate(k)) {
    day = k;
    render();
  }
}
function week() {
  return (
    '<div class="week">' +
    weekdays
      .map((w, i) => {
        let k = shift(i - dow(day)),
          d = db.days[k];
        return button(
          `${w}<b>${Number(k.slice(-2))}${d?.finished ? " ✓" : ""}</b><small>${d?.plan || db.week[i]}</small>`,
          `pick('${k}')`,
          k === day ? "on" : "",
        );
      })
      .join("") +
    "</div>"
  );
}
function render() {
  p = db.prefs;
  ex = baseMoves.concat(db.moves);
  food = foods.concat(db.custom);
  stats = profile(db);
  $("aside").innerHTML =
    `<div class="logo"><svg width="30" height="30" viewBox="0 0 32 32" fill="currentColor"><path d="M3 28 13 4H31L28 11H18L16 15H26L23 21H13L10 28Z"/></svg>Forge</div><nav>${pages.map((l, i) => button(l, "go(" + i + ")", i === page ? "on" : "", navIcons[i])).join("")}</nav><div class="device row">${icon("hard-drive")}${unsaved ? "Unsaved edits" : "On this device"}</div>`;
  $("main").innerHTML =
    (unsaved
      ? `<div class="hint">Unsaved edits. Keep Forge open. ${button("Retry", "save()")} ${button("Export", "exportData()")}</div>`
      : "") +
    `<header class="split"><h1>${pages[page]}</h1>${page < 3 ? `<div class="row">${tool("chevron-left", "Previous week", "pick(shift(-7))")}<input aria-label="Journal date" class="date" type="date" value="${day}" onchange="pick(this.value)">${tool("chevron-right", "Next week", "pick(shift(7))")}${day !== today() ? button("Today", "pick(today())", "mini") : ""}</div>` : button("Back to today", "day=today();go(0)", "flat", "calendar-days")}</header>` +
    (page < 3 ? week() : "") +
    [overview, workout, nutrition, progress, physique, settings][page]();
  tick();
}
function inspect(id, side) {
  focus = id;
  view = side || groups.find((g) => g[0] === id)?.[2] || "front";
  render();
}
function switchView(v) {
  focus = "";
  view = v;
  render();
}
function avatar(full = false) {
  const a = stats.muscles,
    m = focus ? a[focus] : stats.overall;
  const tabs = `<div class="tabs">${["front", "back"].map((s) => button(s, `switchView('${s}')`, s === view ? "on" : "")).join("")}</div>`;
  const highlights = [
    ...new Set(
      moves().flatMap((i) =>
        Object.entries(ex[i][3])
          .filter(([, v]) => v === 1)
          .map(([id]) => id),
      ),
    ),
  ];
  return `<section class="avatar"><div class="split"><h2>${full ? "Muscle map" : "Physique"}</h2>${tabs}</div><div class="${compare && full ? "pair" : ""}">${compare && full ? "<div>" + mapBody(view, profile(db, compare).muscles, focus) + "<center>" + compare + "</center></div>" : ""}<div>${mapBody(view, a, focus, full ? [] : highlights)}${compare && full ? "<center>Current</center>" : ""}</div></div>
 <div class="split">${tag(focus ? groupName(focus) : "Overall rank")}${focus ? button("Clear", 'inspect("")', "link") : `<small>${m.count * 100} xp</small>`}</div>
 <div class="split"><div class="rank">${icon("medal")}${m.name}</div>${button(full ? "Rank rules" : "All ranks", full ? "rules()" : "go(4)", "flat", "arrow-up-right")}</div>${bar(m.pct, 100)}
 <p>${m.left ? m.left + " more " + (focus ? "qualifying days" : "sessions") + " to " + tiers[m.level + 1] : "Highest rank reached"}.</p>
 <p class="gap">${full ? "Training illustration only. Select a region to see its progress." : "Highlighted regions follow the selected workout."}</p></section>`;
}
function rules() {
  pop(
    "How ranks work",
    "<p>Finishing a training day with working sets earns 100 xp once. A primary muscle earns one credit per working set and an assisting muscle earns half. A single side counts half. Two credits earn one qualifying day per muscle, capped at one per date. Warm-ups and drops do not earn credit. Rest days cost nothing. The map illustrates consistency, not measured muscle size or strength.</p>" +
      tiers
        .map(
          (v, i) =>
            `<div class="split item">${v}<small>${thresholds[i]} days</small></div>`,
        )
        .join(""),
  );
}
function physique() {
  return `<div class="columns"><div class="stack">${avatar(true)}<section>${input("compare", "Compare with history", compare, "date", `max="${today()}" onchange="compare=this.value;render()"`)}${compare ? button("Clear comparison", 'compare="";render()', "gap") : ""}</section></div><section>${title("Training ranks", button("Rules", "rules()", "flat"))}<p>Least trained first · qualifying days</p>${Object.entries(
    stats.muscles,
  )
    .sort((a, b) => a[1].count - b[1].count)
    .map(([id, r]) =>
      button(
        `<div class="grow"><div class="split"><b>${groupName(id)}</b><small>${r.name} · ${r.count}</small></div>${bar(r.pct, 100)}</div>`,
        `inspect('${id}');scrollTo(0,0)`,
        "line",
      ),
    )
    .join("")}</section></div>`;
}
function overview() {
  const d = D(),
    list = moves(),
    n = d.sets.filter(training).length,
    goal = list.reduce((v, i) => v + prescription(ex[i], p)[0], 0),
    active = dates()
      .reverse()
      .find(
        (k) =>
          k !== day &&
          !db.days[k].finished &&
          (db.days[k].started || db.days[k].sets.length),
      );
  const completed = sessions().filter(
    (k) => k >= shift(-dow(day)) && k <= shift(6 - dow(day)),
  ).length;
  return `<div class="columns"><div class="stack">${active ? button("Resume " + active, `day='${active}';go(1)`, "", "play") : ""}
 <section><div class="split title lead"><div>${tag(day === today() ? "Today’s session" : "Selected session")}<h2 style="font-size:26px;margin-top:4px;text-transform:capitalize">${d.plan || db.week[dow(day)]}</h2></div>${button(d.finished ? "Review" : day > today() ? "View plan" : d.started || n ? "Resume" : list.length ? "Start workout" : "Edit session", "openWorkout()", "primary", "arrow-right")}</div>
 <div class="split"><p>${list.length} exercises · ${n} / ${goal} sets</p>${button("Edit split", "go(5)", "link")}</div>${bar(n, goal)}
 ${
   list
     .map((i) => {
       let e = ex[i],
         [count, lo, hi] = prescription(e, p),
         s = curSets(i).filter(training);
       return button(
         `<span class="tile">${icon(s.length >= count ? "circle-check" : "dumbbell")}</span><span class="grow"><b>${esc(e[0])}</b><small>${esc(e[1])} · ${count} × ${lo}–${hi}</small></span><small>${s.length}/${count}</small>${icon("chevron-right")}`,
         `go(1);document.getElementById('exercise${i}').scrollIntoView()`,
         "line",
       );
     })
     .join("") ||
   '<p class="gap">Recovery day. Rest or take a comfortable walk.</p>'
 }</section>
 ${macroCard()}<section class="split"><h3>This week</h3><span>${completed} completed · ${db.week.filter((x) => x !== "recovery").length} planned</span></section></div><div class="stack">${avatar()}</div></div>`;
}
function openWorkout() {
  if (day <= today() && !D().finished && !D().started && moves().length)
    startSession();
  go(1);
  if (!moves().length) library();
}
function freeze() {
  let d = dayRecord();
  d.moves ??= [...moves()];
  d.plan ??= db.week[dow(day)];
  return d;
}
function startSession() {
  for (let k of dates()) if (k !== day && db.days[k].started) pause(db.days[k]);
  const d = freeze();
  d.started = Date.now();
  d.finished = false;
  save();
}
function pause(d) {
  if (d.started)
    d.elapsed = (d.elapsed || 0) + Math.max(0, Date.now() - d.started);
  d.started = 0;
  d.until = 0;
}
function finish() {
  let d = dayRecord(),
    prev = stats.overall.level;
  pause(d);
  d.finished = true;
  if (save()) {
    notify(
      stats.overall.level > prev
        ? "New rank · " + stats.overall.name
        : "Session saved · " + stats.overall.count * 100 + " xp total",
    );
  }
}
function tick() {
  if (!db || loading) return;
  const d = D(),
    now = Date.now(),
    end = (d.until || 0) - now;
  if ($("#duration"))
    $("#duration").textContent = time(
      (d.elapsed || 0) + (d.started ? now - d.started : 0),
    );
  const t = $("#timer");
  t.hidden = end <= 0;
  if (end > 0 && !t.querySelector("span"))
    t.innerHTML =
      "<span></span> " +
      button("+30s", "dayRecord().until+=30000;save()", "mini") +
      tool("x", "Skip rest", "dayRecord().until=0;save()");
  if (end > 0) t.querySelector("span").textContent = "Rest " + time(end);
}
setInterval(tick, 1000);
function workout() {
  let d = D(),
    active = !d.finished && day <= today();
  return `<div class="stack"><div class="split sessionHead"><h2 style="text-transform:capitalize">${d.plan || db.week[dow(day)]} <small id="duration"></small></h2><div class="wrap">${!d.finished ? button("Exercises", "library()", "", "plus") : ""}${active ? button(d.started ? "Pause" : d.sets.length ? "Resume" : "Start", d.started ? "pause(dayRecord());save()" : "startSession()", "", d.started ? "pause" : "play") + (d.sets.some(training) ? button("Finish", "finish()", "primary", "check") : "") : d.finished ? button("Reopen", "dayRecord().finished=false;save()") : ""}</div></div>
 <p>Warm up with easy practice sets. Stop for pain or dizziness. RIR means clean reps left in reserve.</p>
 ${
   moves()
     .map((i) => {
       let e = ex[i],
         sets = curSets(i),
         last = prevDay(i),
         prev = last
           ? db.days[last].sets.filter((s) => s.i === i && training(s))
           : [],
         [n, min, max] = prescription(e, p);
       const next = coach(e, p, sets, prev);
       return `<section id="exercise${i}"><div class="split"><div><h2>${esc(e[0])}</h2><p>${n} × ${min}–${max} · ${esc(e[5])}</p></div><div class="row">${tool("book-open", "Details and history", "details(" + i + ")")}${active ? button("Set", "logSet(" + i + ")", "primary", "plus") : ""}</div></div>
 <p class="gap">${prev.length ? "Last time · " + prev.map((s) => fmt(s.k) + " × " + s.r).join(" / ") : esc(e[2])}</p>
 ${sets.map((s, k) => `<div class="setrow"><small>${k + 1}</small><span class="grow">${s.kind || "working"} ${s.side && s.side !== "both" ? s.side : ""} · ${fmt(s.k)} × ${s.r} · ${s.left} RIR</span>${active ? tool("pencil", "Edit set", "logSet(" + i + "," + d.sets.indexOf(s) + ")") + tool("trash-2", "Delete set", "removeSet(" + d.sets.indexOf(s) + ")") : ""}</div>`).join("")}
 <div class="hint"><b>${next.done || d.finished ? "Next workout" : "Next set"} · ${next.kg ? fmt(next.kg) + " × " : ""}${next.reps} reps</b> · ${next.why}</div>
 <div class="split gap">${button(d.notes?.[i] ? esc(d.notes[i]) : "Add note", "note(" + i + ")", "flat", "pencil")}${!d.finished && !sets.length ? button("Swap", "library(" + i + ")", "flat", "repeat-2") : ""}</div></section>`;
     })
     .join("") || "<section>Recovery · no scheduled exercises.</section>"
 }</div>`;
}
function logSet(i, k = -1) {
  const e = ex[i],
    d = D(),
    s = d.sets[k],
    last = prevDay(i),
    a = coach(
      e,
      p,
      curSets(i),
      last ? db.days[last].sets.filter((s) => s.i === i) : [],
    );
  form(
    esc(e[0]),
    `<p>${esc(e[2])} Enter zero for unweighted work.</p><div class="row">${number("k", (i === 37 ? "Assistance" : "Load") + " · " + p.unit, load(s?.k ?? a.kg), 0, load(1000))}${number("r", "Reps", s?.r ?? a.reps, 1, 200, 1)}${number("left", "RIR", s?.left ?? 2, 0, 10, 1)}</div><div class="row">${select("kind", "Set type", ["working", "warm-up", "drop", "superset a", "superset b"], s?.kind)}${select("side", "Side", ["both", "left", "right"], s?.side)}</div>${number("rest", "Rest after set · seconds", p.rest, 0, 900, 1)}`,
    (f) => {
      let x = freeze(),
        entry = {
          i,
          k: round(+f.k / unit()),
          r: +f.r,
          left: +f.left,
          kind: f.kind,
          side: f.side,
          at: s?.at || Date.now(),
        };
      if (k >= 0) x.sets[k] = entry;
      else {
        for (let k of dates())
          if (k !== day && db.days[k].started) pause(db.days[k]);
        x.started ||= Date.now();
        x.sets.push(entry);
        x.until = Date.now() + 1000 * Number(f.rest);
      }
      save();
    },
    s ? "Update set" : "Log set",
  );
}
function removeSet(k) {
  pop(
    "Delete this set?",
    button("Delete set", "dayRecord().sets.splice(" + k + ",1);save()", "danger"),
  );
}
function note(i) {
  form(
    "Exercise note",
    `<textarea name="text" maxlength="500" rows="4">${esc(D().notes?.[i])}</textarea>`,
    (f) => {
      (dayRecord().notes ??= {})[i] = f.text;
      save();
    },
  );
}
function details(i) {
  let e = ex[i],
    hist = dates()
      .reverse()
      .flatMap((k) =>
        db.days[k].sets
          .filter((s) => s.i === i && training(s))
          .map((s) => ({ ...s, date: k })),
      ),
    best = [...hist].sort(
      (a, b) => (i === 37 ? a.k - b.k : b.k - a.k) || b.r - a.r,
    )[0];
  pop(
    esc(e[0]),
    `<div class="stack"><p>${esc(e[2])}</p><p>${Object.entries(e[3])
      .map(([id, v]) => groupName(id) + (v < 1 ? " (assists)" : ""))
      .join(
        " · ",
      )}</p><p>Start with a lighter practice set. Avoid momentum or forcing motion through discomfort.</p><h3>Alternatives</h3><p>${
      ex
        .filter((a, j) => i !== j && a[3][Object.keys(e[3])[0]] === 1)
        .map((a) => esc(a[0]))
        .join(" · ") || "Use the library to create a variation."
    }</p><h3>Personal record</h3><p>${best ? fmt(best.k) + " × " + best.r + " · " + best.date : "No working sets yet."}</p><h3>Set history</h3>${hist.map((s) => `<div class="split">${s.date}<b>${fmt(s.k)} × ${s.r}</b>${s.left} RIR</div>`).join("")}</div>`,
  );
}
function library(swap = -1) {
  pop(
    swap < 0 ? "Exercise library" : "Replace " + esc(ex[swap][0]),
    `<input aria-label="Find exercise" placeholder="Search by exercise, muscle or equipment" oninput="searchMoves(this.value,${swap})"><div class="scroll"></div><div class="wrap gap">${button("Custom exercise", "newMove()", "", "plus")}${button("Repeat this weekday", "repeatDay()")}</div>`,
  );
  searchMoves("", swap);
}
function searchMoves(q, swap) {
  const list = moves();
  dialog.querySelector(".scroll").innerHTML =
    ex
      .map((e, i) => ({ e, i }))
      .filter(
        ({ e, i }) =>
          (swap < 0 || !list.includes(i)) &&
          [e[0], e[1], e[5], ...Object.keys(e[3]).map(groupName)]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort((a, b) =>
        swap < 0
          ? Number(list.includes(b.i)) - Number(list.includes(a.i))
          : (b.e[3][Object.keys(ex[swap][3])[0]] || 0) -
            (a.e[3][Object.keys(ex[swap][3])[0]] || 0),
      )
      .map(
        ({ e, i }) =>
          `<div class="split item"><div><b>${esc(e[0])}</b><p>${esc(e[1])} · ${esc(e[5])}</p></div>${curSets(i).length ? "Logged" : button(swap >= 0 ? "Swap" : list.includes(i) ? "Remove" : "Add", "toggleMove(" + i + "," + swap + ")", "mini")}</div>`,
      )
      .join("") || "<p>No matching exercises</p>";
}
function toggleMove(i, swap) {
  let d = freeze();
  if (swap >= 0) d.moves[d.moves.indexOf(swap)] = i;
  else
    d.moves = d.moves.includes(i)
      ? d.moves.filter((v) => v !== i)
      : [...d.moves, i];
  save();
  if (swap < 0) library();
}
function repeatDay() {
  db.routines[dow(day)] = [...moves()];
  save();
  notify("Saved for future " + weekdays[dow(day)] + " sessions");
}
function newMove() {
  form(
    "Custom exercise",
    input("name", "Name", "", "text", "required maxlength=70") +
      select("id", "Main muscle", groupOptions) +
      select("equipment", "Equipment", [
        "machine",
        "dumbbell",
        "barbell",
        "band",
        "bodyweight",
        "cable",
      ]) +
      input("cue", "Technique note", "", "text", "maxlength=400") +
      '<div class="wrap">' +
      number("sets", "Sets", 3, 1, 15, 1) +
      number("min", "Min reps", 8, 1, 200, 1) +
      number("max", "Max reps", 12, 1, 200, 1) +
      "</div>",
    (f) => {
      if (+f.min > +f.max || !f.name.trim())
        throw Error("Check name and rep range");
      const d = freeze();
      db.moves.push([
        f.name,
        groupName(f.id),
        f.cue,
        { [f.id]: 1 },
        [+f.sets, +f.min, +f.max],
        f.equipment,
      ]);
      d.moves.push(ex.length);
      save();
    },
  );
}

const eaten = (k) => (db.days[k]?.food || []).filter((x) => x.ate);
const addWater = (n) => {
  dayRecord().water = Math.min(100000, Math.max(0, D().water + n));
  save();
};
function macroCard() {
  const [c, pr, h, f, fi] = totals(eaten(day), food).map(Math.round);
  return `<section>${title("Nutrition", button("Log food", "findFood()", "mini", "plus"))}<div class="split"><h2>${c} <small>/ ${db.kcal} kcal</small></h2><p>${Math.round((100 * c) / db.kcal)}% logged</p></div>${bar(c, db.kcal)}
 <div class="metrics gap">${metric("Protein", pr, "/ " + db.protein + " g") + metric("Carbs", h, "g") + metric("Fat", f, "g") + metric("Fiber", fi, "g")}</div>
 <div class="item split gap"><div class="row">${icon("droplets")}${D().water} ml</div><div class="row">${tool("minus", "Remove 250 ml", "addWater(-250)")}${button("250 ml", "addWater(250)", "mini", "plus")}</div></div></section>`;
}
function nutrition() {
  let items = D().food,
    plan = totals(items, food);
  return `<div class="columns"><div class="stack">${names
    .map((name, m) => {
      let group = items.filter((x) => x.m === m);
      return `<section>${title(name[0].toUpperCase() + name.slice(1), tool("plus", "Add " + name, "findFood(" + m + ")"))}${
        group
          .map((f) => {
            let i = items.indexOf(f);
            return `<div class="item row">${tool(f.ate ? "circle-check" : "clock-3", f.ate ? "Mark planned" : "Mark eaten", "dayRecord().food[" + i + "].ate=!D().food[" + i + "].ate;save()")}<div class="grow"><b>${esc(food[f.i][0])}</b><p>${f.ate ? "Eaten" : "Planned"} · ${f.g} g · ~${Math.round((food[f.i][1] * f.g) / 100)} kcal</p></div>${tool("pencil", "Change portion", `portion(${f.i},${m},${i})`)}</div>`;
          })
          .join("") || "<p>No entries</p>"
      }${group.length ? button("Save as recipe", "recipe(" + m + ")", "link gap", "save") : ""}</section>`;
    })
    .join(
      "",
    )}</div><div class="stack">${macroCard()}<section>${title("Meal plan")}<p>Including planned portions · ~${Math.round(plan[0])} kcal / ${Math.round(plan[1])} g protein. Only eaten items count in the daily totals.</p><div class="wrap gap">${button("Budget meal", "budget(false)") + button("Vegetarian meal", "budget(true)")}</div></section>
 <section>${title("Saved recipes")}${db.recipes.map((r, i) => button(`<span class="grow">${esc(r.name)}<small>~${Math.round(totals(r.items, food)[0])} kcal per batch</small></span>${icon("plus")}`, "useRecipe(" + i + ")", "line")).join("") || "<p>Combine foods in a meal, then save it as a recipe.</p>"}</section>
 <p>Values are estimates per logged portion. Home recipes vary. Include oils separately. Missing fiber counts as zero.</p></div></div>`;
}
function findFood(m = 0) {
  pop(
    "Add food",
    `<input placeholder="Search foods or enter a saved barcode" aria-label="Search food" oninput="foodResults(this.value,${m})"><div class="scroll"></div>${button("New food", "newFood(" + m + ")", "gap", "plus")}`,
  );
  foodResults("", m);
  dialog.querySelector("input").focus();
}
function foodResults(q, m) {
  let recent = dates()
      .reverse()
      .flatMap((k) => db.days[k].food.map((x) => x.i)),
    ids = [
      ...new Set([
        ...recent.slice(0, 5),
        ...food
          .map((_, i) => i)
          .sort(
            (a, b) =>
              recent.filter((i) => i === b).length -
              recent.filter((i) => i === a).length,
          ),
      ]),
    ];
  dialog.querySelector(".scroll").innerHTML =
    ids
      .filter((i) =>
        (food[i][0] + " " + (food[i][6] || ""))
          .toLowerCase()
          .includes(q.toLowerCase()),
      )
      .map((i) =>
        button(
          `<div class="grow"><b>${esc(food[i][0])}</b><small>${recent.includes(i) ? "Recent · " : ""}~${food[i][1]} kcal / 100 g</small></div>${icon("plus")}`,
          "portion(" + i + "," + m + ")",
          "line",
        ),
      )
      .join("") || "<p>No match. Add values from the package.</p>";
}
function portion(i, m, k = -1) {
  let f = D().food[k];
  form(
    esc(food[i][0]),
    number("g", "Portion · grams", f?.g || 100, 1, 5000) +
      select(
        "m",
        "Meal",
        names.map((s, i) => [i, s]),
        m,
      ) +
      select(
        "state",
        "Status",
        ["eaten", "planned"],
        (f && !f.ate) || (!f && day > today()) ? "planned" : "eaten",
      ) +
      (k >= 0
        ? button(
            "Remove entry",
            "dayRecord().food.splice(" + k + ",1);save()",
            "danger",
          )
        : ""),
    (v) => {
      let a = dayRecord().food;
      a[k < 0 ? a.length : k] = {
        i,
        g: +v.g,
        m: +v.m,
        ate: v.state === "eaten",
      };
      save();
    },
  );
}
function newFood(m) {
  form(
    "New food",
    input("name", "Food name", "", "text", "required maxlength=70") +
      '<p>Use package values per 100 g.</p><div class="wrap">' +
      ["kcal", "protein", "carbs", "fat", "fiber"]
        .map((v, i) => number("n" + i, v, 0, 0, i ? 100 : 1000))
        .join("") +
      "</div>" +
      input(
        "code",
        "Barcode · optional",
        "",
        "text",
        "maxlength=40 inputmode=numeric",
      ),
    (f) => {
      if (!f.name.trim() || (f.code && food.some((a) => a[6] === f.code)))
        throw Error("Use a name and a unique barcode");
      db.custom.push([
        f.name,
        ...[0, 1, 2, 3, 4].map((i) => +f["n" + i]),
        f.code,
      ]);
      if (save()) portion(food.length - 1, m);
    },
  );
}
function recipe(m) {
  form(
    "Save recipe",
    input("name", "Recipe name", "", "text", "required maxlength=65"),
    (f) => {
      db.recipes.push({
        name: f.name,
        items: clone(D().food.filter((x) => x.m === m)),
      });
      save();
    },
  );
}
function batch(name, items) {
  form(
    esc(name),
    items.map((x) => `<p>${esc(food[x.i][0])} · ${x.g} g</p>`).join("") +
      number("n", "Batch multiplier", 1, 0.1, 10) +
      select(
        "m",
        "Plan for",
        names.map((v, i) => [i, v]),
        1,
      ),
    (f) => {
      let list = items.map((x) => ({
        ...x,
        g: round(x.g * f.n),
        m: +f.m,
        ate: false,
      }));
      if (list.some((x) => x.g < 1 || x.g > 5000))
        throw Error("Choose a portion between 1 and 5000 g per item");
      dayRecord().food.push(...list);
      save();
    },
    "Add to plan",
  );
}
function budget(veg) {
  batch(
    "Rice bowl",
    [
      [3, 160],
      [13, 120],
      [veg ? 15 : 5, 100],
      [9, 80],
    ].map(([i, g]) => ({ i, g })),
  );
}
function useRecipe(i) {
  let r = db.recipes[i];
  batch(r.name, r.items);
}
let since = shift(-27),
  until = today(),
  which = 0,
  muscle = "chest",
  chartMode = "Load";
function chart(points) {
  if (!points.length)
    return '<p class="gap">No matching entries in this range.</p>';
  let values = points.map((v) => v[1]),
    lo = Math.min(...values),
    hi = Math.max(...values),
    x = (i) => 20 + (i * 460) / Math.max(1, points.length - 1),
    y = (v) => (hi === lo ? 75 : 131 - ((v - lo) * 110) / (hi - lo));
  return `<svg class="chart" viewBox="0 0 500 150"><path d="M20 20H480M20 75H480M20 130H480" stroke="#34353a"/><polyline points="${points.map((a, i) => x(i) + "," + y(a[1])).join(" ")}" stroke="#c4f28a" stroke-width="2" fill="none"/>${points.map(([k, v], i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" stroke="#141518" fill="#c4f28a" tabindex="0" onclick="day='${k}';go(1)" onfocus="this.nextElementSibling" onmouseenter="document.querySelector('#point').textContent='${k} · ${v}'"><title>${k} · ${v}</title></circle>`).join("")}</svg><div class="split"><small>${points[0][0]} · ${values[0]}</small><b id="point">${points.at(-1)[0]} · ${values.at(-1)}</b></div>`;
}
const avg = (a) =>
  a.length ? round(a.reduce((s, v) => s + v, 0) / a.length) : "—";
function progress() {
  let range = dates().filter((k) => k >= since && k <= until),
    week = range.filter((k) => k >= shift(-6, until)),
    weights = week.filter((k) => db.days[k].kg).map((k) => load(db.days[k].kg)),
    cal = week
      .filter((k) => eaten(k).length)
      .map((k) => totals(eaten(k), food)),
    sets = range.flatMap((k) => db.days[k].sets.filter(training)),
    w = credits(
      week.flatMap((k) => db.days[k].sets),
      ex,
    );
  let points = range.flatMap((k) => {
    let d = db.days[k],
      s = d.sets.filter((v) => training(v) && v.i === which);
    let v =
      chartMode === "Weight"
        ? d.kg && load(d.kg)
        : chartMode === "Rank"
          ? profile(db, k).muscles[muscle].count
          : chartMode === "Protein"
            ? eaten(k).length
              ? round(totals(eaten(k), food)[1])
              : null
            : s.length
              ? chartMode === "Reps"
                ? Math.max(...s.map((x) => x.r))
                : load(
                    (which === 37 ? Math.min : Math.max)(...s.map((x) => x.k)),
                  )
              : null;
    return v == null ? [] : [[k, v]];
  });
  let done = sessions().filter((k) => range.includes(k)).length;
  const consistent = week.filter(
    (k) => db.days[k].finished && db.days[k].sets.some(training),
  ).length;
  const milestones = [
    [stats.overall.count >= 1, "First workout"],
    [stats.overall.count >= 10, "Ten sessions"],
    [
      Object.values(stats.muscles).every((r) => r.count > 0),
      "All regions trained",
    ],
    [consistent >= 3, "Three sessions in seven days"],
  ];
  return `<div class="stack"><div class="wrap">${input("from", "From", since, "date", `max="${until}" onchange="if(this.value&&this.value<=until){since=this.value;render()}"`)}${input("to", "Through", until, "date", `min="${since}" onchange="if(this.value&&this.value>=since){until=this.value;render()}"`)}</div>
 <section class="metrics">${metric("Sessions", done) + metric("Working sets", sets.length) + metric("External volume", Math.round(load(sets.reduce((v, s) => v + (s.i === 37 ? 0 : s.k * s.r), 0))), p.unit + " × reps") + metric("Muscle sets · 7d", round(w[muscle] || 0))}</section>
 <div class="columns"><div class="stack"><section><div class="wrap">${select("chart", "Trend", ["Load", "Reps", "Weight", "Rank", "Protein"], chartMode, "chartMode=this.value;render()")}${
   ["Load", "Reps"].includes(chartMode)
     ? select(
         "exercise",
         "Exercise",
         ex.map((e, i) => [i, e[0]]),
         which,
         "which=+this.value;render()",
       )
     : ""
 }</div><p class="gap">${chartMode === "Rank" ? "Qualifying days · " + groupName(muscle) : chartMode === "Protein" ? "Protein · g" : chartMode === "Reps" ? "Best reps" : (chartMode === "Load" && which === 37 ? "Least assistance" : "Recorded " + chartMode.toLowerCase()) + " · " + p.unit}</p>${chart(points)}${["Load", "Reps"].includes(chartMode) ? button("Records & history", "details(which)", "link gap", "trophy") : ""}</section>
 <section>${title("Session history")}${
   range
     .reverse()
     .filter((k) => db.days[k].sets.length || db.days[k].kg)
     .map((k) =>
       button(
         `<div class="grow">${k} · ${db.days[k].plan || "Check-in"}<small>${db.days[k].sets.length} sets · ${db.days[k].kg ? fmt(db.days[k].kg) : ""}</small></div>${icon("chevron-right")}`,
         `day='${k}';go(1)`,
         "line",
       ),
     )
     .join("") || "<p>No sessions yet.</p>"
 }</section></div>
 <div class="stack"><section>${title("Weekly averages", button("Weigh in", "weigh()", "mini"))}<p>Logged days only · last seven days in range</p><div class="metrics gap">${metric("Weight", avg(weights), p.unit) + metric("Energy", avg(cal.map((x) => x[0])), "kcal") + metric("Protein", avg(cal.map((x) => x[1])), "g") + metric("Protein goal", cal.filter((x) => x[1] >= db.protein).length, "/ " + cal.length + " days")}</div></section>
 <section>${select("muscle", "Weekly muscle credits", groupOptions, muscle, "muscle=this.value;render()")}<p class="gap">${w[muscle] || 0} set credits · ${profile(db, until).muscles[muscle].name}</p>${bar(profile(db, until).muscles[muscle].pct, 100)}${button("View rank history", 'chartMode="Rank";render()', "link")}</section>
 <section>${title("Milestones")}${milestones.map(([ok, l]) => '<div class="item row">' + icon(ok ? "circle-check" : "target") + (ok ? "Earned · " : "Goal · ") + l + "</div>").join("")}</section>
 <section>${title("Private photos", button("Open", "photos()", "mini", "camera"))}<p>Stored separately on this device. Excluded from journal exports.</p></section></div></div></div>`;
}
function weigh() {
  form(
    "Weigh in",
    input("day", "Date", today(), "date", 'required max="' + today() + '"') +
      number(
        "value",
        "Body weight · " + p.unit,
        load(db.days[today()]?.kg || db.weight),
        load(30),
        load(350),
      ),
    (f) => {
      day = f.day;
      dayRecord().kg = round(+f.value / unit());
      db.weight = D().kg;
      until = today();
      save();
    },
  );
}

function settings() {
  return `<div class="columns"><div class="stack">
 <section>${title("Training week", button("Change split", "splitForm()", "mini"))}${db.week.map((v, i) => button(`<span class="grow">${weekdays[i]} · ${v}</span><small>${routine(db, i).length} exercises</small>${icon("chevron-right")}`, `day=shift(${i}-dow(day));go(1)`, "line")).join("")}<p>Open a day and use Exercises to save a custom routine.</p></section>
 <section>${title("Training preferences", button("Edit", "trainingForm()", "mini"))}<p>${[p.goal, p.experience, p.equipment, p.recovery, groupName(p.priority)].map(esc).join(" · ")} · ${p.minutes} min · ${fmt(p.step)} increments · ${p.rest}s rest</p></section>
 <section>${title("Daily targets", button("Edit", "targets()", "mini"))}<p>${db.kcal} kcal · ${db.protein} g protein. Starting figures are editable examples.</p></section></div>
 <div class="stack"><section>${title("Journal & backups")}<p id="storage-state">${esc(bridge.status())}</p><p>Journal and photos stay in this browser. Export a JSON backup to Files regularly. Clearing site data or deleting the web app can remove your records. Exports are unencrypted and exclude photos.</p>
 <div class="wrap gap">${button("Export JSON", "exportData()", "", "download") + button("Export CSV", "exportData(true)") + button("Versions", "historyList()") + (bridge.folder ? button("Folder", "bridge.folder()") : "")}</div>
 <h3 class="gap">Transfer or restore</h3><p>Select a JSON backup from this device or a private cloud folder. Review conflicting dates before merging.</p><input aria-label="Read backup" type=file accept=".json" onchange="readBackup(this.files[0]);this.value=''"></section>
 <section>${title("Research & methodology")}<p>How Forge selects exercises, suggests loads and awards ranks.</p><div class="wrap gap">${button("Evidence", "evidence()") + button("Rank rules", "rules()")}</div></section><section>${title("Install on iPhone")}<p>Open this page in Safari, tap the share icon, then Add to Home Screen. Enable Open as Web App if shown. Open once online before using offline.</p></section><small>Forge 4.0 · web journal</small></div></div>`;
}
function splitForm() {
  form(
    "Weekly split",
    select(
      "split",
      "Template",
      [
        [0, "Choose days below"],
        [3, "3 · full body"],
        [4, "4 · upper / lower"],
        [5, "5 · hybrid"],
        [6, "6 · push pull legs"],
      ],
      0,
      'this.form.querySelectorAll(".days select").forEach((el,i)=>{el.value=(splits[this.value]||db.week)[i];el.disabled=this.value!=="0"})',
    ) +
      '<div class="days wrap">' +
      weekdays
        .map((v, i) => select("d" + i, v, Object.keys(presets), db.week[i]))
        .join("") +
      "</div><p>Applying replaces weekly custom routines. Saved sessions stay intact.</p>",
    (f) => {
      db.week = +f.split
        ? [...splits[f.split]]
        : weekdays.map((_, i) => f["d" + i]);
      db.routines = {};
      save();
    },
    "Apply split",
  );
}
function trainingForm() {
  form(
    "Training preferences",
    select("unit", "Display", ["kg", "lb"], p.unit) +
      select("goal", "Focus", ["muscle", "strength"], p.goal) +
      select(
        "priority",
        "Prioritize",
        ["balanced", ...groupOptions],
        p.priority,
      ) +
      select(
        "equipment",
        "Equipment",
        ["gym", ["bodyweight", "bodyweight + pull-up bar"], "dumbbell", "band"],
        p.equipment,
      ) +
      select(
        "experience",
        "Experience",
        ["beginner", "regular"],
        p.experience,
      ) +
      select("recovery", "Recovery", ["normal", "easy"], p.recovery) +
      number("minutes", "Minutes", p.minutes, 10, 240, 1) +
      number("rest", "Rest · seconds", p.rest, 0, 900, 1) +
      number(
        "step",
        "Smallest increase · " + p.unit,
        load(p.step),
        0.05,
        load(100),
      ),
    (f) => {
      Object.assign(p, f, {
        step: round(+f.step / unit()),
        minutes: +f.minutes,
        rest: +f.rest,
      });
      save();
    },
  );
}
function targets() {
  form(
    "Daily targets",
    number("kcal", "Energy · kcal", db.kcal, 1, 10000, 1) +
      number("protein", "Protein · g", db.protein, 1, 600) +
      "<p>Use an individual plan. Check trends over several weeks before adjusting.</p>",
    (f) => {
      db.kcal = +f.kcal;
      db.protein = +f.protein;
      save();
    },
  );
}
function unwrap(r) {
  if (!r.ok) throw Error(r.error || "Storage unavailable");
  return r.value;
}
async function exportData(csv = false) {
  try {
    const lines = [
      [
        "date",
        "type",
        "name",
        "kg",
        "reps",
        "rir",
        "grams",
        "eaten",
        "water_ml",
        "body_kg",
      ],
    ];
    if (csv)
      for (const k of dates()) {
        let d = db.days[k];
        lines.push([k, "day", "", "", "", "", "", "", d.water, d.kg ?? ""]);
        for (let s of d.sets)
          lines.push([k, s.kind || "working", ex[s.i][0], s.k, s.r, s.left]);
        for (let f of d.food)
          lines.push([k, names[f.m], food[f.i][0], "", "", "", f.g, f.ate]);
      }
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^\s*[=+\-@]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    if (
      unwrap(
        await (csv
          ? bridge.csv(lines.map((a) => a.map(cell).join(",")).join("\r\n"))
          : bridge.export(db)),
      )
    )
      notify("Export prepared");
  } catch (e) {
    notify(e.message);
  }
}
async function historyList() {
  try {
    let h = unwrap(await bridge.history());
    pop(
      "Saved versions",
      h
        .map(({ id, date }) =>
          button(
            new Date(date).toLocaleString(),
            "recover(" + Number(id) + ")",
            "line",
          ),
        )
        .join("") || "No saved edits yet.",
    );
  } catch (e) {
    notify(e.message);
  }
}
async function recover(id) {
  try {
    let v = unwrap(await bridge.restore(id));
    if (v) {
      dialog.close();
      boot(v);
    }
  } catch (e) {
    notify(e.message);
  }
}
async function readBackup(file) {
  if (!file) return;
  try {
    if (file.size > 20971520) throw Error("Backup too large");
    let raw = JSON.parse(await file.text()),
      v = migrate(raw.days ? raw : raw.data);
    if (!validSnapshot(v)) throw Error("Invalid backup");
    let keys = Object.keys(v.days),
      diff = keys.filter(
        (k) =>
          db.days[k] &&
          JSON.stringify(v.days[k]) !== JSON.stringify(db.days[k]),
      );
    let compatible = ["moves", "custom"].every(
      (key) => JSON.stringify(v[key]) === JSON.stringify(db[key]),
    );
    form(
      "Review backup",
      `<p>${keys.length} dates · ${diff.length} conflicts. Merge adds missing dates and keeps local preferences and recipes. Replace loads the entire backup.</p>` +
        select("mode", "Action", [
          ...(compatible ? [["merge", "Merge dates"]] : []),
          ["replace", "Replace whole journal"],
        ]) +
        (!compatible
          ? "<p>Different custom catalogs. Only complete restore is available.</p>"
          : diff
              .map((k) => select(k, k, ["Keep local", "Use incoming"]))
              .join("")) +
        "<label><input type=checkbox required> Confirm changes</label>",
      (f) => {
        let next = clone(db);
        if (f.mode === "replace") next = v;
        else
          for (let k of keys)
            if (!next.days[k] || f[k] === "Use incoming")
              next.days[k] = v.days[k];
        if (!validSnapshot(next)) throw Error("Invalid result");
        unwrap(bridge.save(db));
        unwrap(bridge.save(next));
        dialog.close();
        boot(next);
      },
      "Apply",
    );
  } catch (e) {
    notify("Cannot load backup · " + e.message);
  }
}
async function photos() {
  try {
    let days = unwrap(await bridge.photo("list")).sort().reverse();
    pop(
      "Private photos",
      input("photoDay", "Date", today(), "date") +
        '<input type=file accept="image/*" onchange="addPhoto(this.files[0])"><p>One per date. Stored only on this device. Keep the original in Photos.</p>' +
        days.map((k) => button(k, `showPhoto('${k}')`, "line")).join(""),
    );
  } catch (e) {
    notify(e.message);
  }
}
async function showPhoto(k) {
  try {
    pop(
      k,
      `<img style="width:100%" src="${esc(unwrap(await bridge.photo(k)))}">` +
        button(
          "Delete",
          `pop("Delete permanently?",button("Delete","removeWebPhoto('${k}')"))`,
        ),
    );
  } catch (e) {
    notify(e.message);
  }
}
async function addPhoto(file) {
  if (!file) return;
  try {
    let k = $("[name=photoDay]").value;
    if (!validDate(k) || unwrap(await bridge.photo("list")).includes(k))
      throw Error("Choose an unused date");
    let im = await decodePhoto(file),
      scale = Math.min(1, 1440 / Math.max(im.width, im.height)),
      c = document.createElement("canvas");
    c.width = im.width * scale;
    c.height = im.height * scale;
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    im.close?.();
    unwrap(await bridge.photo(k, c.toDataURL("image/jpeg", 0.83)));
    showPhoto(k);
  } catch (e) {
    pop("Photo unavailable", esc(e.message));
  }
}
function evidence() {
  let refs = [
    [
      "Exercise variation",
      35438660,
      "Planned variation can help regional development. Frequent random swaps make progression harder to judge. Keep the same movements through a block.",
    ],
    [
      "Dumbbells vs barbell",
      21225489,
      "An acute pressing study measured strength and activation, not long-term growth. No proven growth advantage from alternating implements. Track each separately.",
    ],
    [
      "Press angle",
      32922646,
      "A short trial in untrained men found limited regional differences. Incline and flat presses provide different practice, without promising extra growth.",
    ],
    [
      "Volume and effort",
      41843416,
      "Higher weekly volume can favor growth. Ten weekly sets per muscle is a reference, not a minimum for everyone. Spread work over manageable days. Failure is optional.",
    ],
    [
      "Rest intervals",
      39205815,
      "Rest beyond a minute may help preserve performance. Extend the timer if reps fall rapidly.",
    ],
    [
      "Protein",
      28698222,
      "Average gains in a resistance training meta-analysis plateaued around 1.6 g/kg/day. Individual needs vary.",
    ],
    [
      "Energy balance",
      31482093,
      "The ideal surplus for muscle gain remains uncertain. Use bodyweight trends and a personalized target.",
    ],
    [
      "USDA FoodData Central",
      "https://fdc.nal.usda.gov/",
      "Reference for individual foods. Built-in entries are rounded estimates. Prefer package labels.",
    ],
    [
      "Indian food composition tables",
      "https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf",
      "Check ingredients and raw or cooked weights. Mixed dishes vary by recipe.",
    ],
  ];
  pop(
    "Evidence & decisions",
    "<p>Coaching rule · build reps first. Increase only after all prescribed sets reach the ceiling at the same load with at least two reps left. The 10% step cap, recovery settings and rank thresholds are design choices.</p>" +
      refs
        .map(
          ([n, url, t]) =>
            `<h3 class="gap"><a target="_blank" rel="noopener" href="${typeof url === "number" ? "https://pubmed.ncbi.nlm.nih.gov/" + url + "/" : url}">${n} ↗</a></h3><p>${t}</p>`,
        )
        .join(""),
  );
}
function boot(value) {
  which = 0;
  try {
    const v = value || unwrap(bridge.load()),
      j = v ? migrate(v) : initial();
    if (!validSnapshot(j)) throw Error("Invalid journal");
    db = j;
    loading = false;
    unsaved = false;
    render();
  } catch (e) {
    loading = true;
    $("main").innerHTML =
      "<section><h2>Could not open journal</h2><p>" +
      esc(e.message) +
      "</p>" +
      button("Saved versions", "historyList()") +
      "</section>";
    console.error(e);
  }
}
bridge.ready.then(()=>boot()).catch(e=>{$("main").textContent=e.message});

async function removeWebPhoto(k){try{unwrap(await bridge.photo(k,"delete"));photos()}catch(e){notify(e.message)}}
async function decodePhoto(file){if(window.createImageBitmap){try{return await createImageBitmap(file)}catch{}}const url=URL.createObjectURL(file);try{const im=new Image();await new Promise((yes,no)=>{im.onload=yes;im.onerror=()=>no(Error("Photo format unsupported"));im.src=url});return im}finally{URL.revokeObjectURL(url)}}
