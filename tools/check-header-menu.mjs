import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.MENU_BASE_URL || "http://127.0.0.1:4193";
const directory = "screenshots/header-menu";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
await context.addInitScript(() => localStorage.setItem("safu-cookie-consent-v1", "necessary"));
const page = await context.newPage();
const errors = [];
const measurements = {};
page.on("pageerror", (error) => errors.push(error.message));
const open = () => page.locator('[data-header-toggle="menu"]').click();
const section = (name) => page.locator(`[data-header-section="${name}"]`);
const go = async (path = "/") => {
  await page.goto(base + path);
  await page.evaluate(() => document.fonts.ready);
};
const desktopLinks = [
  "О САФУ: миссия и история",
  "Руководство",
  "Структура университета",
  "Программа развития САФУ / Стратегический технологический проект",
  "Документы",
  "Сведения об образовательной организации",
  "Контакты и справочная информация",
];
const mobileLinks = [
  "Университет",
  "О САФУ: миссия и история",
  "Стратегический технологический проект",
  "Программа развития САФУ",
  "Структура и филиалы",
  "Документы",
  "Сведения об ОО",
];
try {
  await mkdir(directory, { recursive: true });
  if (process.argv.includes("--before")) {
    for (const [width, height] of [
      [1920, 978],
      [390, 984],
    ]) {
      await page.setViewportSize({ width, height });
      await go();
      await open();
      await page.screenshot({ path: `${directory}/before-${width}.png` });
    }
  }
  for (const width of [1920, 1440, 1200, 992, 769, 768, 767, 576, 390, 320, 2200]) {
    await page.setViewportSize({ width, height: width <= 768 ? 984 : 978 });
    await go();
    await open();
    assert.equal(await page.locator("main").isVisible(), false);
    assert.equal(await page.locator("footer").isVisible(), false);
    assert.equal(await section("university").getAttribute("aria-expanded"), "true");
    const labels = await page
      .locator("#header-university .header-panels__submenu-link:visible")
      .allTextContents();
    assert.deepEqual(
      labels.map((label) => label.replace(/\s+/g, " ").trim()),
      width <= 768 ? mobileLinks : desktopLinks,
    );
    assert.match(await section("life").textContent(), /Студенческая жизнь/);
    measurements[width] = await page.evaluate(() => {
      const read = (selector) => {
        const el = [...document.querySelectorAll(selector)].find(
          (node) => node.getClientRects().length,
        );
        const rect = el.getBoundingClientRect();
        const css = getComputedStyle(el);
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          background: css.backgroundColor,
          font: css.font,
          gap: css.gap,
          padding: css.padding,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        header: read(".header"),
        menu: read(".header-panels__menu-list"),
        university: read('[data-header-section="university"]'),
        life: read('[data-header-section="life"]'),
        submenu: read("#header-university"),
        first: read(
          "#header-university .header-panels__submenu-list:not([hidden]) .header-panels__submenu-link",
        ),
      };
    });
    assert.equal(measurements[width].overflow, false, `${width}: переполнение документа`);
    if ([1920, 390].includes(width)) {
      const m = measurements[width];
      const expected =
        width === 1920
          ? [
              [m.header.height, 142],
              [m.menu.x, 100],
              [m.menu.y, 198],
              [m.university.width, 418],
              [m.university.height, 80],
              [m.life.height, 113],
              [m.submenu.x, 598],
              [m.submenu.y, 198],
              [m.first.y, 278],
              [m.first.height, 40],
            ]
          : [
              [m.header.height, 112],
              [m.menu.x, 16],
              [m.menu.y, 144],
              [m.university.width, 358],
              [m.university.height, 56],
              [m.life.height, 81],
              [m.submenu.y, 257],
              [m.first.y, 273],
              [m.first.height, 39],
            ];
      for (const [actual, target] of expected)
        assert.ok(Math.abs(actual - target) < 1, `${width}: ${actual} / ${target}`);
      await page.screenshot({ path: `${directory}/menu-${width}.png` });
    }
    for (const name of ["science", "education", "life", "international", "forall"]) {
      await section(name).click();
      assert.equal(await section(name).getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator(`[data-header-submenu="${name}"]`).isVisible(), true);
      assert.equal(await page.locator('[data-header-submenu="university"]').isVisible(), false);
    }
    if (width <= 768) {
      await section("forall").click();
      assert.equal(await section("forall").getAttribute("aria-expanded"), "false");
      await section("branches").click();
      assert.equal(await page.locator("#header-branches").isVisible(), true);
    }
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("main").isVisible(), true);
    assert.equal(
      await page
        .locator('[data-header-toggle="menu"]')
        .evaluate((el) => el === document.activeElement),
      true,
    );
  }
  await page.setViewportSize({ width: 390, height: 733 });
  await go();
  await open();
  await section("science").click();
  await page.setViewportSize({ width: 1200, height: 900 });
  assert.equal(await section("science").getAttribute("aria-expanded"), "true");
  await page.locator(".js-header-close:visible").click();
  assert.equal(await page.locator("main").isVisible(), true);
  await page.setViewportSize({ width: 390, height: 733 });
  await open();
  await section("branches").click();
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-header-section="university"]').getAttribute("aria-expanded") ===
      "true",
  );
  assert.equal(await section("university").getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  for (const path of ["/", "/science/", "/schoolchildren/", "/events/"]) {
    await go(path);
    await open();
    await page.locator('[data-header-toggle="search"]').click();
    assert.equal(await page.locator(".js-header-query").isVisible(), true);
    await page.locator('[data-header-toggle="menu"]').click();
    assert.equal(await section("university").isVisible(), true);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(errors, []);
  await writeFile(`${directory}/measurements.json`, JSON.stringify(measurements, null, 2));
  console.log(
    "Меню: состав ссылок, геометрия Figma, 320–2200px, аккордеон, закрытие и переключение поиска — OK",
  );
} finally {
  await browser.close();
}
