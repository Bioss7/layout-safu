import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4195";
const output = new URL("../screenshots/programs/", import.meta.url);
let figma = null;
let figmaComparisonStatus = "Сравнение с Figma выполнено";

try {
  figma = JSON.parse(
    await readFile(new URL("../programs/figma/measurements.json", import.meta.url), "utf8"),
  );
} catch (error) {
  if (error.code !== "ENOENT") throw error;

  figmaComparisonStatus = "Сравнение с Figma пропущено: локальный кэш отсутствует";
  console.warn(figmaComparisonStatus);
}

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
const warnings = [];
const resources = [];
const checks = [];
const geometry = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
  if (message.type() === "warning") warnings.push(message.text());
});
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    resources.push({ status: response.status(), url: response.url() });
});

// Измеряет реальную геометрию, оформление и ресурсы после завершения загрузки шрифтов.
async function measure(width) {
  await page.setViewportSize({ width, height: 1080 });
  if (page.url() !== base + "/programs/") {
    await page.goto(base + "/programs/", { waitUntil: "networkidle" });
  }

  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const cookieChoice = page.locator('.js-cookie-banner-choice[data-cookie-consent="necessary"]');

  if (await cookieChoice.isVisible()) await cookieChoice.click();

  await page.evaluate(async () => {
    const demo = document.querySelector(".demo-menu-anchor");

    if (demo) demo.hidden = true;

    [...document.images].forEach((image) => {
      image.loading = "eager";
    });
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => image.getAttribute("src"))
        .map((image) => image.decode().catch(() => undefined)),
    );
  });
  return page.evaluate(() => {
    const selectors = {
      hero: ".hero",
      heroInner: ".hero__inner",
      heroTitle: ".hero__title",
      heroDescription: ".hero__description",
      catalog: ".catalog",
      filters: ".filters",
      filterSearch: ".filters__search",
      filterToggle: ".filters__toggle",
      toolbar: ".catalog__toolbar",
      card: ".js-program-card:not([hidden])",
      cardTop: ".js-program-card:not([hidden]) .program-card__top",
      cardBody: ".js-program-card:not([hidden]) .program-card__body",
      cardContent: ".js-program-card:not([hidden]) .program-card__content",
      cardTitle: ".js-program-card:not([hidden]) .program-card__title",
      profile: ".js-program-card:not([hidden]) .program-card__profile",
      facts: ".js-program-card:not([hidden]) .program-card__facts",
      exams: ".js-program-card:not([hidden]) .program-card__exams",
      pagination: ".js-catalog .js-pagination",
      contacts: ".section--contacts",
      contactsInfo: ".contacts__info",
      footer: ".footer",
    };
    const elements = {};
    for (const [name, selector] of Object.entries(selectors)) {
      const node = document.querySelector(selector);
      if (!node) {
        elements[name] = null;
        continue;
      }
      const box = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      elements[name] = {
        x: box.x + scrollX,
        y: box.y + scrollY,
        width: box.width,
        height: box.height,
        padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
        gap: style.gap,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        color: style.color,
        backgroundColor: style.backgroundColor,
        borderColor: style.borderColor,
      };
    }
    return {
      width: innerWidth,
      height: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      visibleCards: document.querySelectorAll(".js-program-card:not([hidden])").length,
      fonts: [...document.fonts].map((font) => ({
        family: font.family,
        weight: font.weight,
        status: font.status,
      })),
      brokenImages: [...document.images]
        .filter((image) => image.currentSrc && (!image.complete || !image.naturalWidth))
        .map((image) => image.outerHTML),
      emptyImages: [...document.images]
        .filter((image) => !image.currentSrc)
        .map((image) => image.outerHTML),
      elements,
    };
  });
}

// Убирает случайный hover и фокус, возвращая снимок к начальному положению страницы.
async function prepareScreenshot() {
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    document.activeElement?.blur();
    scrollTo(0, 0);
  });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}
// Сохраняет демонстрационное состояние каталога и его измерения без вмешательства в форму.
async function catalogState(state, width) {
  await page
    .locator(".js-catalog")
    .evaluate(
      (node, value) =>
        node.dispatchEvent(new CustomEvent("programs:demo", { detail: { state: value } })),
      state,
    );
  const selector = state === "empty" ? ".js-catalog-empty" : ".js-catalog-error";
  const node = page.locator(selector);
  assert.equal(await node.isVisible(), true);
  assert.equal(await page.locator(".js-catalog-toolbar").isVisible(), false);
  assert.equal(await page.locator(".js-pagination").isVisible(), false);
  await prepareScreenshot();
  const box = await node.boundingBox();
  checks.push({ state, width, box });
  await page.screenshot({
    path: fileURLToPath(new URL(`${width}-${state}.png`, output)),
    fullPage: true,
    animations: "disabled",
  });
}

try {
  await mkdir(output, { recursive: true });
  const widths = [
    320, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
    1300, 1399, 1400, 1401, 1440, 1441, 1600, 1920, 2560,
  ];
  for (const width of widths) {
    const result = await measure(width);
    geometry.push(result);
    if (result.scrollWidth > width)
      checks.push({ failure: "horizontal-overflow", width, scrollWidth: result.scrollWidth });
    if (result.brokenImages.length)
      checks.push({ failure: "broken-images", width, images: result.brokenImages });
    if (result.visibleCards !== (width <= 992 ? 3 : 5))
      checks.push({ failure: "page-size", width, visible: result.visibleCards });
    if ([390, 768, 1920].includes(width)) {
      await prepareScreenshot();
      await page.screenshot({
        path: fileURLToPath(new URL(`${width}-default.png`, output)),
        fullPage: true,
        animations: "disabled",
      });
      await catalogState("empty", width);
      await catalogState("error", width);
      await page.locator(".js-catalog-retry").click();
      assert.equal(await page.locator(".js-program-card:visible").count(), width <= 992 ? 3 : 5);
    }
  }

  await measure(1920);
  const sortTrigger = page.locator(".js-catalog-sort-trigger");
  await sortTrigger.click();
  assert.equal(await page.locator(".js-catalog-sort-list").isVisible(), true);
  await page.screenshot({
    path: fileURLToPath(new URL("1920-sort-open.png", output)),
    fullPage: true,
    animations: "disabled",
  });
  await page.locator('.js-catalog-sort-option[data-value="price"]').click();
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "price");
  await sortTrigger.press("Home");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-catalog-sort").inputValue(), "default");
  await sortTrigger.click();
  await page.keyboard.press("Escape");
  assert.equal(await sortTrigger.getAttribute("aria-expanded"), "false");
  const demo = page.locator(".demo-menu-anchor");
  await demo.evaluate((node) => {
    node.hidden = false;
  });
  await page.locator(".js-demo-menu > summary").click();
  await page.locator('.js-demo-state[data-target="catalog"][data-state="empty"]').click();
  await page.locator(".js-catalog-empty").waitFor({ state: "visible" });
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  await page.locator('.js-demo-state[data-target="catalog"][data-state="error"]').click();
  await page.locator(".js-catalog-error").waitFor({ state: "visible" });
  assert.equal(await page.locator(".js-catalog-error").isVisible(), true);
  await page.locator(".js-demo-menu > summary").press("Escape");
  await page.locator(".js-catalog-retry").click();
  assert.equal(await page.locator(".js-catalog-error").isVisible(), false);
  await demo.evaluate((node) => {
    node.hidden = true;
  });
  const data = await page.locator("#programs-data").textContent();
  const programs = JSON.parse(data);
  const firstTitle = programs[0].title;
  await page.locator(".js-filter-search").fill(firstTitle.slice(0, 15).toUpperCase());
  assert.ok((await page.locator(".js-program-card:visible").count()) > 0);
  await page.locator(".js-filter-search").fill("Нет такой программы 0123456789");
  assert.equal(await page.locator(".js-catalog-empty").isVisible(), true);
  await page.locator(".js-filter-clear").click();
  const firstGroup = page.locator(".js-filter-group").first();
  const trigger = firstGroup.locator(".js-filter-toggle");
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
  const option = firstGroup.locator('input[type="checkbox"]').first();
  const optionValue = await option.inputValue();
  await option.check();
  const expectedCount = programs.filter((program) => program.level === optionValue).length;
  assert.equal(
    await page.locator(".js-catalog-count").textContent(),
    `Найдено: ${expectedCount} программ`,
  );
  await option.focus();
  await page.keyboard.press("Escape");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  await page.locator(".js-filter-reset").click();
  await page.locator(".js-catalog-sort").selectOption("name", { force: true });
  const nameIds = await page
    .locator(".js-program-card:visible")
    .evaluateAll((cards) => cards.map((card) => Number(card.dataset.program)));
  assert.deepEqual(
    nameIds,
    [...programs]
      .sort((a, b) => a.title.localeCompare(b.title, "ru") || a.id - b.id)
      .slice(0, 5)
      .map((program) => program.id),
  );
  await page.locator(".js-catalog-sort").selectOption("price", { force: true });
  const priceIds = await page
    .locator(".js-program-card:visible")
    .evaluateAll((cards) => cards.map((card) => Number(card.dataset.program)));
  assert.deepEqual(
    priceIds,
    [...programs]
      .sort((a, b) => a.cost - b.cost || a.id - b.id)
      .slice(0, 5)
      .map((program) => program.id),
  );
  await page.locator(".js-pagination-next").click();
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "02");
  const summary = page.locator(".js-program-card:visible .program-card__quotas summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await summary.evaluate((node) => node.parentElement.open), true);
  await page.keyboard.press("Enter");
  assert.equal(await summary.evaluate((node) => node.parentElement.open), false);
  const detailLinks = await page.locator('.js-program-card a[href="/programs/detail/"]').count();
  assert.ok(detailLinks > 0, "Карточки должны содержать ссылку на существующую детальную");
  await page.goto(base + "/programs/detail/", { waitUntil: "networkidle" });
  assert.match(await page.title(), /САФУ/);

  const comparisons = [];

  if (figma) {
    const desktop = geometry.find((entry) => entry.width === 1920).elements;
    const byId = Object.fromEntries(figma.nodes.map((node) => [node.id, node]));
    comparisons.push(
      ...[
        ["filters", "23:2016", 100, 613],
        ["toolbar", "23:2032", 539, 613],
        ["card", "23:2036", 539, 719],
        ["cardTop", "23:2037", 563, 743],
        ["cardBody", "23:2045", 563, 792],
        ["cardContent", "23:2046", 563, 792],
        ["facts", "23:2064", 1424, 792],
        ["exams", "23:2055", 563, 1038],
      ].map(([element, id, x, y]) => {
        const expected = byId[id];
        const actual = desktop[element];
        return {
          element,
          nodeId: id,
          expected: { x, y, width: expected.w, height: expected.h },
          actual,
          delta: {
            x: actual.x - x,
            y: actual.y - y,
            width: actual.width - expected.w,
            height: actual.height - expected.h,
          },
        };
      }),
    );
    for (const [width, nodeId] of [
      [768, "23:2384"],
      [390, "23:2290"],
    ]) {
      const actual = geometry.find((entry) => entry.width === width).elements.card;
      const expected = byId[nodeId];
      comparisons.push({
        element: "card",
        width,
        nodeId,
        expected: { width: expected.w, height: expected.h },
        actual,
        delta: { width: actual.width - expected.w, height: actual.height - expected.h },
      });
    }
  }
  await writeFile(
    new URL("geometry.json", output),
    JSON.stringify(
      { geometry, comparisons, figmaComparisonStatus, checks, errors, warnings, resources },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify(
      {
        widths: widths.length,
        figmaComparisonStatus,
        failures: checks.filter((check) => check.failure),
        comparisons: comparisons.map(({ element, width, delta }) => ({
          element,
          width: width || 1920,
          delta,
        })),
        errors,
        warnings,
        resources,
        emptyImages: geometry[0].emptyImages,
        detailLinks,
      },
      null,
      2,
    ),
  );
  assert.deepEqual(
    checks.filter((check) => check.failure),
    [],
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(resources, []);
} catch (error) {
  console.error(
    JSON.stringify(
      { completedWidths: geometry.map((entry) => entry.width), errors, warnings, resources },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await browser.close();
}
