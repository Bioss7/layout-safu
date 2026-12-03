import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.SEARCH_BASE_URL || "http://127.0.0.1:4193";
const directory = "screenshots/header-search";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
await context.addInitScript(() => localStorage.setItem("safu-cookie-consent-v1", "necessary"));
const page = await context.newPage();
const errors = [];
const measurements = {};
page.on("pageerror", (error) => errors.push(error.message));
const open = () => page.locator('[data-header-toggle="search"]').click();
const input = page.locator(".js-header-query");
const submit = () => input.press("Enter");
const count = page.locator(".js-header-search-count");
const cards = page.locator(".js-header-result:visible");
const go = async (path = "/") => {
  await page.goto(base + path);
  await page.evaluate(() => document.fonts.ready);
};
try {
  await mkdir(directory, { recursive: true });
  if (process.argv.includes("--before")) {
    for (const width of [1920, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await go();
      await open();
      await page.screenshot({ path: `${directory}/before-${width}.png` });
    }
  }
  await page.setViewportSize({ width: 1920, height: 900 });
  await go();
  const url = page.url();
  await open();
  assert.equal(await page.locator(".js-header-search-submit").isVisible(), true);
  assert.equal(await page.locator("main").isVisible(), true);
  assert.equal(await cards.count(), 0);
  await submit();
  assert.equal(await count.isVisible(), false);
  await input.fill("школа");
  assert.equal(await cards.count(), 0, "Ввод не запускает выдачу");
  await page.locator(".js-header-search-submit").click();
  await page.waitForFunction(
    () => document.querySelector("#header-search").getAttribute("aria-busy") === "false",
  );
  assert.equal(await page.locator("main").isVisible(), false);
  assert.equal(await page.locator("footer").isVisible(), true);
  assert.equal(await page.locator("footer").evaluate((el) => el.inert), false);
  assert.equal(await cards.count(), 4);
  assert.match(await count.textContent(), /Найдено: [5-9]/);
  const firstTitle = await cards.first().locator(".header-panels__result-title").textContent();
  await page.locator('.js-search-page[data-page="2"]').click();
  assert.notEqual(
    await cards.first().locator(".header-panels__result-title").textContent(),
    firstTitle,
  );
  await page.locator(".js-sort-trigger").click();
  await page.locator('[data-search-sort="date"]').click();
  assert.equal(await page.locator('.js-search-page[aria-current="page"]').textContent(), "01");
  const dates = await cards.locator("time").evaluateAll((els) => els.map((el) => el.dateTime));
  assert.deepEqual(dates, [...dates].sort().reverse());
  await page.locator(".js-sort-trigger").click();
  await page.keyboard.press("Escape");
  assert.equal(await input.isVisible(), true, "Escape сначала закрывает сортировку");
  assert.equal(await page.locator(".js-sort-menu").isVisible(), false);
  await input.fill("несуществующий запрос <script>");
  await submit();
  await page.waitForFunction(
    () => document.querySelector("#header-search").getAttribute("aria-busy") === "false",
  );
  assert.equal(await cards.count(), 0);
  assert.equal(
    await page.locator(".js-search-empty-query").textContent(),
    "несуществующий запрос <script>",
  );
  assert.equal(await page.locator(".js-search-previous").isDisabled(), true);
  assert.equal(await page.locator(".js-search-next").isDisabled(), true);
  assert.equal(page.url(), url);
  await page.locator(".js-header-clear").click();
  assert.equal(await page.locator("main").isVisible(), true);
  assert.equal(await count.isVisible(), false);
  await input.fill("школа");
  await submit();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  assert.equal(await input.isVisible(), false, "Закрытый поиск не получает позднюю выдачу");
  assert.equal(
    await page
      .locator('[data-header-toggle="search"]')
      .evaluate((el) => el === document.activeElement),
    true,
  );

  for (const width of [1920, 1440, 1200, 992, 768, 576, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await go();
    await open();
    if ([1920, 390].includes(width))
      await page.screenshot({ path: `${directory}/initial-${width}.png` });
    await input.fill("школа");
    await submit();
    await page.waitForFunction(
      () => document.querySelector("#header-search").getAttribute("aria-busy") === "false",
    );
    assert.equal(await cards.count(), 4);
    measurements[width] = await page.evaluate(() => {
      const read = (selector) => {
        const el = document.querySelector(selector);
        const rect = el.getBoundingClientRect();
        const css = getComputedStyle(el);
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: css.color,
          background: css.backgroundColor,
          font: css.font,
          gap: css.gap,
          padding: css.padding,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        panel: read("#header-search"),
        form: read(".js-header-search-form"),
        toolbar: read(".header-panels__search-toolbar"),
        card: read(".js-header-result:not([hidden])"),
        text: read(".js-header-result:not([hidden]) .header-panels__result-text"),
      };
    });
    assert.equal(measurements[width].overflow, false, `Переполнение при ${width}px`);
    if ([1920, 390].includes(width)) {
      const expected =
        width === 1920
          ? { formHeight: 50, toolbarY: 352, cardY: 414, cardWidth: 1720, cardHeight: 204 }
          : { formHeight: 75, toolbarY: 219, cardY: 277, cardWidth: 358, cardHeight: 336 };
      const actual = measurements[width];
      for (const [value, target] of [
        [actual.form.height, expected.formHeight],
        [actual.toolbar.y, expected.toolbarY],
        [actual.card.y, expected.cardY],
        [actual.card.width, expected.cardWidth],
        [actual.card.height, expected.cardHeight],
      ])
        assert.ok(
          Math.abs(value - target) < 1,
          `Геометрия Figma при ${width}px: ${value} / ${target}`,
        );
      assert.equal(await page.locator(".search-input__icon").isVisible(), false);
    }
    if ([1920, 390].includes(width)) {
      await page
        .locator("#header-search")
        .screenshot({ path: `${directory}/results-${width}.png` });
      await page.screenshot({ path: `${directory}/results-page-${width}.png`, fullPage: true });
      await input.fill("Поступление 2027 нет");
      await submit();
      await page.waitForFunction(
        () => document.querySelector("#header-search").getAttribute("aria-busy") === "false",
      );
      await page.locator("#header-search").screenshot({ path: `${directory}/empty-${width}.png` });
    }
  }
  for (const path of [
    "/",
    "/science/",
    "/schoolchildren/",
    "/events/",
    "/questions-and-answers/",
  ]) {
    await go(path);
    await page.evaluate(() => scrollTo(0, 500));
    const scroll = await page.evaluate(() => scrollY);
    await page.locator('[data-header-toggle="search"]').evaluate((el) => el.click());
    await input.fill("школа");
    await submit();
    await page.waitForFunction(
      () => document.querySelector("#header-search").getAttribute("aria-busy") === "false",
    );
    await page.keyboard.press("Escape");
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - scroll) < 2);
    await page.locator('[data-header-toggle="menu"]').click();
    assert.equal(await page.locator('[data-header-panel="menu"]').isVisible(), true);
    assert.equal(await page.locator("footer").isVisible(), false);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("main").isVisible(), true);
  }
  assert.deepEqual(errors, []);
  await writeFile(`${directory}/measurements.json`, JSON.stringify(measurements, null, 2));
  console.log("Поиск: сценарии, геометрия Figma, адаптивы 320–1920px, пять страниц — OK");
} finally {
  await browser.close();
}
