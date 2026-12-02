import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.COOKIE_BASE_URL || "http://127.0.0.1:4191";
const directory = "screenshots/cookie-banner";
const key = "safu-cookie-consent-v1";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
const measurements = {};
page.on("pageerror", (error) => errors.push({ url: page.url(), message: error.message }));
const go = async (path = "/") => {
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => document.fonts.ready);
};
const measure = () =>
  page.locator(".cookie-banner__panel").evaluate((panel) => {
    const rect = (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x,
        y,
        width,
        height,
        font: style.fontFamily,
        weight: style.fontWeight,
        size: style.fontSize,
        lineHeight: style.lineHeight,
        color: style.color,
        background: style.backgroundColor,
        borderLeft: style.borderLeftWidth,
        borderTop: style.borderTopWidth,
        borderColor: style.borderColor,
        padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
        gap: style.gap,
        decoration: style.textDecorationLine,
      };
    };
    return {
      panel: rect(panel),
      title: rect(panel.querySelector(".cookie-banner__title")),
      description: rect(panel.querySelector(".cookie-banner__description")),
      link: rect(panel.querySelector(".cookie-banner__link")),
      actions: rect(panel.querySelector(".cookie-banner__actions")),
      accept: rect(panel.querySelector(".cookie-banner__accept")),
      necessary: rect(panel.querySelector(".cookie-banner__necessary")),
      scrollWidth: panel.scrollWidth,
      clientWidth: panel.clientWidth,
      fontLoaded: document.fonts.check('500 16px "Montserrat"', "Принять все"),
    };
  });

try {
  await mkdir(directory, { recursive: true });
  for (const [name, viewport] of Object.entries({
    desktop: { width: 1920, height: 900 },
    mobile: { width: 390, height: 733 },
  })) {
    await page.setViewportSize(viewport);
    await go();
    measurements[name] = await measure();
    await page.locator(".cookie-banner__panel").screenshot({ path: `${directory}/${name}.png` });
    await page.screenshot({ path: `${directory}/${name}-page.png` });
  }
  await writeFile(`${directory}/measurements.json`, JSON.stringify(measurements, null, 2));
  console.log(
    "Измерения Figma:",
    JSON.stringify(
      Object.fromEntries(
        Object.entries(measurements).map(([k, v]) => [
          k,
          { panel: v.panel, description: v.description, actions: v.actions },
        ]),
      ),
    ),
  );

  // Две кнопки сохраняют разные значения, переживающие загрузку и переход между страницами.
  for (const value of ["all", "necessary"]) {
    await page.evaluate((key) => localStorage.removeItem(key), key);
    await go();
    await page.locator(`[data-cookie-consent="${value}"]`).click();
    assert.equal(await page.locator(".js-cookie-banner").isVisible(), false);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), value);
    await go("/science/");
    assert.equal(await page.locator(".js-cookie-banner").isVisible(), false);
    await page.reload();
    assert.equal(await page.locator(".js-cookie-banner").isVisible(), false);
  }
  await page.evaluate((key) => localStorage.setItem(key, "invalid"), key);
  await go();
  assert.equal(await page.locator(".js-cookie-banner").isVisible(), true);

  // Повторная загрузка скрипта не навешивает второй обработчик.
  await page.evaluate(() => {
    window.cookieTestWrites = 0;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      window.cookieTestWrites++;
      return original.apply(this, args);
    };
  });
  await page.addScriptTag({ url: `${base}/assets/js/cookie-banner.js` });
  await page.locator(".cookie-banner__accept").click();
  assert.equal(await page.evaluate(() => window.cookieTestWrites), 1);
  await page.evaluate((key) => localStorage.removeItem(key), key);
  await go();

  // Цвета состояний — из Figma, подчёркивание убрано по запросу пользователя.
  await page.setViewportSize({ width: 1920, height: 900 });
  for (const [selector, pressed] of [
    [".cookie-banner__accept", "rgb(35, 66, 96)"],
    [".cookie-banner__necessary", "rgb(182, 192, 202)"],
  ]) {
    const button = page.locator(selector);
    await button.hover();
    await page.waitForTimeout(350);
    assert.equal(
      await button.evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(0, 174, 239)",
    );
    assert.equal(
      await button.evaluate((el) => getComputedStyle(el).textDecorationLine),
      "none",
    );
    await page.mouse.down();
    await page.waitForTimeout(350);
    assert.equal(await button.evaluate((el) => getComputedStyle(el).backgroundColor), pressed);
    assert.equal(await button.evaluate((el) => getComputedStyle(el).textDecorationLine), "none");
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  await page.locator(".cookie-banner__link").focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await page.locator(".cookie-banner__accept").evaluate((el) => el === document.activeElement),
    true,
  );
  assert.notEqual(
    await page
      .locator(".cookie-banner__accept")
      .evaluate((el) => getComputedStyle(el).outlineStyle),
    "none",
  );
  await page.keyboard.press("Tab");
  assert.equal(
    await page.locator(".cookie-banner__necessary").evaluate((el) => el === document.activeElement),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".js-cookie-banner").isVisible(), true);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), "necessary");
  await page.evaluate((key) => localStorage.removeItem(key), key);
  await go();

  const widths = [
    320, 390, 500, 575, 576, 577, 767, 768, 769, 800, 991, 992, 993, 1199, 1200, 1201, 1399, 1400,
    1401, 1440, 1441, 1920, 2560,
  ];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const data = await measure();
    assert.ok(
      data.panel.x >= 0 && data.panel.x + data.panel.width <= width + 1,
      `Границы ${width}`,
    );
    assert.equal(data.scrollWidth, data.clientWidth, `Горизонтальное переполнение ${width}`);
    assert.ok(data.panel.y >= 15, `Высота ${width}`);
    assert.ok(
      data.necessary.x + data.necessary.width <= data.panel.x + data.panel.width,
      `Кнопки ${width}`,
    );
  }
  for (const viewport of [
    { width: 320, height: 400 },
    { width: 800, height: 300 },
  ]) {
    await page.setViewportSize(viewport);
    await page.locator(".cookie-banner__necessary").scrollIntoViewIfNeeded();
    const box = await page.locator(".cookie-banner__necessary").boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, "Кнопка доступна в низком окне");
    await page.screenshot({ path: `${directory}/short-${viewport.width}.png` });
  }

  const pages = JSON.parse(await readFile("ui/data/pages.json", "utf8"));
  await page.setViewportSize({ width: 390, height: 733 });
  for (const entry of pages) {
    await go(entry.url);
    assert.equal(await page.locator(".js-cookie-banner").count(), 1, entry.id);
    assert.equal(
      await page.locator('script[src$="assets/js/cookie-banner.js"]').count(),
      1,
      entry.id,
    );
    assert.equal(await page.locator(".js-cookie-banner").isVisible(), true, entry.id);
    const data = await measure();
    assert.equal(data.panel.width, 358, entry.id);
    assert.equal(data.scrollWidth, data.clientWidth, entry.id);
  }
  await go("/ui/");
  assert.equal(await page.locator(".js-cookie-banner").count(), 0);
  await page.addScriptTag({ url: `${base}/assets/js/cookie-banner.js` });

  // Проверяем отдельно отказ чтения, записи и самого доступа к localStorage.
  for (const failure of ["read", "write", "access"]) {
    const isolated = await browser.newContext();
    await isolated.addInitScript(
      ({ failure, key }) => {
        if (failure === "access")
          Object.defineProperty(window, "localStorage", {
            get() {
              throw new DOMException("Denied", "SecurityError");
            },
          });
        else
          Storage.prototype[failure === "read" ? "getItem" : "setItem"] = function () {
            throw new DOMException("Denied", "SecurityError");
          };
      },
      { failure, key },
    );
    const blocked = await isolated.newPage();
    const failures = [];
    blocked.on("pageerror", (error) => failures.push(error.message));
    await blocked.goto(base + "/science/");
    assert.equal(await blocked.locator(".js-cookie-banner").isVisible(), true);
    await blocked.locator(".cookie-banner__necessary").click();
    assert.equal(await blocked.locator(".js-cookie-banner").isVisible(), false);
    assert.deepEqual(failures, []);
    await isolated.close();
  }
  await writeFile(
    `${directory}/verification.json`,
    JSON.stringify(
      {
        date: "2026-12-02",
        pages: pages.map((p) => p.url),
        widths,
        errors,
        measurements,
        behavior: "passed",
      },
      null,
      2,
    ),
  );
  assert.deepEqual(errors, []);
  for (const [name, expected] of Object.entries({
    desktop: { x: 100, y: 591, width: 1720, height: 238 },
    mobile: { x: 16, y: 215, width: 358, height: 502 },
  })) {
    for (const [property, value] of Object.entries(expected))
      assert.ok(
        Math.abs(measurements[name].panel[property] - value) <= 1,
        `${name} ${property}: ${measurements[name].panel[property]} вместо ${value}`,
      );
  }
  console.log(
    `Cookie: пройдены ${pages.length} страниц, ${widths.length} ширины, состояния, клавиатура и хранилище.`,
  );
} finally {
  await context.close();
  await browser.close();
}
