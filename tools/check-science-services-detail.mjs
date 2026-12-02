import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/science-services-detail/", import.meta.url);
const expected = JSON.parse(
  await readFile(new URL("../science-services/detail/figma/context.json", import.meta.url), "utf8"),
);
await mkdir(output, { recursive: true });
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
const errors = [];
const results = [];
const page = await browser.newPage();
page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    errors.push(response.status() + " " + response.url());
});
const close = (actual, wanted, label, tolerance = 1) =>
  assert.ok(Math.abs(actual - wanted) <= tolerance, label + ": " + actual + " vs " + wanted);

async function ready() {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((image) => {
        image.loading = "eager";
        return image.decode().catch(() => {});
      }),
    );
  });
}
try {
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
    await page.goto(base + "/science-services/detail/", { waitUntil: "networkidle" });
    await ready();
    const metrics = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
      return {
        width: innerWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        hero: box(".service-hero"),
        headings: [...document.querySelectorAll(".center-heading")]
          .slice(0, 5)
          .map((element) => element.getBoundingClientRect().y),
        request: box(".service-request"),
        equipment: box(".laboratory-card"),
        service: box(".service-card"),
        equipmentBody: box(".laboratory-card__body"),
        equipmentDescription: box(".laboratory-card__description"),
        equipmentTitle: document.querySelector(".laboratory-card__title").innerText.trim(),
        providerStyle: {
          size: getComputedStyle(document.querySelector(".service-card__provider")).fontSize,
          line: getComputedStyle(document.querySelector(".service-card__provider")).lineHeight,
        },
        serviceDescription: box(".service-card__description"),
        brokenImages: [...document.images]
          .filter((image) => !image.complete || !image.naturalWidth)
          .map((image) => image.getAttribute("src")),
        fonts:
          document.fonts.check("16px Montserrat") && document.fonts.check("24px HS_LunaObscura"),
      };
    });
    assert.equal(metrics.overflow, false, "Переполнение: " + width);
    assert.deepEqual(metrics.brokenImages, [], "Изображения: " + width);
    assert.ok(metrics.fonts, "Шрифты: " + width);
    const frame = expected.frames.find((frame) => frame.width === width);
    if (frame) {
      for (const key of ["x", "y", "width", "height"])
        close(metrics.hero[key], frame.hero[key], width + " hero " + key);
      metrics.headings.forEach((value, index) =>
        close(value, frame.headings[index], width + " heading " + index),
      );
      close(metrics.request.y, frame.request.y, width + " request y");
      close(metrics.request.height, frame.request.height, width + " request height");
      close(metrics.equipment.width, frame.cardWidths.equipment, width + " equipment");
      close(metrics.service.width, frame.cardWidths.services, width + " services");
      close(metrics.equipment.height, 530, width + " equipment height");
      close(
        metrics.equipmentBody.height,
        expected.responsiveCards.equipmentBody.height,
        width + " equipment body",
      );
      if (width <= 768) {
        close(
          Number.parseFloat(metrics.providerStyle.size),
          expected.responsiveCards.provider.fontSize,
          width + " provider font",
        );
        close(
          Number.parseFloat(metrics.providerStyle.line),
          expected.responsiveCards.provider.lineHeight,
          width + " provider line",
        );
        close(metrics.serviceDescription.height, 96, width + " service text");
        close(
          metrics.equipmentDescription.height,
          expected.responsiveCards.equipmentBody.descriptionAvailableHeight.longTitle,
          width + " equipment text",
        );
        assert.equal(metrics.equipmentTitle, expected.responsiveCards.firstEquipmentTitle);
      }
      await page.screenshot({
        path: fileURLToPath(new URL("page-" + width + ".png", output)),
        fullPage: true,
      });
    }
    results.push(metrics);
  }

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(base + "/science-services/detail/", { waitUntil: "networkidle" });
  const panels = page.locator(".js-page-panel");
  assert.equal(await panels.count(), 6);
  assert.equal(await page.locator(".js-page-prev").isDisabled(), true);
  await page.getByRole("button", { name: "Страница 2", exact: true }).click();
  assert.equal(await panels.nth(1).isVisible(), true);
  assert.equal(await panels.first().isVisible(), false);
  assert.match(await panels.nth(1).innerText(), /Демонстрационное/);
  assert.equal(
    await page
      .getByRole("button", { name: "Страница 2", exact: true })
      .getAttribute("aria-current"),
    "page",
  );
  await page.getByRole("button", { name: "Страница 6", exact: true }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  await page.locator(".js-page-prev").click();
  assert.equal(
    await page
      .getByRole("button", { name: "Страница 5", exact: true })
      .getAttribute("aria-current"),
    "page",
  );
  await page.getByRole("button", { name: "Страница 1", exact: true }).click();
  assert.equal(await panels.first().isVisible(), true);

  const primary = page.locator(".person-card__actions .button--primary");
  await primary.hover();
  await page.waitForTimeout(200);
  assert.equal(
    await primary.evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(0, 174, 239)",
  );
  await page.mouse.down();
  await page.waitForTimeout(200);
  assert.equal(
    await primary.evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(35, 66, 96)",
  );
  await page.mouse.up();
  const secondary = page.locator(".service-hero__actions .button--secondary");
  await secondary.hover();
  await page.waitForTimeout(200);
  assert.equal(
    await secondary.evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(35, 66, 96)",
  );
  await secondary.focus();
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => document.activeElement.matches(":focus-visible")));
  await page.keyboard.press("Escape");

  // Повторное подключение адаптированного компонента не дублирует обработчики.
  const pagination = await readFile(
    new URL("../science-services/detail/assets/js/catalog-pagination.js", import.meta.url),
    "utf8",
  );
  await page.addScriptTag({ content: pagination });
  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await page.locator(".js-page-next").click();
  assert.equal(
    await page
      .getByRole("button", { name: "Страница 2", exact: true })
      .getAttribute("aria-current"),
    "page",
  );
  const empty = await browser.newPage();
  await empty.goto("about:blank");
  await empty.addScriptTag({ content: pagination });
  await empty.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await empty.close();

  await page.goto(base + "/science-services/", { waitUntil: "networkidle" });
  const search = page.locator(".js-search");
  await search.fill("Химический анализ проб воды");
  await search.press("Enter");
  const details = page.locator('.service-card__footer a[href="/science-services/detail/"]');
  assert.equal(await details.count(), 1);
  await details.click();
  await page.waitForURL("**/science-services/detail/");
  await page.locator('.breadcrumbs__link[href="/science-services/"]').click();
  await page.waitForURL("**/science-services/");

  assert.deepEqual(errors, [], "Ошибки браузера и загрузки ресурсов");
  await writeFile(
    new URL("verification.json", output),
    JSON.stringify(
      {
        widths: results,
        errors,
        checks: [
          "Figma geometry",
          "fonts and images",
          "pagination",
          "keyboard focus",
          "hover and pressed",
          "idempotent initialization",
          "catalog and detail links",
        ],
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Проверены " +
      widths.length +
      " ширин, три кадра Figma, состояния, пагинация и переходы; ошибок нет.",
  );
} finally {
  await browser.close();
}
