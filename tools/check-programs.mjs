import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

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
const page = await browser.newPage({ viewport: { width: 768, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const programs = Array.from({ length: 15 }, (_, index) => ({
  id: index + 1,
  title: "Программа " + String(15 - index).padStart(2, "0"),
  direction: "Направление",
  area: index < 8 ? "Гуманитарные науки" : "Технические науки",
  level: index % 2 ? "Магистратура" : "Бакалавриат",
  exam: index % 2 ? ["Физика"] : ["Математика", "Русский язык"],
  cost: (index + 1) * 1000,
}));

// Собирает минимальную реальную DOM-разметку для проверки поведения независимо от оформления.
function fixture(data = JSON.stringify(programs)) {
  return `<style>[hidden]{display:none!important}</style>
    <section class="catalog js-catalog" data-catalog>
    <form class="filters js-filters" id="program-filters">
      <input class="js-filter-search" id="program-search" type="search" name="q">
      <button class="js-filter-clear" type="button" data-clear-search hidden>Очистить</button>
      <button class="js-filter-reset" type="reset">Сбросить</button>
      <div class="filters__group js-filter-group">
        <button type="button" class="js-filter-toggle" aria-expanded="false" aria-controls="filter-level">Уровень <span class="js-filter-count" data-filter-count></span></button>
        <fieldset id="filter-level" hidden>
          <label><input type="checkbox" name="level[]" value="Бакалавриат">Бакалавриат</label>
          <label><input type="checkbox" name="level[]" value="Магистратура">Магистратура</label>
        </fieldset>
      </div>
      <div class="filters__group js-filter-group">
        <button type="button" class="js-filter-toggle" aria-expanded="false" aria-controls="filter-area">Область <span class="js-filter-count" data-filter-count></span></button>
        <fieldset id="filter-area" hidden><label><input type="checkbox" name="area[]" value="Гуманитарные науки">Гуманитарные науки</label></fieldset>
      </div>
    </form>
    <div class="catalog__results js-catalog-results">
      <div class="js-catalog-toolbar"><span class="js-catalog-count" data-results-count></span>
      <div class="js-catalog-sort-wrap"><button type="button" class="js-catalog-sort-trigger" role="combobox" aria-expanded="false" aria-controls="test-sort"><span class="js-catalog-sort-label">По умолчанию</span></button><ul id="test-sort" class="js-catalog-sort-list" role="listbox" hidden><li><button type="button" class="js-catalog-sort-option" data-value="default" role="option">По умолчанию</button></li><li><button type="button" class="js-catalog-sort-option" data-value="name" role="option">Название</button></li><li><button type="button" class="js-catalog-sort-option" data-value="price" role="option">Цена</button></li></ul><select class="js-catalog-sort" data-sort hidden><option value="default">Сортировка</option><option value="name">Название</option><option value="price">Цена</option></select></div></div>
      <div class="catalog__cards js-catalog-cards">${programs.map((program) => `<article class="js-program-card" data-program="${program.id}">${program.title}</article>`).join("")}</div>
      <div class="catalog__empty js-catalog-empty" hidden>Не найдено</div>
      <div class="catalog__error js-catalog-error" hidden>Ошибка<button type="button" class="js-catalog-retry" data-catalog-retry>Повторить</button></div>
      <nav class="pagination js-pagination"><button type="button" class="js-pagination-previous" data-page-previous>Назад</button><div class="js-pagination-pages" data-pages></div><button type="button" class="js-pagination-next" data-page-next>Далее</button></nav>
    </div><script type="application/json" id="programs-data">${data}</script></section>`;
}

// Загружает обычные скрипты на новую страницу без сборки и сетевых запросов.
async function load(data) {
  await page.setContent(fixture(data));
  for (const file of ["filters.js", "pagination.js", "sort.js", "catalog.js"]) {
    await page.addScriptTag({
      content: await readFile(new URL("../programs/assets/js/" + file, import.meta.url), "utf8"),
    });
  }
}

try {
  await load();
  assert.equal(await page.locator(".js-catalog-sort-label").textContent(), "Сортировка");
  assert.equal(
    await page.locator(".js-program-card:visible").count(),
    3,
    "При 768px нужны три карточки",
  );
  await page.setViewportSize({ width: 992, height: 900 });
  assert.equal(await page.locator(".js-program-card:visible").count(), 3);
  await page.setViewportSize({ width: 993, height: 900 });
  await page.waitForFunction(
    () => document.querySelectorAll(".js-program-card:not([hidden])").length === 5,
  );
  assert.equal(await page.locator(".js-program-card:visible").count(), 5);
  const ids = new Set();

  for (let number = 1; number <= 3; number += 1) {
    for (const id of await page
      .locator(".js-program-card:visible")
      .evaluateAll((cards) => cards.map((card) => card.dataset.program))) {
      assert.equal(ids.has(id), false, "На разных страницах не должно быть повторов");
      ids.add(id);
    }

    if (number < 3) await page.locator(".js-pagination-next").click();
  }

  assert.equal(ids.size, 15);
  assert.equal(await page.locator(".js-pagination-next").isDisabled(), true);
  await page.locator(".js-filter-toggle").first().click();
  await page.getByLabel("Бакалавриат", { exact: true }).check();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 8 программ");
  await page.getByLabel("Магистратура", { exact: true }).check();
  assert.equal(
    await page.locator(".js-catalog-count").textContent(),
    "Найдено: 15 программ",
    "Внутри группы действует OR",
  );
  await page.locator(".js-filter-toggle").nth(1).click();
  await page.getByLabel("Гуманитарные науки", { exact: true }).check();
  assert.equal(
    await page.locator(".js-catalog-count").textContent(),
    "Найдено: 8 программ",
    "Между группами действует AND",
  );
  await page.getByLabel("Магистратура", { exact: true }).uncheck();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 4 программы");
  await page.locator(".js-filter-search").fill("  ПРОГРАММА 15  ");
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 1 программа");
  await page.locator(".js-filter-search").fill("несуществующий запрос");
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  assert.equal(await page.locator(".js-catalog-error").isVisible(), false);
  assert.equal(await page.locator(".js-catalog-toolbar").isVisible(), false);
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  await page.locator(".js-filter-clear").click();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 4 программы");
  await page.locator(".js-filter-reset").click();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "Найдено: 15 программ");
  assert.equal(await page.locator(".js-filter-reset").isDisabled(), true);
  assert.equal(await page.locator("input:checked").count(), 0);
  await page.locator(".js-filter-toggle").first().click();
  await page.getByLabel("Бакалавриат", { exact: true }).focus();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#filter-level").isVisible(), false);
  assert.equal(
    await page
      .locator(".js-filter-toggle")
      .first()
      .evaluate((node) => node === document.activeElement),
    true,
  );
  await page.locator(".js-catalog-sort-trigger").click();
  assert.equal(await page.locator(".js-catalog-sort-list").isVisible(), true);
  await page.locator('.js-catalog-sort-option[data-value="name"]').click();
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "name");
  assert.equal(await page.locator(".js-catalog-sort-label").textContent(), "Название");
  assert.equal(await page.locator(".js-catalog-sort-list").isVisible(), false);
  await page.locator(".js-catalog-sort-trigger").press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "price");
  await page.locator(".js-catalog-sort-trigger").press("Home");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "default");
  await page.locator(".js-catalog-sort-trigger").click();
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator(".js-catalog-sort-trigger").getAttribute("aria-expanded"),
    "false",
  );
  await page.locator(".js-catalog-sort-trigger").click();
  await page.locator(".js-filter-search").click();
  assert.equal(await page.locator(".js-catalog-sort-list").isVisible(), false);
  await page.locator(".js-catalog-sort-trigger").focus();
  await page.locator(".js-catalog-sort-trigger").dispatchEvent("keydown", { key: "н" });
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "name");
  assert.equal(
    await page.locator(".js-program-card:visible").first().getAttribute("data-program"),
    "15",
  );
  await page.locator(".js-catalog-sort").selectOption("price", { force: true });
  assert.equal(
    await page.locator(".js-program-card:visible").first().getAttribute("data-program"),
    "1",
  );
  await page.locator(".js-pagination-next").click();
  await page
    .locator(".js-catalog")
    .evaluate((node) =>
      node.dispatchEvent(new CustomEvent("programs:demo", { detail: { state: "empty" } })),
    );
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  await page
    .locator(".js-catalog")
    .evaluate((node) =>
      node.dispatchEvent(new CustomEvent("programs:demo", { detail: { state: "default" } })),
    );
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "default");
  assert.equal(await page.locator('[aria-current="page"]').textContent(), "01");
  await page
    .locator(".js-catalog")
    .evaluate((node) =>
      node.dispatchEvent(new CustomEvent("programs:demo", { detail: { state: "error" } })),
    );
  assert.equal(await page.locator(".js-catalog-error").isVisible(), true);
  await page.locator(".js-catalog-retry").click();
  assert.equal(await page.locator(".js-catalog-error").isVisible(), false);
  assert.equal(await page.locator(".js-program-card:visible").count(), 5);

  // Повторная загрузка скриптов не добавляет обработчики к готовому компоненту.
  for (const file of ["filters.js", "pagination.js", "sort.js", "catalog.js"]) {
    await page.addScriptTag({
      content: await readFile(new URL("../programs/assets/js/" + file, import.meta.url), "utf8"),
    });
  }

  await page.locator(".js-pagination-next").click();
  assert.equal(await page.locator('[aria-current="page"]').textContent(), "02");
  await page.locator("#programs-data").evaluate((node) => {
    node.textContent = "broken JSON";
  });
  await page
    .locator(".js-catalog")
    .evaluate((node) =>
      node.dispatchEvent(new CustomEvent("programs:demo", { detail: { state: "default" } })),
    );
  assert.equal(
    await page.locator(".js-catalog-error").isVisible(),
    true,
    "Повреждённые данные показывают ошибку",
  );
  await page.locator("#programs-data").evaluate((node, data) => {
    node.textContent = JSON.stringify(data);
  }, programs);
  await page.locator(".js-catalog-retry").click();
  assert.equal(
    await page.locator(".js-catalog-error").isVisible(),
    false,
    "Повтор читает исправленный источник",
  );
  await page.setViewportSize({ width: 768, height: 900 });
  await page.waitForFunction(
    () => document.querySelectorAll(".js-program-card:not([hidden])").length === 3,
  );
  for (let number = 1; number < 5; number += 1) await page.locator(".js-pagination-next").click();
  assert.equal(await page.locator('[aria-current="page"]').textContent(), "05");
  assert.equal(await page.locator(".js-pagination-next").isDisabled(), true);
  await page.setContent("<main>Без каталога</main>");
  for (const file of ["filters.js", "pagination.js", "sort.js", "catalog.js"]) {
    await page.addScriptTag({
      content: await readFile(new URL("../programs/assets/js/" + file, import.meta.url), "utf8"),
    });
  }
  assert.deepEqual(errors, [], "Ошибок JavaScript быть не должно");
  console.log(
    "Каталог программ: адаптив, фильтры, сортировка, пагинация и восстановление проверены.",
  );
} finally {
  await browser.close();
}
