import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/scientists/", import.meta.url);
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32"
    ? {
        executablePath:
          process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
          "C:/Program Files/Google/Chrome/Application/chrome.exe",
      }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const requests = [];
const metrics = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => requests.push({ method: request.method(), url: request.url() }));
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    errors.push(response.status() + " " + response.url());
});

// Дожидается ресурсов страницы и закрывает только служебные элементы для эталонного снимка.
async function ready() {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
}

// Выбирает пункт реальным кликом и проверяет состояние комбобокса.
async function choose(name, value) {
  const field = page
    .locator(".js-topic")
    .filter({ has: page.locator('input[name="' + name + '"]') });
  await field.locator(".js-topic-trigger").click();
  await field.locator('[data-value="' + value + '"]').click();
  await field.locator(".js-topic-trigger").press("Escape");
}

// Читает ФИО показанных карточек, чтобы проверить сортировку и смену страницы.
async function names() {
  return page.locator(".js-catalog-cards .js-person-name").allTextContents();
}

try {
  await mkdir(output, { recursive: true });
  await page.goto(base + "/scientists/", { waitUntil: "networkidle" });
  await ready();
  await page.locator(".js-demo-menu").evaluate((node) => {
    node.hidden = true;
  });
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 36 ученых");
  assert.equal(await page.locator(".js-person-card").count(), 6);
  assert.equal(await page.locator(".js-page-prev").isDisabled(), true);
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "02");
  assert.notDeepEqual(await names(), Array(6).fill("Панкратов Евгений Владимирович"));

  const recordIds = new Set();

  for (let number = 1; number <= 6; number += 1) {
    await page.locator('.js-page-list [data-page="' + number + '"]').click();

    for (const id of await page
      .locator(".js-person-card")
      .evaluateAll((cards) => cards.map((card) => card.dataset.id))) {
      assert.equal(recordIds.has(id), false, "Запись повторяется на разных страницах");
      recordIds.add(id);
    }
  }

  assert.equal(recordIds.size, 36);
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  assert.equal(await page.locator('[data-id="36"] .person-card__placeholder').isVisible(), true);

  // Доходит до последней страницы только через доступные кнопки навигации.
  for (let step = 0; step < 70 && !(await page.locator(".js-page-next").isDisabled()); step++) {
    await page.locator(".js-page-list button:visible").last().click();
  }
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "06");
  assert.equal(await page.locator(".js-person-card").count(), 6);

  const search = page.locator(".js-search");
  await search.fill("  ПАНКРАТОВ  ");
  await search.press("Enter");
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "01");
  assert.ok((await names()).every((name) => name.includes("Панкратов")));
  await search.fill("несуществующий ученый 123");
  await search.press("Enter");
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  await page.locator(".js-search-clear").click();
  await choose("direction", "environment");
  await choose("department", "natural");
  await choose("degree", "doctor");
  await choose("supervisor", "yes");
  const filtered = await page.locator(".js-catalog-count").textContent();
  assert.ok(!filtered.includes("36") && !filtered.includes("Найдено: 0"));
  assert.ok(
    (await page.locator(".js-person-degree").allTextContents()).every(
      (value) => value === "Доктор наук",
    ),
  );
  assert.equal(
    await page.locator(".js-person-tag:visible").count(),
    await page.locator(".js-person-card").count(),
  );
  await page.locator(".js-filters button[type=reset]").click();
  await choose("sort", "name-asc");
  let actual = await names();
  assert.deepEqual(
    actual,
    [...actual].sort((a, b) => a.localeCompare(b, "ru")),
  );
  await choose("sort", "name-desc");
  actual = await names();
  assert.deepEqual(
    actual,
    [...actual].sort((a, b) => b.localeCompare(a, "ru")),
  );

  // Полный сброс обязан очистить также поиск и сортировку, находящиеся вне формы фильтров.
  await search.fill("Арктические экосистемы");
  await page.locator(".catalog__submit").click();
  await choose("direction", "environment");
  await page.locator(".js-filters button[type=reset]").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await page.locator('[name="sort"]').inputValue(), "");
  assert.equal(await page.locator('[name="direction"]').inputValue(), "");
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 36 ученых");
  assert.deepEqual(await names(), Array(6).fill("Панкратов Евгений Владимирович"));

  await search.fill("Нет такого ученого");
  await page.locator(".catalog__submit").click();
  await page.locator(".js-catalog-reset").click();
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), false);
  assert.equal(await search.inputValue(), "");
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 36 ученых");

  await search.fill("арктические экосистемы");
  await search.press("Enter");
  assert.ok(!/Найдено: 0/.test(await page.locator(".js-catalog-count").textContent()));
  await page.locator(".js-search-clear").click();
  const combo = page.getByRole("combobox", { name: "Научное направление", exact: true });
  await combo.focus();
  await combo.press("ArrowDown");
  assert.equal(await combo.getAttribute("aria-expanded"), "true");
  await combo.press("End");
  await combo.press("Enter");
  assert.equal(await page.locator('input[name="direction"]').inputValue(), "humanities");
  await combo.press("Escape");
  assert.equal(await combo.getAttribute("aria-expanded"), "false");
  await combo.click();
  await page.locator(".catalog__count").click();
  assert.equal(await combo.getAttribute("aria-expanded"), "false");
  await page.locator(".js-filters button[type=reset]").click();
  await page.locator(".js-filters-toggle").click();

  // Изменение ширины не должно сбрасывать запрос, фильтры, сортировку и страницу.
  await choose("sort", "name-desc");
  await search.fill("Панкратов");
  await search.press("Enter");
  await page.locator(".js-page-next").click();
  await page.setViewportSize({ width: 390, height: 1080 });
  assert.equal(await search.inputValue(), "Панкратов");
  assert.equal(await page.locator('[name="sort"]').inputValue(), "name-desc");
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "02");
  assert.equal(await page.locator(".js-person-card").count(), 6);
  await page.locator(".js-filters button[type=reset]").click();
  assert.equal(await page.locator("#scientists-filter-fields").isVisible(), false);
  await page.locator(".js-filters-toggle").click();

  // На телефоне номера сокращаются как в Figma, но последняя страница остаётся доступной.
  assert.deepEqual(await page.locator(".js-page-list button:visible").allTextContents(), [
    "01",
    "02",
    "03",
    "06",
  ]);
  assert.equal(await page.locator(".pagination__ellipsis").textContent(), "...");
  await page.locator('.js-page-list [data-page="6"]').click();
  assert.deepEqual(await page.locator(".js-page-list button:visible").allTextContents(), [
    "01",
    "04",
    "05",
    "06",
  ]);
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  await page.setViewportSize({ width: 768, height: 1080 });
  assert.equal(await page.locator(".js-page-list button:visible").count(), 6);
  await page.locator(".js-filters button[type=reset]").click();

  await page.locator(".js-demo-menu").evaluate((node) => {
    node.hidden = false;
  });
  for (const state of ["filled", "select", "results", "empty", "default"]) {
    await page.locator(".js-demo-menu summary").click();
    await page.locator('.js-demo-state[data-state="' + state + '"]').click();
    await page.waitForTimeout(30);
    if (state === "empty") assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
    if (state === "select") assert.equal(await combo.getAttribute("aria-expanded"), "true");
  }
  await page.locator(".js-demo-menu").evaluate((node) => {
    node.hidden = true;
  });

  const widths = [
    ...new Set([
      320,
      390,
      480,
      640,
      800,
      1024,
      1280,
      1440,
      1441,
      1600,
      1920,
      2048,
      ...[576, 768, 992, 1200, 1400].flatMap((width) => [width - 1, width, width + 1]),
    ]),
  ].sort((a, b) => a - b);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(base + "/scientists/", { waitUntil: "networkidle" });
    await ready();
    await page.locator(".js-demo-menu").evaluate((node) => {
      node.hidden = true;
    });
    // Согласие на cookies хранится только в изолированном тестовом профиле.
    const accept = page.locator(".cookie-banner button").first();
    if (await accept.isVisible()) await accept.click();
    const row = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
      const style = (selector) => {
        const s = getComputedStyle(document.querySelector(selector));
        return {
          color: s.color,
          background: s.backgroundColor,
          font: s.fontFamily,
          size: s.fontSize,
          lineHeight: s.lineHeight,
        };
      };
      return {
        width: innerWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        header: box(".header"),
        hero: box(".hero"),
        search: box(".catalog__search"),
        filters: box(".filters"),
        toolbar: box(".catalog__toolbar"),
        card: box(".person-card"),
        photo: box(".person-card__media"),
        pagination: box(".js-pagination"),
        footer: box(".footer"),
        titleStyle: style(".hero__title"),
        cardStyle: style(".person-card"),
        images: [...document.querySelectorAll("main img")].map((image) => ({
          src: image.getAttribute("src"),
          loaded: image.complete && image.naturalWidth > 0,
          width: image.width,
          height: image.height,
        })),
      };
    });
    assert.equal(row.overflow, false, "Переполнение при " + width);
    assert.equal(await page.locator(".js-person-card").count(), 6, "Число карточек при " + width);
    assert.ok(
      row.images.every((image) => image.loaded),
      "Ресурсы при " + width,
    );

    if ([1920, 768, 390].includes(width)) {
      const expected = {
        1920: { left: 100, search: 1720, card: 634.5, photo: 120, filter: 415 },
        768: { left: 32, search: 704, card: 704, photo: 120, filter: 704 },
        390: { left: 16, search: 358, card: 358, photo: 358, filter: 358 },
      }[width];

      assert.equal(row.search.x, expected.left, "Поля поиска при " + width);
      assert.equal(row.search.width, expected.search, "Ширина поиска при " + width);
      assert.equal(row.card.width, expected.card, "Ширина карточки при " + width);
      assert.equal(row.photo.width, expected.photo, "Фотография при " + width);
      assert.equal(row.filters.width, expected.filter, "Фильтры при " + width);
    }

    assert.ok(row.pagination.width > 0, "Пагинация видима при " + width);
    if ([1920, 768, 390].includes(width)) {
      const expected = {
        1920: { hero: 544, search: 604, filters: 712, card: 818, footer: 1850 },
        768: { hero: 406, search: 438, filters: 518, card: 1042, footer: 2986 },
        390: { hero: 400, search: 432, filters: 572, card: 1136, footer: 5168 },
      }[width];

      // Общая шапка подключается без изменений; её отличие учитывается отдельно от каталога.
      const sourceHeaderHeight = width === 1920 ? 168 : 112;
      const headerDifference = row.header.height - sourceHeaderHeight;

      for (const key of ["search", "filters", "card", "footer"])
        assert.ok(
          Math.abs(row[key].y - headerDifference - expected[key]) <= 1,
          key + " y относительно шапки при " + width + ": " + row[key].y,
        );

      assert.ok(
        Math.abs(row.hero.bottom - headerDifference - expected.hero) <= 1,
        "Нижняя граница hero относительно шапки при " + width,
      );
      row.headerDifferenceFromFigma = headerDifference;
      assert.equal(
        row.cardStyle.background,
        width === 390 ? "rgb(255, 255, 255)" : "rgba(255, 255, 255, 0.5)",
      );
    }
    metrics.push(row);
    if ([1920, 768, 390].includes(width)) {
      await page.screenshot({
        path: fileURLToPath(new URL(width + ".png", output)),
        fullPage: true,
      });
    }
  }

  // Длинный контент должен переноситься и увеличивать карточку без горизонтального переполнения.
  for (const width of [320, 390, 768, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.evaluate(() => {
      document.querySelector(".js-person-name").textContent =
        "Оченьдлиннаяфамилияучёного Александр-Константин Владимирович";
      document.querySelector(".js-person-department").textContent =
        "Междисциплинарный научно-исследовательский центр изучения природных ресурсов и экосистем Арктической зоны";
    });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      "Длинный контент при " + width,
    );
  }

  assert.deepEqual(errors, [], "Ошибки браузера и загрузки ресурсов");
  assert.ok(
    requests.every((request) => request.method === "GET"),
    "Демо не отправляет формы",
  );
  await writeFile(
    new URL("verification.json", output),
    JSON.stringify({ widths, errors, metrics }, null, 2),
  );
  console.log("Каталог ученых: поведение, ресурсы и " + widths.length + " ширин проверены.");
} finally {
  await browser.close();
}
