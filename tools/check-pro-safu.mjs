import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
});
const url = `${process.env.PRO_SAFU_BASE || "http://127.0.0.1:4189"}/events/pro-safu/`;
const cards = page.locator(".js-event-card:visible");
const ids = () => cards.evaluateAll((items) => items.map((item) => item.dataset.recordId));
const choose = async (name, value) => {
  const root = page.locator(`.js-topic:has([name="${name}"])`);
  await root.locator(".js-topic-trigger").click();
  await root.locator(".js-topic-option").filter({ hasText: value }).click();
  await root.locator(".js-topic-trigger").press("Escape");
};
try {
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  // Общая cookie-панель не относится к макету; закрываем её в тестовом контексте.
  const cookieChoice = page.locator(".js-cookie-banner-choice").last();
  if (await cookieChoice.isVisible()) await cookieChoice.click();
  await page.waitForFunction(() => document.querySelector(".js-catalog")?.dataset.initialized);
  assert.equal(await cards.count(), 9);
  const first = await ids();
  await page.getByRole("button", { name: "Следующая страница", exact: true }).click();
  assert.equal(await cards.count(), 6);
  assert.equal(
    (await ids()).some((id) => first.includes(id)),
    false,
  );
  await page.getByRole("button", { name: "Предыдущая страница", exact: true }).click();
  assert.deepEqual(await ids(), first);
  await choose("profile", "Гуманитарный");
  assert.equal(await cards.count(), 2);
  await choose("format", "Профессиональная проба");
  assert.equal(await cards.count(), 0);
  assert.equal(await page.locator(".js-empty").isVisible(), true);
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  assert.equal(await cards.count(), 9);
  await choose("sort", "Сначала новые");
  assert.equal((await ids())[0], "15");
  await page.locator(".js-search").fill("инженерная");
  assert.equal(await cards.count(), 3);
  await page.locator(".js-search-clear").click();
  assert.equal(await cards.count(), 9);
  await page.locator(".js-search").fill("Несуществующее мероприятие");
  assert.equal(await cards.count(), 0);
  await page.locator(".js-search").fill("<тест>");
  assert.equal(await page.locator(".js-search").getAttribute("aria-invalid"), "true");
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  const trigger = page.locator('.js-topic:has([name="profile"]) .js-topic-trigger');
  await trigger.focus();
  await trigger.press("ArrowDown");
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await trigger.press("Escape");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  await page.locator(".js-filter-toggle").click();
  assert.equal(await page.locator(".filters__fields").isVisible(), false);
  await page.locator(".js-filter-toggle").click();
  // Запрос и выбранный фильтр сохраняются при смене диапазона.
  await page.locator(".js-search").fill("интеллект");
  await choose("profile", "Информационный");
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await cards.count(), 2);
  await page.getByRole("button", { name: "Следующая страница", exact: true }).click();
  assert.equal((await ids())[0], "7");
  await page.setViewportSize({ width: 1920, height: 1080 });
  // Первая запись теперь описывает нейрофизиологический мастер-класс.
  assert.equal(await cards.count(), 8);
  assert.equal(await page.locator(".js-search").inputValue(), "интеллект");
  assert.equal(await page.locator('[name="profile"]').inputValue(), "Информационный");
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  await page.locator('[name="sort"]').evaluate((input) => {
    input.form.reset();
  });
  // Обычное взаимодействие с фильтрами на телефоне, без меню демонстрации.
  await page.setViewportSize({ width: 390, height: 900 });
  await choose("profile", "Гуманитарный");
  await choose("profile", "Инженерный");
  assert.equal(await page.locator('[name="profile"]').inputValue(), "Гуманитарный,Инженерный");
  assert.match(await page.locator(".js-results-count").textContent(), /3 мероприятия/);
  await choose("format", "Профессиональная проба");
  assert.equal(await page.locator(".js-empty").isVisible(), true);
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  assert.equal(await cards.count(), 2);
  assert.equal(await page.locator('[name="profile"]').inputValue(), "");
  assert.equal(await page.locator('[name="format"]').inputValue(), "");
  const departmentTrigger = page.locator('.js-topic:has([name="department"]) .js-topic-trigger');
  await departmentTrigger.click();
  const dropdown = await page.locator("#pro-safu-department").boundingBox();
  const filterBox = await page.locator(".js-filters").boundingBox();
  assert.ok(
    dropdown.x >= filterBox.x && dropdown.x + dropdown.width <= filterBox.x + filterBox.width,
  );
  await departmentTrigger.press("Escape");
  await page.locator(".js-filter-toggle").click();
  assert.equal(await page.locator(".filters__fields").isVisible(), false);
  await page.locator(".js-filter-toggle").click();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.locator(".js-demo-menu summary").click();
  for (const state of ["default", "hover", "focus", "filled", "empty", "invalid", "select"]) {
    await page.locator(`.js-demo-state[data-state="${state}"]`).click();
    if (state === "empty" || state === "invalid") assert.equal(await cards.count(), 0);
    if (state === "invalid")
      assert.equal(await page.locator(".js-search").getAttribute("aria-invalid"), "true");
    if (state === "select") assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  }
  await page.locator('.js-demo-state[data-state="default"]').click();
  await page.locator(".js-demo-menu summary").click();
  const widths = [
    320, 360, 390, 480, 575, 576, 577, 672, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200,
    1201, 1300, 1399, 1400, 1401, 1600, 1920, 2560,
  ];
  const report = [];
  await mkdir("screenshots/pro-safu", { recursive: true });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    // matchMedia.change доставляется после изменения viewport; ждём обновлённую выдачу.
    await expect(cards).toHaveCount(width <= 576 ? 2 : width <= 992 ? 4 : 9);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() =>
      Promise.all([...document.images].map((image) => image.decode().catch(() => {}))),
    );
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete && image.naturalWidth > 0),
    );
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      images: [...document.images]
        .filter((img) => !img.complete || !img.naturalWidth)
        .map((img) => img.src),
      geometry: Object.fromEntries(
        [
          ".hero__card",
          ".hero__title",
          ".hero__picture",
          ".event-about__inner",
          ".event-panel--outcomes",
          ".admission-step__list",
          ".catalog",
          ".event-card",
          ".contacts",
        ].map((selector) => {
          const el = document.querySelector(selector);
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return [
            selector,
            {
              x: r.x,
              y: r.y + scrollY,
              width: r.width,
              height: r.height,
              color: style.color,
              background: style.backgroundColor,
              fontSize: style.fontSize,
              lineHeight: style.lineHeight,
            },
          ];
        }),
      ),
    }));
    assert.equal(result.overflow, false, `Переполнение ${width}`);
    if (width === 390) {
      const filterGeometry = await page.locator(".js-filters").evaluate((form) => {
        const outer = form.getBoundingClientRect();
        return [".filters__search", ".filters__heading", ".filters__fields", ".button--reset"].map(
          (selector) => {
            const box = form.querySelector(selector).getBoundingClientRect();
            return {
              selector,
              left: box.left - outer.left,
              right: outer.right - box.right,
              width: box.width,
            };
          },
        );
      });
      for (const field of filterGeometry) {
        assert.equal(field.left, 16, `${field.selector}: левый отступ на 390`);
        assert.equal(field.right, 16, `${field.selector}: правый отступ на 390`);
        assert.equal(field.width, 326, `${field.selector}: ширина на 390`);
      }
      assert.equal(
        await page
          .locator(".filters__heading")
          .evaluate((element) => getComputedStyle(element).color),
        "rgb(11, 45, 78)",
      );
      assert.equal(
        await page
          .locator(".filters__input")
          .evaluate((element) => getComputedStyle(element).fontWeight),
        "500",
      );
      result.filters = filterGeometry;
      await page
        .locator(".js-filters")
        .screenshot({ path: "screenshots/pro-safu/filters-390.png" });
    }
    assert.deepEqual(result.images, [], `Изображения ${width}`);
    assert.equal(await cards.count(), width <= 576 ? 2 : width <= 992 ? 4 : 9);
    // Прямые размеры и координаты трёх кадров, без накопления округлённых высот.
    // Название новой первой карточки добавляет одну строку (28px) к каталогу.
    const expected = {
      1920: {
        ".hero__card": [100, 314, 1720, 468],
        ".event-about__inner": [100, 862, 1720, 416],
        ".event-panel--outcomes": [100, 1358, 1720, 400],
        ".catalog": [100, 2274, 1720, 2030],
        ".contacts": [0, 4384, 1920, 290],
      },
      768: {
        ".hero__card": [16, 200, 736, 902],
        ".event-about__inner": [32, 1162, 704, 814],
        ".event-panel--outcomes": [32, 2036, 704, 404],
        ".catalog": [32, 3424, 704, 1722],
        ".contacts": [0, 5206, 768, 494],
      },
      390: {
        ".hero__card": [16, 240, 358, 793],
        ".event-about__inner": [16, 1093, 358, 1087],
        ".event-panel--outcomes": [16, 2240, 358, 604],
        ".catalog": [16, 3868, 358, 1740],
        ".contacts": [0, 5668, 390, 534],
      },
    }[width];
    if (expected)
      for (const [selector, values] of Object.entries(expected)) {
        const actual = result.geometry[selector];
        ["x", "y", "width", "height"].forEach((key, index) =>
          assert.ok(
            Math.abs(actual[key] - values[index]) <= 1,
            `${width} ${selector} ${key}: ${actual[key]} / ${values[index]}`,
          ),
        );
      }
    report.push({ width, ...result });
    if ([1920, 768, 390].includes(width)) {
      await page.screenshot({
        path: `screenshots/pro-safu/page-${width}.png`,
        fullPage: true,
        style: ".demo-menu-anchor { visibility: hidden; }",
      });
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(
    "screenshots/pro-safu/verification.json",
    JSON.stringify({ widths, errors, report }, null, 2),
  );
  console.log(`ПроСАФУ: каталог и адаптивы проверены на ${widths.length} ширинах`);
} finally {
  await browser.close();
}
