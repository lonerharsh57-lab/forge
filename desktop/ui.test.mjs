import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch({
  args: process.env.CI ? [] : c.args,
  executablePath: process.env.CI ? "/usr/bin/google-chrome" : await c.executablePath(),
});
try {
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.log(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => {
    window.forgeDesktop = {
      load: () => ({
        ok: true,
        value: JSON.parse(localStorage.getItem("journal") || "null"),
      }),
      save: (d) => {
        localStorage.setItem("journal", JSON.stringify(d));
        return { ok: true };
      },
      history: () => ({ ok: true, value: [] }),
    };
  });
  page.setDefaultTimeout(30000);
  await page.goto(pathToFileURL(resolve("index.html")).href);
  let run = (s) => page.evaluate(s),
    click = async (name) =>
      ((await page.locator("dialog").isVisible())
        ? page.locator("dialog")
        : page
      )
        .getByRole("button", { name, exact: true })
        .first()
        .click({noWaitAfter:true}),
    fill = (name, v) => page.locator("dialog [name=" + name + "]").fill(v + "");
  for (let width of [390, 900, 1440]) {
    await page.setViewportSize({ width, height: 880 });
    for (let i = 0; i < 6; i++) {
      await page.locator("nav button").nth(i).click({noWaitAfter:true});
      assert.equal(await run("page"), i);
      assert.ok((await run("document.body.scrollWidth")) <= width);
    }
  }
  await run("day=shift(-dow(today()));go(1)");
  await click("Start");
  for (let k of [
    "warm-up",
    "working",
    "working",
    "drop",
    "superset a",
    "superset b",
  ]) {
    await click("Set");
    await fill("k", 15);
    await fill("r", 9);
    await page.selectOption("[name=kind]", k);
    await click("Log set");
  }
  await click("Edit set");
  await fill("r", 11);
  await click("Update set");
  assert.equal(await run("D().sets[0].r"), 11);
  await click("Delete set");
  await click("Delete set");
  await click("Pause");
  await click("Resume");
  await page.reload();
  assert.equal(await run("day=shift(-dow(today()));go(1);D().sets.length"), 5);
  assert.ok(await run("D().started"));
  await click("Swap");
  await page
    .locator("dialog")
    .getByText("Swap", { exact: true })
    .first()
    .click({noWaitAfter:true});
  await click("Exercises");
  await click("Custom exercise");
  await fill("name", "Custom row");
  await click("Save");
  await click("Exercises");
  await click("Repeat this weekday");
  assert.equal(await run("db.routines[0].at(-1)"), 59);
  await click("Finish");
  assert.equal(await run("stats.overall.count"), 1);
  await click("Nutrition");
  await click("Log food");
  await page.locator("dialog .line").first().click({noWaitAfter:true});
  await fill("g", 100);
  await click("Save");
  assert.equal(await run("totals(eaten(day),food)[0]"), 379);
  await click("Save as recipe");
  await fill("name", "Breakfast");
  await click("Save");
  await click("Budget meal");
  await click("Add to plan");
  assert.equal(await run("D().food.length"), 5);
  await click("250 ml");
  assert.equal(await run("D().water"), 250);
  await click("Progress");
  await click("Weigh in");
  await fill("value", 58);
  await click("Save");
  await click("Physique");
  await click("back");
  await run(
    'document.querySelector(".zone").dispatchEvent(new MouseEvent("click"))',
  );
  assert.ok(await run("focus"));
  await click("Settings");
  await click("Change split");
  await page.selectOption("[name=split]", "4");
  await click("Apply split");
  assert.equal(await run("db.week[0]"), "upper");
  await click("Edit");
  await page.selectOption("[name=unit]", "lb");
  await click("Save");
  assert.equal(await run("p.unit"), "lb");
  await page
    .locator('[aria-label="Read backup"]')
    .setInputFiles({
      name: "journal.json",
      mimeType: "application/json",
      buffer: Buffer.from(await run("JSON.stringify(initial())")),
    });
  await page.selectOption("[name=mode]", "replace");
  await page.check("[type=checkbox]");
  await click("Apply");
  assert.equal(await run("dates().length"), 0);
  assert.deepEqual(errors, []);
  console.log("Offline renderer flows passed");
} finally {
  await browser.close();
}
