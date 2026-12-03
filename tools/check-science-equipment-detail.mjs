import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/science-equipment-detail/", import.meta.url);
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
await mkdir(output, { recursive: true });
const page = await browser.newPage();
page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    errors.push(`${response.status()} ${response.url()}`);
});
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) <= 1, `${label}: ${actual} vs ${expected}`);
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
    await page.goto(base + "/science-equipment/detail/", { waitUntil: "networkidle" });
    await page.locator(".center-gallery").waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
    });
    const metrics = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
      const type = (selector) => {
        const computed = getComputedStyle(document.querySelector(selector));
        return {
          size: computed.fontSize,
          line: computed.lineHeight,
          weight: computed.fontWeight,
          padding: computed.padding,
        };
      };
      return {
        width: innerWidth,
        overflow: document.documentElement.scrollWidth > innerWidth,
        hero: box(".equipment-hero"),
        gallery: box(".center-gallery"),
        photo: box(".center-gallery__image"),
        technical: box(".section--equipment-specifications .center-heading"),
        services: box(".section--equipment-services .center-heading"),
        request: box(".service-request"),
        card: box(".service-card"),
        titleType: type(".equipment-hero__title"),
        buttonType: type(".button--primary"),
        cards: [...document.querySelectorAll(".js-page-panel:not([hidden]) .service-card")].filter(
          (card) => card.getBoundingClientRect().width > 0,
        ).length,
        brokenImages: [...document.images]
          .filter((image) => !image.complete || !image.naturalWidth)
          .map((image) => image.getAttribute("src")),
        fonts:
          document.fonts.check("16px Montserrat") && document.fonts.check("24px HS_LunaObscura"),
      };
    });
    assert.equal(metrics.overflow, false, `Переполнение: ${width}`);
    assert.deepEqual(metrics.brokenImages, [], `Изображения: ${width}`);
    assert.ok(metrics.fonts, `Шрифты: ${width}`);
    assert.equal(metrics.titleType.size, width <= 576 ? "24px" : width <= 1200 ? "28px" : "32px");
    assert.equal(metrics.titleType.line, width <= 576 ? "32px" : width <= 1200 ? "40px" : "52px");
    assert.deepEqual(metrics.buttonType, {
      size: "16px",
      line: "24px",
      weight: "400",
      padding: "18px 24px",
    });
    assert.equal(metrics.cards, width <= 576 ? 1 : width <= 1200 ? 2 : 4);
    if ([1920, 768, 390].includes(width)) {
      const context = JSON.parse(
        await readFile(
          new URL("../science-equipment/detail/figma/context.json", import.meta.url),
          "utf8",
        ),
      );
      const frame = context.frames.find((item) => item.w === width);
      const topNode = (name) => frame.nodes.find((node) => node.name === name);
      near(
        metrics.technical.y,
        topNode("Технические характеристики").y,
        `${width}: характеристики`,
      );
      near(metrics.services.y, topNode("Возможности и виды работ").y, `${width}: услуги`);
      near(metrics.request.y, topNode("Обращение и Footer").y, `${width}: обращение`);
      near(metrics.request.height, topNode("Обсудить задачу").h, `${width}: высота обращения`);
      near(metrics.photo.width, topNode("Фото оборудования").w, `${width}: фото ширина`);
      near(metrics.photo.height, topNode("Фото оборудования").h, `${width}: фото высота`);
      near(metrics.card.width, topNode("Card услуги").w, `${width}: карточка ширина`);
      near(metrics.card.height, topNode("Card услуги").h, `${width}: карточка высота`);
      await page.screenshot({
        path: fileURLToPath(new URL(`${width}.png`, output)),
        fullPage: true,
      });
    }
    results.push(metrics);
  }
  await page.setViewportSize({ width: 390, height: 1080 });
  await page.goto(base + "/science-equipment/detail/", { waitUntil: "networkidle" });
  const galleryNext = page.locator(".js-center-gallery-next");
  const galleryPrevious = page.locator(".js-center-gallery-prev");
  const count = page.locator(".js-center-gallery-count");
  await galleryPrevious.click();
  assert.match(await count.innerText(), /6 \/ 6/);
  assert.equal(await page.locator(".slider-dots__dot:visible").count(), 5);
  await galleryNext.click();
  assert.match(await count.innerText(), /1 \/ 6/);
  await galleryNext.focus();
  await page.keyboard.press("ArrowRight");
  assert.match(await count.innerText(), /2 \/ 6/);
  await page.locator(".slider-dots__dot").nth(3).click();
  assert.match(await count.innerText(), /4 \/ 6/);
  await page.locator(".js-page").nth(5).click();
  assert.equal(await page.locator('.js-page[aria-current="page"]').innerText(), "06");
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  await page.locator(".js-page-prev").click();
  assert.equal(await page.locator('.js-page[aria-current="page"]').innerText(), "05");
  await page.setViewportSize({ width: 1920, height: 1080 });
  assert.equal(await page.locator(".js-page-panel:not([hidden]) .service-card:visible").count(), 4);
  // Повторная загрузка скриптов не должна добавлять второй обработчик.
  await page.addScriptTag({ url: base + "/science-equipment/detail/assets/js/center-gallery.js" });
  await page.addScriptTag({
    url: base + "/science-equipment/detail/assets/js/catalog-pagination.js",
  });
  await galleryNext.click();
  assert.match(await count.innerText(), /5 \/ 6/);
  await page.locator(".js-page-prev").click();
  assert.equal(await page.locator('.js-page[aria-current="page"]').innerText(), "04");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await page
    .locator(".button--primary")
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  assert.equal(reduced, "0s");
  // Цвета взяты из вариантов Figma; сравниваем и hover, и удержание кнопки.
  const states = [
    [
      ".button--primary",
      "backgroundColor",
      "rgb(11, 45, 78)",
      "rgb(0, 174, 239)",
      "rgb(35, 66, 96)",
    ],
    [
      ".button--request",
      "backgroundColor",
      "rgb(255, 255, 255)",
      "rgb(0, 174, 239)",
      "rgb(182, 192, 202)",
    ],
    [
      ".js-page-next",
      "backgroundColor",
      "rgba(11, 45, 78, 0.05)",
      "rgb(0, 174, 239)",
      "rgb(102, 206, 245)",
    ],
    [".button--details", "color", "rgb(11, 45, 78)", "rgb(0, 174, 239)", "rgb(35, 66, 96)"],
  ];
  for (const width of [1920, 768, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    for (const [selector, property, normal, hover, pressed] of states) {
      const element = page.locator(selector).filter({ visible: true }).first();
      await page.mouse.move(0, 0);
      assert.equal(
        await element.evaluate((node, key) => getComputedStyle(node)[key], property),
        normal,
        `${width}: ${selector} default`,
      );
      await element.hover();
      assert.equal(
        await element.evaluate((node, key) => getComputedStyle(node)[key], property),
        hover,
        `${width}: ${selector} hover`,
      );
      await page.mouse.down();
      assert.equal(
        await element.evaluate((node, key) => getComputedStyle(node)[key], property),
        pressed,
        `${width}: ${selector} pressed`,
      );
      await element.screenshot({
        path: fileURLToPath(new URL(`state-${width}-${selector.slice(1)}.png`, output)),
      });
      // Отпускаем за пределами элемента, не выполняя переход ссылки-заглушки.
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
  }
  await page.locator(".button--primary").focus();
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => document.activeElement.matches(":focus-visible")));
  const touchContext = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 1080 },
  });
  const touchPage = await touchContext.newPage();
  touchPage.on("pageerror", (error) => errors.push(error.message));
  await touchPage.goto(base + "/science-equipment/detail/", { waitUntil: "networkidle" });
  const touchSession = await touchContext.newCDPSession(touchPage);
  const imageBox = await touchPage.locator(".center-gallery__image").boundingBox();
  const y = imageBox.y + imageBox.height / 2;
  await touchSession.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 300, y }],
  });
  await touchSession.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: 160, y }],
  });
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.match(await touchPage.locator(".js-center-gallery-count").innerText(), /2 \/ 6/);
  await touchSession.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 300, y }],
  });
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  assert.match(await touchPage.locator(".js-center-gallery-count").innerText(), /2 \/ 6/);
  await touchContext.close();
  const empty = await browser.newPage();
  empty.on("pageerror", (error) => errors.push(error.message));
  await empty.goto("about:blank");
  for (const script of ["center-gallery", "catalog-pagination"])
    await empty.addScriptTag({
      content: await readFile(
        new URL(`../science-equipment/detail/assets/js/${script}.js`, import.meta.url),
        "utf8",
      ),
    });
  await empty.close();
  assert.deepEqual(errors, [], "Ошибки браузера и загрузки ресурсов");
  await writeFile(
    new URL("verification.json", output),
    JSON.stringify({ results, errors, interactions: "passed" }, null, 2),
  );
  console.log(
    `Проверены ${widths.length} ширин, галерея, пагинация, клавиатура и повторная инициализация.`,
  );
} finally {
  await browser.close();
}
