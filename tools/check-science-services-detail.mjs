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
      const control = (selector) => {
        const element = document.querySelector(selector);
        const style = getComputedStyle(element);
        return {
          box: element.getBoundingClientRect().toJSON(),
          fontSize: Number.parseFloat(style.fontSize),
          lineHeight: Number.parseFloat(style.lineHeight),
          padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
          border: style.borderWidth,
          color: style.color,
          backgroundColor: style.backgroundColor,
          fontFamily: style.fontFamily,
        };
      };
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
        apply: control(".service-hero__actions .button--accent"),
        details: control(".service-document .button--details"),
        document: control(".document-link"),
        documentTitle: control(".document-link__title"),
        priceLabel: control(".service-card__price-label"),
        documentIcons: [box(".document-link img"), box(".document-link__download")],
        equipmentText: control(".laboratory-card__description-text"),
        headingLineHeight: Number.parseFloat(
          getComputedStyle(document.querySelector(".center-heading")).lineHeight,
        ),
        requestButton: control(".button--request"),
        images: [...document.querySelectorAll("main img")].map((image) => ({
          src: image.getAttribute("src"),
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
          box: image.getBoundingClientRect().toJSON(),
          objectFit: getComputedStyle(image).objectFit,
        })),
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
      close(metrics.equipment.height, frame.equipmentHeight, width + " equipment height");
      close(metrics.service.height, frame.serviceHeight, width + " service height");
      close(
        metrics.apply.box.height,
        expected.currentProperties.smallButton.height,
        width + " apply",
      );
      close(
        metrics.apply.lineHeight,
        expected.currentProperties.smallButton.lineHeight,
        width + " apply line",
      );
      assert.deepEqual(
        metrics.apply.padding,
        expected.currentProperties.smallButton.padding.map((value) => value + "px"),
      );
      close(
        metrics.details.box.height,
        expected.currentProperties.detailsButton.height,
        width + " details",
      );
      close(
        metrics.details.lineHeight,
        expected.currentProperties.detailsButton.lineHeight,
        width + " details line",
      );
      assert.deepEqual(
        metrics.details.padding,
        expected.currentProperties.detailsButton.padding.map((value) => value + "px"),
      );
      close(metrics.document.box.height, frame.documentHeight, width + " document height");
      assert.deepEqual(metrics.document.padding, ["24px", "24px", "24px", "24px"]);
      close(
        metrics.documentTitle.fontSize,
        expected.currentProperties.documents.fontSize,
        width + " document font",
      );
      close(
        metrics.documentTitle.lineHeight,
        expected.currentProperties.documents.lineHeight,
        width + " document line",
      );
      close(
        metrics.priceLabel.lineHeight,
        expected.currentProperties.priceLabel.lineHeight,
        width + " price line",
      );
      for (const icon of metrics.documentIcons) {
        close(icon.width, 24, width + " document icon width");
        close(icon.height, 24, width + " document icon height");
      }
      close(
        metrics.requestButton.box.height,
        frame.requestButton.height,
        width + " request button",
      );
      if (width === 1920)
        close(
          metrics.headingLineHeight,
          expected.currentProperties.desktopHeading.lineHeight,
          "desktop heading line",
        );
      if (width <= 768)
        close(metrics.equipmentText.box.height, 48, width + " equipment visible text");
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

  const states = [];
  const stateCases = [
    {
      name: "hero-apply",
      selector: ".service-hero__actions .button--accent",
      property: "backgroundColor",
      hover: "rgb(0, 174, 239)",
      active: "rgb(35, 66, 96)",
    },
    {
      name: "hero-question",
      selector: ".service-hero__actions .button--secondary",
      property: "backgroundColor",
      hover: "rgb(35, 66, 96)",
      active: "rgb(182, 192, 202)",
    },
    {
      name: "service-details",
      selector: ".service-card__footer .button--details",
      property: "color",
      hover: "rgb(0, 174, 239)",
      active: "rgb(35, 66, 96)",
    },
    {
      name: "request",
      selector: ".button--request",
      property: "backgroundColor",
      hover: "rgb(0, 174, 239)",
      active: "rgb(182, 192, 202)",
    },
    {
      name: "document",
      selector: ".document-link",
      property: "backgroundColor",
      hover: "rgb(224, 237, 247)",
      active: "rgb(201, 225, 241)",
    },
    {
      name: "pagination-arrow",
      selector: ".js-page-next",
      property: "backgroundColor",
      hover: "rgb(0, 174, 239)",
      active: "rgb(102, 206, 245)",
    },
  ];
  for (const test of stateCases) {
    const element = page.locator(test.selector).first();
    await element.hover();
    await page.waitForTimeout(200);
    const hover = await element.evaluate(
      (node, property) => getComputedStyle(node)[property],
      test.property,
    );
    assert.equal(hover, test.hover, test.name + " hover");
    await element.screenshot({ path: fileURLToPath(new URL(test.name + "-hover.png", output)) });
    await page.mouse.down();
    try {
      await page.waitForTimeout(200);
      const active = await element.evaluate(
        (node, property) => getComputedStyle(node)[property],
        test.property,
      );
      assert.equal(active, test.active, test.name + " active");
      states.push({ name: test.name, hover, active });
      await element.screenshot({ path: fileURLToPath(new URL(test.name + "-active.png", output)) });
    } finally {
      await page.mouse.up();
    }
  }
  const documentLink = page.locator(".document-link").first();
  await documentLink.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.ok(
    await documentLink.evaluate((node) => {
      const style = getComputedStyle(node);
      return (
        node.matches(":focus-visible") &&
        Number.parseFloat(style.outlineWidth) >= 2 &&
        style.outlineStyle !== "none"
      );
    }),
    "Документ имеет видимый клавиатурный фокус",
  );

  await page.getByRole("button", { name: "Страница 1", exact: true }).click();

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
        states,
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
