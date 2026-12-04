import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

assert.ok(
  existsSync(new URL("../vacancies/index.html", import.meta.url)),
  "Страница вакансий создана",
);

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/vacancies/", import.meta.url);
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32"
    ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const metrics = [];
const writes = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("request", (request) => {
  if (request.method() !== "GET") writes.push(request.method() + " " + request.url());
});
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base)) errors.push(response.url());
});

// Выбирает значение настоящими кликами и закрывает мультиселект клавишей Escape.
async function choose(name, value) {
  const field = page.locator(".js-topic").filter({ has: page.locator(`input[name="${name}"]`) });
  await field.locator(".js-topic-trigger").click();
  await field.locator(`[data-value="${value}"]`).click();
  await field.locator(".js-topic-trigger").press("Escape");
}

// Применяет доступное состояние демоменю без подмены поведения каталога.
async function demo(state) {
  await page.evaluate((value) => {
    document
      .querySelector(".js-catalog")
      .dispatchEvent(new CustomEvent("catalog:demo-search", { detail: { state: value } }));
  }, state);
}

try {
  await mkdir(output, { recursive: true });
  await page.goto(base + "/vacancies/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".js-demo-menu").evaluate((node) => (node.hidden = true));
  await page
    .locator(".cookie-banner")
    .evaluateAll((nodes) => nodes.forEach((node) => (node.hidden = true)));
  assert.match(await page.locator(".js-catalog-count").textContent(), /86/);
  assert.equal(await page.locator(".js-vacancy-card").count(), 6);
  assert.equal(await page.locator(".js-page-prev").isDisabled(), true);
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator('.pagination__button[aria-current="page"]').textContent(), "02");
  const search = page.locator(".js-search");
  await search.fill("педагог");
  await search.press("Enter");
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  assert.equal(await page.locator(".js-vacancy-card").count(), 4);
  await choose("employment", "permanent");
  await choose("city", "arkhangelsk");
  await choose("direction", "education");
  assert.equal(await page.locator(".js-vacancy-card").count(), 4);
  await page.locator(".js-filters-toggle").click();
  assert.equal(await page.locator('[name="employment"]').inputValue(), "permanent");
  assert.equal(await page.locator(".js-filters-toggle").getAttribute("aria-expanded"), "false");
  await page.locator(".js-filters-toggle").click();
  await page.locator(".js-catalog-reset").first().click();
  assert.equal(await search.inputValue(), "");
  assert.match(await page.locator(".js-catalog-count").textContent(), /86/);
  await choose("sort", "salary");
  const salaries = await page
    .locator(".js-vacancy-card")
    .evaluateAll((nodes) => nodes.map((node) => Number(node.dataset.salary)));
  assert.deepEqual(
    salaries,
    [...salaries].sort((a, b) => b - a),
  );
  await choose("sort", "newest");
  const dates = await page
    .locator(".js-vacancy-card")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.date));
  assert.deepEqual(dates, [...dates].sort().reverse());
  await search.fill("несуществующая вакансия");
  await search.press("Enter");
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  await page.locator(".js-catalog-empty .js-catalog-reset").click();
  await search.fill("педагог");
  await search.press("Enter");
  await demo("error");
  assert.equal(await page.locator(".js-catalog-error").isVisible(), true);
  await page.locator(".js-catalog-retry").click();
  assert.equal(await search.inputValue(), "педагог");
  assert.equal(await page.locator(".js-vacancy-card").count(), 4);

  // Снимает все макетные состояния и измеряет геометрию в координатах документа.
  for (const width of [1920, 768, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    for (const state of [
      "default",
      "empty",
      "error",
      "filters-collapsed",
      "sort",
      "results",
      "select",
      "filled",
    ]) {
      await demo("default");
      await demo(state);
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.activeElement?.blur());
      await page.waitForTimeout(200);
      await page.screenshot({
        path: fileURLToPath(new URL(`${state}-${width}.png`, output)),
        fullPage: true,
      });
      const boxes = await page.evaluate(() =>
        Object.fromEntries(
          [
            ".hero",
            ".hero__title",
            ".catalog__search",
            ".filters",
            ".catalog__toolbar",
            ".js-vacancy-card",
            ".js-pagination",
            ".js-catalog-empty",
            ".js-catalog-error",
            ".footer",
          ].map((selector) => {
            const node = document.querySelector(selector);
            if (!node) return [selector, null];
            const box = node.getBoundingClientRect();
            const css = getComputedStyle(node);
            return [
              selector,
              {
                x: box.x,
                y: box.y + scrollY,
                width: box.width,
                height: box.height,
                display: css.display,
                font: css.fontFamily,
                fontSize: css.fontSize,
                lineHeight: css.lineHeight,
                color: css.color,
                background: css.backgroundColor,
              },
            ];
          }),
        ),
      );
      // Ожидания прочитаны из Figma; высота общей шапки учитывается отдельным сдвигом.
      const shift = boxes[".hero"].y - (width === 1920 ? 168 : 112);
      const expected = {
        1920: {
          search: [100, 604, 1720, 48],
          filters: [100, 712, 415, 338],
          card: [535, 818, 1285, 160],
          pagination: [995.5, 1970, 364, 40],
          footer: 2070,
        },
        768: {
          search: [32, 368, 704, 48],
          filters: [32, 448, 704, 338],
          card: [32, 920, 704, 250],
          pagination: [202, 2672, 364, 40],
          footer: 2758,
        },
        390: {
          search: [16, 428, 358, 108],
          filters: [16, 568, 358, 322],
          card: [16, 1052, 358, 290],
          pagination: [35, 3088, 320, 40],
          footer: 3176,
        },
      }[width];
      function assertBox(selector, values) {
        const box = boxes[selector];
        for (const [index, property] of ["x", "y", "width", "height"].entries()) {
          const value = values[index] + (property === "y" ? shift : 0);
          assert.ok(
            Math.abs(box[property] - value) <= 1,
            width +
              " " +
              state +
              " " +
              selector +
              " " +
              property +
              ": " +
              box[property] +
              " ≠ " +
              value,
          );
        }
      }
      if (state === "default") {
        assertBox(".catalog__search", expected.search);
        assertBox(".filters", expected.filters);
        assertBox(".js-vacancy-card", expected.card);
        assertBox(".js-pagination", expected.pagination);
        assert.ok(Math.abs(boxes[".footer"].y - expected.footer - shift) <= 1);
      }
      if (state === "empty" || state === "error") {
        const stateGeometry = {
          1920: { x: 535, y: 712, width: 1285, empty: 200, error: 200 },
          768: { x: 32, y: 818, width: 704, empty: 200, error: 232 },
          390: { x: 16, y: 914, width: 358, empty: 256, error: 288 },
        }[width];
        const selector = state === "empty" ? ".js-catalog-empty" : ".js-catalog-error";
        assertBox(selector, [
          stateGeometry.x,
          stateGeometry.y,
          stateGeometry.width,
          stateGeometry[state],
        ]);
      }
      metrics.push({ width, state, boxes, sharedHeaderShift: shift });
    }
  }

  // Проверяет границы медиазапросов и промежуточные ширины без горизонтальной прокрутки.
  await demo("default");
  const widths = [
    ...new Set([
      320,
      390,
      480,
      640,
      880,
      1100,
      1300,
      1600,
      1920,
      2200,
      ...[390, 576, 768, 992, 1200, 1400, 1440].flatMap((width) => [width - 1, width, width + 1]),
    ]),
  ].sort((a, b) => a - b);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `Нет переполнения при ${width}px: ${overflow}`);

    // Состояние панели не меняет padding и горизонтальное положение заголовка со стрелкой.
    const readFilters = () =>
      page.locator(".filters").evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
          titleX: node.querySelector(".filters__title").getBoundingClientRect().x,
          chevronX: node.querySelector(".filters__chevron").getBoundingClientRect().x,
          height: node.getBoundingClientRect().height,
        };
      });
    const expanded = await readFilters();
    await page.locator(".js-filters-toggle").click();
    const collapsed = await readFilters();
    const expectedPadding = width <= 576 ? "16px" : "24px";
    assert.deepEqual(expanded.padding, Array(4).fill(expectedPadding), `Padding при ${width}px`);
    assert.deepEqual(collapsed.padding, expanded.padding, `Padding закрытой панели при ${width}px`);
    assert.equal(collapsed.titleX, expanded.titleX, `Заголовок не сдвигается при ${width}px`);
    assert.equal(collapsed.chevronX, expanded.chevronX, `Стрелка не сдвигается при ${width}px`);
    assert.equal(collapsed.height, width <= 576 ? 58 : 74);
    await page.locator(".js-filters-toggle").click();
  }
  await search.fill("Очень длинное значение поиска ".repeat(7));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.setViewportSize({ width: 390, height: 844 });
  await demo("default");
  const trigger = page
    .locator(".js-topic")
    .filter({ has: page.locator('[name="employment"]') })
    .locator(".js-topic-trigger");
  await trigger.focus();
  await trigger.press("ArrowDown");
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await trigger.press("Escape");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  await demo("default");
  // Повторная загрузка компонентов сохраняет одну инициализацию и один шаг пагинации.
  for (const name of ["topic-select", "filters", "catalog", "pagination", "demo-menu"]) {
    await page.addScriptTag({ url: base + "/vacancies/assets/js/" + name + ".js?repeat=1" });
  }
  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator('.pagination__button[aria-current="page"]').textContent(), "02");
  await page.locator(".js-catalog").evaluate((node) => node.remove());
  for (const name of ["topic-select", "filters", "catalog", "pagination"]) {
    await page.addScriptTag({ url: base + "/vacancies/assets/js/" + name + ".js?missing=1" });
  }
  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  await writeFile(
    new URL("metrics.json", output),
    JSON.stringify({ widths, metrics, errors }, null, 2),
  );
  console.log(`Каталог вакансий: сценарии и ${widths.length} ширин проверены.`);
} finally {
  await browser.close();
}
