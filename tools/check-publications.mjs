import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/publications/", import.meta.url);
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
const mutations = [];
const metrics = [];
const appliedMetrics = [];
const stateMetrics = [];

page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    errors.push(`${response.status()} ${response.url()}`);
});
page.on("request", (request) => {
  if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url());
});

// Выбирает значение реальным взаимодействием с локально адаптированным комбобоксом.
async function choose(key, value) {
  const field = page
    .locator(".js-catalog-filters:visible .js-topic")
    .filter({ has: page.locator(`[data-filter="${key}"]`) });

  await field.locator(".js-topic-trigger").click();
  await field.locator(`.js-topic-option[data-value="${value}"]`).click();
  await field.locator(".js-topic-trigger").press("Escape");
}

// Снимает названия только текущей выдачи, исключая невидимые template.
async function titles() {
  return page.locator(".js-catalog-results .js-card-title").allTextContents();
}

// Сбрасывает текущую вкладку штатной кнопкой формы.
async function reset() {
  await page.locator('.js-catalog-filters:visible button[type="reset"]').click();
}

// Вызывает состояние тем же событием, которое использует служебное меню.
async function demo(state) {
  await page.locator(".js-catalog").evaluate((root, name) => {
    root.dispatchEvent(new CustomEvent("catalog:demo-search", { detail: { state: name } }));
  }, state);
}

// В кадрах1934:3360/3654 состояние заменяет выдачу целиком, без пустой панели сортировки сверху.
async function assertStatePlacement(selector) {
  assert.equal(await page.locator(".catalog__toolbar").isVisible(), false);
  assert.equal(await page.locator(".js-catalog-active").isVisible(), false);

  const coordinates = await page.locator(selector).evaluate((panel) => ({
    actual: panel.getBoundingClientRect().top,
    expected: document.querySelector(".catalog__layout").getBoundingClientRect().top,
  }));

  assert.ok(
    Math.abs(coordinates.actual - coordinates.expected) <= 1,
    "Панель состояния должна начинаться на уровне каталога (допуск1px)",
  );
}

// Убирает указатель с контролов и дожидается переходов после изменения состояния или вкладки.
async function screenshot(name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  await page.screenshot({ path: fileURLToPath(new URL(name, output)), fullPage: true });
}

// Проверяет внутренние интервалы компактного примененного поиска по кадрам1934:3257/3263.
async function assertAppliedGeometry(tab) {
  const boxes = await page.evaluate(() => {
    const selectors = [
      ".catalog__search-field",
      ".js-catalog-active",
      ".catalog__active-block .js-catalog-reset",
      ".js-catalog-count",
      ".js-catalog-results > li",
    ];

    return selectors.map((selector) => {
      const box = document.querySelector(selector).getBoundingClientRect();

      return { x: box.x, y: box.y + scrollY, width: box.width, height: box.height };
    });
  });

  const expectedHeights = [48, 16, 40, 20, tab === "publications" ? 296 : 376];

  boxes.forEach((box, index) => {
    assert.ok(
      Math.abs(box.height - expectedHeights[index]) <= 1,
      `Неверная высота элемента${index} компактного поиска`,
    );

    if (index > 0) {
      const previous = boxes[index - 1];

      assert.ok(
        Math.abs(box.y - previous.y - previous.height - 16) <= 1,
        `Между элементами${index - 1}/${index} требуется16px`,
      );
    }
  });

  appliedMetrics.push({ state: `${tab}-applied-390`, boxes });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  await page.screenshot({
    path: fileURLToPath(new URL(`${tab}-applied-fragment-390.png`, output)),
    clip: {
      x: 0,
      y: boxes[0].y - 16,
      width: 390,
      height: boxes.at(-1).y + boxes.at(-1).height - boxes[0].y + 32,
    },
  });
}

// Контрольные размеры берутся из состояний Figma, а не из текущих стилей.
async function assertStateGeometry(tab, state, width) {
  const panel = page.locator(state === "empty" ? ".js-catalog-empty" : ".js-catalog-error");
  const panelBox = await panel.boundingBox();
  const actionBox = await panel.locator(".catalog__state-action").boundingBox();
  const filterBox = await page.locator(".js-catalog-sidebar").boundingBox();
  const mobile = width === 390;
  const expectedPanelHeight = mobile ? (state === "empty" ? 208 : 236) : 176;
  const expectedActionWidth = mobile ? 326 : state === "empty" ? 200 : 270;
  let expectedFilterHeight = tab === "publications" ? 640 : 494;

  if (width === 768 && tab === "publications") expectedFilterHeight = 528;
  if (mobile) expectedFilterHeight = tab === "publications" ? 624 : 526;

  assert.ok(Math.abs(panelBox.height - expectedPanelHeight) <= 1, `${tab}/${state}: высота панели`);
  assert.ok(Math.abs(actionBox.width - expectedActionWidth) <= 1, `${tab}/${state}: ширина кнопки`);
  assert.equal(actionBox.height, 48);
  assert.ok(
    Math.abs(filterBox.height - expectedFilterHeight) <= 1,
    `${tab}/${state}: высота фильтров`,
  );

  if (width === 1920) {
    const bottom = await page
      .locator(".section--catalog")
      .evaluate((node) => Number.parseFloat(getComputedStyle(node).paddingBottom));
    assert.equal(bottom, tab === "publications" ? 92 : 88);
  }

  stateMetrics.push({ tab, state, width, panelBox, actionBox, filterBox });
}

try {
  await mkdir(output, { recursive: true });
  await page.goto(base + "/publications/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    document.querySelectorAll(".js-demo-menu, .cookie-banner").forEach((node) => {
      node.hidden = true;
    });
  });

  const search = page.locator(".js-catalog-query");
  const count = page.locator(".js-catalog-count");

  assert.equal(await count.textContent(), "Найдено: 86");
  assert.equal(await page.locator(".catalog__toolbar").isVisible(), true);
  assert.equal(await page.locator(".js-catalog-results > li").count(), 5);
  assert.equal(await page.locator(".js-page-prev").isDisabled(), true);
  const initialIds = await page
    .locator(".js-catalog-results > li")
    .evaluateAll((items) => items.map((item) => item.dataset.id));

  await page.locator(".js-page-next").click();
  const nextIds = await page
    .locator(".js-catalog-results > li")
    .evaluateAll((items) => items.map((item) => item.dataset.id));
  assert.equal(
    nextIds.some((id) => initialIds.includes(id)),
    false,
  );

  await search.fill("  ИССЛЕДОВАНИЕ ЭКОСИСТЕМ АРКТИКИ  ");
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "02");
  await search.press("Enter");
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "01");
  assert.ok((await titles()).every((title) => title === "Исследование экосистем Арктики"));
  assert.equal(await page.locator(".js-catalog-active").isVisible(), false);

  await page.locator('.js-catalog-tab[data-tab="patents"]').click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await count.textContent(), "Найдено: 15");
  assert.equal(await page.locator(".js-catalog-results > li").count(), 4);
  await choose("type", "software");
  const patentCount = await count.textContent();
  assert.notEqual(patentCount, "Найдено: 15");
  assert.ok(
    (await page.locator(".js-catalog-results .js-card-type").allTextContents()).every(
      (value) => value === "Свидетельство о регистрации программы для ЭВМ",
    ),
  );

  await page.locator('.js-catalog-tab[data-tab="publications"]').click();
  assert.match(await search.inputValue(), /ИССЛЕДОВАНИЕ/);
  assert.ok((await titles()).every((title) => title === "Исследование экосистем Арктики"));
  await page.locator(".js-search-clear").click();
  assert.equal(await count.textContent(), "Найдено: 86");

  await choose("journal", "vak");
  assert.ok(
    (await page.locator(".js-catalog-results .js-card-journal").allTextContents()).every(
      (value) => value === "ВАК",
    ),
  );
  await choose("author", "petrov");
  assert.ok(
    (await page.locator(".js-catalog-results .js-card-author:visible").allTextContents()).every(
      (value) => value === "Петров П.П.",
    ),
  );
  assert.equal(await page.locator(".js-catalog-active .catalog__chip").count(), 2);
  await page.locator(".catalog__active-block .js-catalog-reset").click();
  assert.equal(await count.textContent(), "Найдено: 86");
  assert.equal(await page.locator(".js-catalog-active").isVisible(), false);
  assert.equal(
    await page.locator('.js-catalog-filters:visible [data-filter="journal"]').inputValue(),
    "",
  );
  assert.equal(
    await page.locator('.js-catalog-filters:visible [data-filter="author"]').inputValue(),
    "",
  );

  const sort = page.locator(".js-topic").filter({ has: page.locator(".js-catalog-sort") });
  await sort.locator(".js-topic-trigger").click();
  await sort.locator('[data-value="title-desc"]').click();
  const actual = await titles();
  assert.deepEqual(
    actual,
    [...actual].sort((a, b) => b.localeCompare(a, "ru")),
  );

  await reset();
  await page.locator(".js-catalog-filters:visible .js-calendar").evaluate((calendar) => {
    calendar.dispatchEvent(
      new CustomEvent("calendar:change", {
        bubbles: true,
        detail: { from: "2026-11-15", to: "2026-11-15" },
      }),
    );
  });
  assert.equal(await count.textContent(), "Найдено: 5");
  await page.locator(".js-catalog-active .catalog__chip").click();
  assert.equal(await count.textContent(), "Найдено: 86");

  await search.fill("НЕТ ТАКОЙ ПУБЛИКАЦИИ 123");
  await search.press("Enter");
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  await assertStatePlacement(".js-catalog-empty");
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  await page.locator(".js-catalog-empty .js-catalog-reset").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await count.textContent(), "Найдено: 86");

  await demo("error");
  assert.equal(await page.locator(".js-catalog-error").isVisible(), true);
  await assertStatePlacement(".js-catalog-error");
  await page.locator(".js-catalog-retry").click();
  assert.equal(await page.locator(".js-catalog-error").isVisible(), false);
  assert.equal(await count.textContent(), "Найдено: 86");

  await choose("type", "article");
  const filteredCount = await count.textContent();
  await page.locator('.js-catalog-tab[data-tab="patents"]').click();
  assert.equal(await count.textContent(), patentCount);
  await page.locator('.js-catalog-tab[data-tab="patents"]').press("ArrowLeft");
  assert.equal(await count.textContent(), filteredCount);
  assert.equal(
    await page.locator('.js-catalog-tab[data-tab="publications"]').getAttribute("aria-selected"),
    "true",
  );
  await reset();

  for (const width of [
    1920, 1600, 1440, 1401, 1400, 1399, 1300, 1201, 1200, 1199, 1100, 993, 992, 991, 880, 769, 768,
    767, 640, 577, 576, 575, 480, 390, 360, 320,
  ]) {
    await page.setViewportSize({ width, height: 1080 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );

    metrics.push({ width, overflow });
    assert.equal(overflow, false, `Горизонтальное переполнение на ${width}px`);

    if ([1920, 768, 390].includes(width)) {
      for (const tab of ["publications", "patents"]) {
        await page.locator(`.js-catalog-tab[data-tab="${tab}"]`).click();
        await reset();
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((image) => image.decode()));
        });
        await screenshot(`${tab}-${width}.png`);
        await demo("results");
        assert.equal(
          await search.inputValue(),
          tab === "publications" ? "Arctic" : "нитронафталин",
        );
        assert.equal(await count.textContent(), "Найдено: 1");
        assert.equal(
          await page
            .locator('.js-catalog-filters:not([hidden]) [data-filter="author"]')
            .inputValue(),
          "ivanov",
        );
        assert.equal(await page.locator(".js-catalog-results > li").count(), 1);
        assert.equal(await page.locator(".js-catalog-active").textContent(), "Автор: Иванов И.И.");
        assert.equal(
          await page
            .locator(".js-catalog")
            .evaluate((root) => root.classList.contains("catalog--applied-preview")),
          true,
        );
        assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), width > 576);
        assert.equal(await page.locator(".js-catalog-submit").isVisible(), width > 576);

        if (width === 390) await assertAppliedGeometry(tab);

        await screenshot(`${tab}-applied-${width}.png`);
        await demo("empty");
        assert.equal(await search.inputValue(), "");
        assert.equal(await count.textContent(), "Найдено: 0");
        assert.equal(await page.locator(".js-pagination").isVisible(), false);
        assert.equal(
          await page.locator(".catalog__toolbar").isVisible(),
          tab === "publications" && width === 768,
        );
        await assertStateGeometry(tab, "empty", width);
        await screenshot(`${tab}-empty-${width}.png`);
        await demo("default");
        await demo("error");
        assert.equal(
          await count.textContent(),
          tab === "publications" ? "Найдено: 86" : "Найдено: 15",
        );
        assert.equal(await page.locator(".js-pagination").isVisible(), false);
        assert.equal(
          await page.locator(".catalog__toolbar").isVisible(),
          tab === "publications" && width === 768,
        );
        await assertStateGeometry(tab, "error", width);
        await screenshot(`${tab}-error-${width}.png`);
        await reset();
      }
    }
  }

  // Обычное взаимодействие возвращает полные демоданные и снимает компактное оформление.
  await page.setViewportSize({ width: 390, height: 1080 });
  await page.locator('.js-catalog-tab[data-tab="publications"]').click();
  await demo("results");
  await search.press("Enter");
  assert.equal(await count.textContent(), "Найдено: 5");
  assert.equal(
    await page
      .locator(".js-catalog")
      .evaluate((root) => root.classList.contains("catalog--applied-preview")),
    false,
  );
  assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), true);
  assert.equal(await page.locator(".js-catalog-submit").isVisible(), true);
  await demo("results");
  await search.fill("Арктики");
  assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), true);
  await search.press("Enter");
  assert.equal(await count.textContent(), "Найдено: 27");
  await reset();

  // Переходы из компактного поиска должны снова показывать управляемые поля обеих вкладок.
  for (const tab of ["publications", "patents"]) {
    await page.locator(`.js-catalog-tab[data-tab="${tab}"]`).click();

    for (const state of ["calendar-day", "calendar-month", "calendar-year"]) {
      await demo("results");
      assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), false);
      await demo(state);
      assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), true);
      assert.equal(
        await page.locator(".js-catalog-filters:not([hidden]) .js-calendar-popup").isVisible(),
        true,
      );
      assert.equal(
        await page
          .locator(".js-catalog")
          .evaluate((root) => root.classList.contains("catalog--applied-preview")),
        false,
      );
      await page.keyboard.press("Escape");
    }

    await demo("results");
    await demo("filters-collapsed");
    assert.equal(await page.locator(".js-catalog-sidebar").isVisible(), true);
    assert.equal(
      await page
        .locator(".js-catalog-filters:not([hidden]) .js-filters-toggle")
        .getAttribute("aria-expanded"),
      "false",
    );
    assert.equal(
      await page
        .locator(".js-catalog-sidebar")
        .evaluate((node) => node.classList.contains("filters--collapsed")),
      true,
    );
    await demo("default");
  }

  await page.locator('.js-catalog-tab[data-tab="publications"]').click();

  // Сворачивание сохраняется при смене вкладки; оболочка получает состояние активной формы.
  for (const width of [1920, 768, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await demo("filters-collapsed");
    assert.equal(
      await page
        .locator(".js-catalog-sidebar")
        .evaluate((node) => node.classList.contains("filters--collapsed")),
      true,
    );
    const height = await page
      .locator(".js-catalog-sidebar")
      .evaluate((node) => node.getBoundingClientRect().height);
    const expectedHeight = width === 1920 ? 74 : width === 768 ? 76 : 60;

    assert.ok(
      Math.abs(height - expectedHeight) <= 1,
      `Свёрнутые фильтры: ожидалась высота${expectedHeight}px`,
    );
    await screenshot(`publications-collapsed-${width}.png`);
  }

  await page.locator('.js-catalog-tab[data-tab="patents"]').click();
  assert.equal(
    await page
      .locator(".js-catalog-sidebar")
      .evaluate((node) => node.classList.contains("filters--collapsed")),
    false,
  );
  await page.locator('.js-catalog-tab[data-tab="publications"]').click();
  assert.equal(
    await page
      .locator(".js-catalog-sidebar")
      .evaluate((node) => node.classList.contains("filters--collapsed")),
    true,
  );

  // Счётчики проверяют переносы и активную вкладку, не меняя фактическое количество записей.
  for (const name of ["counts-one", "counts-mixed", "counts-large"]) {
    await demo(name);
    const selected = name === "counts-large" ? "patents" : "publications";

    assert.equal(
      await page.locator('.js-catalog-tab[aria-selected="true"]').getAttribute("data-tab"),
      selected,
    );
    assert.equal(
      await page
        .locator('.js-catalog-tab[data-tab="publications"] .js-catalog-tab-count')
        .textContent(),
      name === "counts-one" ? "1" : "1\u00a0000",
    );
    await screenshot(`${name}-390.png`);
  }

  await demo("calendar-range");
  assert.equal(
    await page.locator('.js-catalog-tab[aria-selected="true"]').getAttribute("data-tab"),
    "patents",
  );
  assert.equal(await count.textContent(), "Найдено: 4");
  await page.keyboard.press("Escape");
  await reset();

  // Реальный клик меню должен показать контрол даже из верхней части мобильной страницы.
  const menuPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  menuPage.on("pageerror", (error) => errors.push("Меню календаря: " + error.message));

  for (const name of ["calendar-range", "calendar-day", "calendar-month", "calendar-year"]) {
    await menuPage.goto(base + "/publications/", { waitUntil: "networkidle" });
    await menuPage.addStyleTag({ content: ".cookie-banner { display: none !important; }" });
    await menuPage.locator(".js-demo-menu > summary").click();
    await menuPage.locator(`.js-demo-state[data-state="${name}"]`).click();

    const popup = menuPage.locator(".js-catalog-filters:visible .js-calendar-popup");
    await popup.waitFor({ state: "visible" });
    const box = await popup.boundingBox();

    assert.ok(box.y >= 8 && box.y + box.height <= 836);

    if (name === "calendar-range") {
      assert.equal(await menuPage.locator(".js-calendar-from").inputValue(), "10.11.2026");
      assert.equal(await menuPage.locator(".js-calendar-to").inputValue(), "24.11.2026");
      assert.equal(await popup.locator(".calendar__summary").textContent(), "10 ноя — 24 ноя 2026");
      await popup.screenshot({
        path: fileURLToPath(new URL("state-review-calendar-range-after-390.png", output)),
      });
    }

    await popup.press("Escape");
    assert.equal(await popup.isVisible(), false);
  }

  await menuPage.close();

  // Повторная загрузка компонентов не должна удваивать обработчики пользовательских действий.
  const componentNames = ["topic-select", "filters", "catalog", "pagination", "demo-menu"];

  for (const name of componentNames) {
    const source = await readFile(
      new URL(`../publications/assets/js/${name}.js`, import.meta.url),
      "utf8",
    );

    await page.addScriptTag({ content: source });
  }

  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  const trigger = page.locator(".js-catalog-filters:visible .js-topic-trigger").first();

  await trigger.click();
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await trigger.press("Escape");

  // Те же файлы безопасно подключаются в документ без соответствующих компонентов.
  const blank = await browser.newPage();

  blank.on("pageerror", (error) => errors.push("Без компонента: " + error.message));
  await blank.setContent("<!doctype html><html lang='ru'><body><main></main></body></html>");

  for (const name of componentNames) {
    const source = await readFile(
      new URL(`../publications/assets/js/${name}.js`, import.meta.url),
      "utf8",
    );

    await blank.addScriptTag({ content: source });
  }

  await blank.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await blank.close();

  assert.deepEqual(mutations, [], "Демокаталог отправил данные по сети");
  assert.deepEqual(errors, [], "Ошибка браузера или загрузки ресурсов");
  await writeFile(
    new URL("runtime.json", output),
    JSON.stringify({ metrics, appliedMetrics, stateMetrics, errors, mutations }, null, 2),
  );
  console.log(
    "Каталог публикаций: поиск, фильтры, вкладки, сортировка, пагинация и состояния проверены.",
  );
} finally {
  await browser.close();
}
