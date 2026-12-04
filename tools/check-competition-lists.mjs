import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/competition-lists/", import.meta.url);
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32"
    ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const mutations = [];
const metrics = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (["error", "warning"].includes(message.type())) errors.push(message.text());
});
page.on("request", (request) => {
  if (request.method() !== "GET") mutations.push(request.method() + " " + request.url());
});
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base)) {
    errors.push(response.status() + " " + response.url());
  }
});

// Ожидает шрифты и скрывает служебные элементы только для сравнительных снимков.
async function ready() {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
    document.querySelectorAll(".cookie-banner, .back-to-top").forEach((node) => {
      node.hidden = true;
    });
  });
}

// Переключает демонстрационное состояние через реальное меню страницы.
async function state(value) {
  const menu = page.locator(".js-demo-menu");

  await menu.evaluate((node) => {
    node.hidden = false;
    node.open = true;
  });
  await menu.locator('[data-state="' + value + '"]').click();
  await menu.evaluate((node) => {
    node.hidden = true;
  });
}

// Сохраняет геометрию, чтобы сравнить её с исходными координатами Figma.
async function measure(width) {
  await page.setViewportSize({ width, height: 1080 });
  await ready();

  const result = await page.evaluate(() => {
    const selectors = [
      ".hero__title",
      ".hero__description",
      ".admission-context",
      ".catalog__search-group",
      ".filters",
      ".competition-table",
      ".applicant-card",
      ".catalog__bottom",
      ".footer",
    ];
    const boxes = {};

    for (const selector of selectors) {
      const node = document.querySelector(selector);
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      boxes[selector] = {
        x: rect.x,
        y: rect.y + scrollY,
        width: rect.width,
        height: rect.height,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        color: style.color,
        backgroundColor: style.backgroundColor,
        padding: style.padding,
      };
    }

    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      mainOverflow: document.querySelector("main").scrollWidth > innerWidth,
      boxes,
    };
  });

  assert.equal(result.overflow, false, "Переполнение страницы: " + width);
  assert.equal(result.mainOverflow, false, "Переполнение main: " + width);
  metrics.push({ width, ...result });
}

// Ожидания заданы исходными координатами Figma, а не вычислены из текущих стилей.
function verifyReferenceGeometry(width) {
  const expected = {
    1920: {
      ".hero__title": [100, 288, 1720, 198],
      ".admission-context": [100, 570, 1720, 136],
      ".catalog__search-group": [100, 766, 1720, 122],
      ".competition-table": [100, 988, 1720, 1641],
      ".catalog__bottom": [100, 2669, 1720, 40],
    },
    768: {
      ".hero__title": [16, 208, 736, 160],
      ".admission-context": [16, 500, 736, 304],
      ".catalog__search-group": [16, 836, 736, 122],
      ".applicant-card": [16, 1098, 358, 499],
      ".catalog__bottom": [16, 3689, 736, 40],
    },
    390: {
      ".hero__title": [16, 296, 358, 256],
      ".admission-context": [16, 760, 358, 480],
      ".catalog__search-group": [16, 1272, 358, 208],
      ".applicant-card": [16, 1748, 358, 499],
      ".catalog__bottom": [16, 6914, 358, 76],
    },
  };
  const actual = metrics.at(-1).boxes;
  // Общая шапка 176 px вместо 168 px — отдельное зарегистрированное отличие оболочки.
  const sharedHeaderOffset = width === 1920 ? 8 : 0;

  for (const [selector, bounds] of Object.entries(expected[width])) {
    const measured = actual[selector];
    const values = [measured.x, measured.y - sharedHeaderOffset, measured.width, measured.height];

    values.forEach((value, index) => {
      assert.ok(
        Math.abs(value - bounds[index]) <= 0.5,
        width + ": геометрия " + selector + " / " + index,
      );
    });
  }
}

try {
  await mkdir(output, { recursive: true });
  await page.goto(base + "/competition-lists/", { waitUntil: "networkidle" });
  await ready();
  await page.locator(".js-demo-menu").evaluate((node) => {
    node.hidden = true;
  });
  assert.equal(await page.locator(".js-catalog-count").textContent(), "1–30 из 100 поступающих");
  assert.equal(await page.locator(".js-table-body .js-record").count(), 30);
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "31–60 из 100 поступающих");
  await page.setViewportSize({ width: 768, height: 1080 });
  await page.waitForFunction(
    () => document.querySelector(".js-catalog-count").textContent === "31–40 из 100 поступающих",
  );
  assert.equal(await page.locator(".js-catalog-count").textContent(), "31–40 из 100 поступающих");
  await page.locator('.js-page-list [data-page="6"]').click();
  await page.locator('.js-page-list [data-page="9"]').click();
  await page.locator('.js-page-list [data-page="10"]').click();
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  assert.equal(await page.locator(".js-catalog-count").textContent(), "91–100 из 100 поступающих");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForFunction(
    () =>
      document.querySelector(".js-catalog-count").textContent === "91–100 из 100 поступающих" &&
      document.querySelector(".js-table-body").children.length === 10,
  );
  await page.setViewportSize({ width: 768, height: 1080 });

  await page.locator(".js-search").fill("202600103");
  await page.locator(".js-search").press("Enter");
  assert.equal(await page.locator(".js-catalog-cards .js-record").count(), 1);
  assert.equal(await page.locator(".js-catalog-count").textContent(), "1–1 из 1 поступающих");
  await page.locator(".js-search-clear").click();
  await page.locator('[name="contract"]').check();
  await page.locator('[name="paid"]').check();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "1–10 из 10 поступающих");
  await page.locator('[name="main"]').check();
  await page.locator('[name="passing"]').check();
  assert.equal(await page.locator(".js-catalog-count").textContent(), "1–5 из 5 поступающих");
  await page.locator('[name="main"]').uncheck();
  await page.locator('[name="passing"]').uncheck();
  await page.locator('[name="contract"]').uncheck();
  await page.locator('[name="paid"]').uncheck();
  await page.locator(".js-search").fill("нет такого кода");
  await page.locator(".js-search").press("Enter");
  assert.equal(await page.locator(".js-search-message").isVisible(), true);
  assert.equal(await page.locator(".js-catalog-cards .js-record").count(), 0);
  await page.setViewportSize({ width: 320, height: 1080 });
  await page.locator(".js-search").fill("9".repeat(100));
  await page.locator(".js-search").press("Enter");
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    "Длинный код не должен расширять сообщение",
  );
  await page.setViewportSize({ width: 768, height: 1080 });
  await state("error");
  assert.equal(await page.locator(".js-catalog-error").isVisible(), true);
  await page.locator(".js-catalog-retry").click();
  assert.equal(await page.locator(".js-catalog-error").isVisible(), false);
  assert.equal(await page.locator(".js-catalog-cards .js-record").count(), 10);

  for (const width of [1920, 768, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await state("figma");
    await ready();
    await page.screenshot({
      path: fileURLToPath(new URL("figma-" + width + ".png", output)),
      fullPage: true,
    });
    await measure(width);
    verifyReferenceGeometry(width);
    await state("error");
    await page.screenshot({
      path: fileURLToPath(new URL("error-" + width + ".png", output)),
      fullPage: true,
    });
  }

  await page.setViewportSize({ width: 390, height: 1080 });
  for (const kind of ["main", "passing", "award", "scores"]) {
    await state("figma");
    const trigger = page
      .locator('.js-catalog-cards .js-tooltip[data-kind="' + kind + '"] .js-tooltip-trigger')
      .first();

    await trigger.focus();
    await trigger.press("Enter");
    const panel = page.locator("#" + (await trigger.getAttribute("aria-controls")));
    assert.equal(await panel.isVisible(), true);
    const cardBounds = await page
      .locator(".js-catalog-cards .applicant-card")
      .first()
      .boundingBox();
    const panelBounds = await panel.boundingBox();
    const expectedPanel = {
      main: [16, 193, 330, 204],
      passing: [16, 242, 330, 144],
      award: [16, 71, 202, 44],
      scores: [16, 372, 330, 84],
    }[kind];
    const measuredPanel = [
      panelBounds.x - cardBounds.x,
      panelBounds.y - cardBounds.y,
      panelBounds.width,
      panelBounds.height,
    ];
    measuredPanel.forEach((value, index) =>
      assert.ok(
        Math.abs(value - expectedPanel[index]) <= 0.5,
        "Геометрия подсказки: " + kind + " / " + index,
      ),
    );
    await panel.screenshot({ path: fileURLToPath(new URL("tooltip-" + kind + ".png", output)) });
    await trigger.press("Escape");
    assert.equal(await panel.isVisible(), false);

    await state(kind);
    assert.equal(
      await page
        .locator('.js-catalog-cards .js-tooltip[data-kind="' + kind + '"] .js-tooltip-panel')
        .first()
        .isVisible(),
      true,
    );
    await page
      .locator(".js-catalog-cards .applicant-card")
      .first()
      .screenshot({ path: fileURLToPath(new URL("card-" + kind + ".png", output)) });
  }

  await state("figma");
  await page
    .locator(".js-catalog-cards .applicant-card")
    .first()
    .screenshot({ path: fileURLToPath(new URL("card-default.png", output)) });
  await state("hover");
  assert.equal(
    await page
      .locator(".js-catalog-cards .applicant-card")
      .first()
      .evaluate((node) => getComputedStyle(node).backgroundColor),
    "rgb(230, 247, 253)",
  );
  await page
    .locator(".js-catalog-cards .applicant-card")
    .first()
    .screenshot({ path: fileURLToPath(new URL("card-hover.png", output)) });

  const touchContext = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const touchPage = await touchContext.newPage();
  touchPage.on("pageerror", (error) => errors.push(error.message));
  await touchPage.goto(base + "/competition-lists/", { waitUntil: "networkidle" });
  await touchPage.locator(".js-demo-menu, .cookie-banner").evaluateAll((nodes) =>
    nodes.forEach((node) => {
      node.hidden = true;
    }),
  );
  const touchTrigger = touchPage
    .locator('.js-catalog-cards .js-tooltip[data-kind="main"] .js-tooltip-trigger')
    .first();
  await touchTrigger.tap();
  assert.equal(await touchTrigger.getAttribute("aria-expanded"), "true");
  await touchPage
    .locator("#" + (await touchTrigger.getAttribute("aria-controls")))
    .locator(".js-tooltip-close")
    .tap();
  assert.equal(await touchTrigger.getAttribute("aria-expanded"), "false");
  await touchTrigger.tap();
  await touchPage.locator(".hero__title").tap();
  assert.equal(await touchTrigger.getAttribute("aria-expanded"), "false");
  await touchContext.close();

  await state("default");
  const widths = [
    320, 390, 480, 575, 576, 577, 672, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
    1300, 1399, 1400, 1401, 1440, 1600, 1920,
  ];

  for (const width of widths) await measure(width);

  assert.deepEqual(errors, [], "Ошибки браузера и загрузки ресурсов");
  assert.deepEqual(mutations, [], "Демонстрация не должна отправлять данные");
  await writeFile(new URL("metrics.json", output), JSON.stringify(metrics, null, 2));
  console.log(
    "PASS: поиск, фильтры, пагинация, адаптивы, ошибки, подсказки; " + widths.length + " ширин",
  );
} finally {
  await browser.close();
}
