import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4194";
const output = new URL("../screenshots/programs-detail/", import.meta.url);
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage();
const errors = [];
const metrics = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`${message.text()} ${message.location().url}`);
});
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().startsWith(base))
    errors.push(`${response.status()} ${response.url()}`);
});
page.on("request", (request) => {
  if (!["GET", "HEAD"].includes(request.method()))
    errors.push(`Unexpected request: ${request.method()}`);
});

// Измеряет реальную геометрию, переносы, шрифты и ресурсы после загрузки страницы.
async function measure(width) {
  await page.setViewportSize({ width, height: 1080 });
  await page.goto(base + "/programs/detail/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Закрываем общую плашку штатной кнопкой, если она перекрывает страницу.
  const consent = page.locator(".cookie-banner button").first();
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(async () => {
    document.querySelectorAll(".program-detail img").forEach((image) => {
      image.loading = "eager";
    });
    await Promise.all(
      [...document.querySelectorAll(".program-detail img")].map((image) =>
        image.decode().catch(() => undefined),
      ),
    );
  });
  return page.evaluate(() => {
    const root = document.querySelector(".program-detail");
    const rect = (node) => {
      const r = node.getBoundingClientRect();
      const s = getComputedStyle(node);
      return {
        x: r.x,
        y: r.y + scrollY,
        width: r.width,
        height: r.height,
        font: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        line: s.lineHeight,
        color: s.color,
        padding: s.padding,
        gap: s.gap,
        border: s.border,
        boxSizing: s.boxSizing,
        letterSpacing: s.letterSpacing,
        radius: s.borderRadius,
        shadow: s.boxShadow,
        display: s.display,
      };
    };
    const sections = Object.fromEntries(
      [
        ...root.querySelectorAll(
          ":scope > .section, .program-detail__content > .section, .program-facts",
        ),
      ].map((node) => [node.className, rect(node)]),
    );
    const overflow = [...root.querySelectorAll("*")]
      .filter(
        (node) =>
          getComputedStyle(node).display !== "none" &&
          node.getBoundingClientRect().width > 0 &&
          (node.getBoundingClientRect().right > innerWidth + 1 ||
            node.getBoundingClientRect().left < -1),
      )
      .map((node) => ({
        selector: node.className,
        left: node.getBoundingClientRect().left,
        right: node.getBoundingClientRect().right,
      }));
    return {
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      sections,
      navigation: rect(root.querySelector(".program-nav")),
      navigationLinks: [...root.querySelectorAll(".program-nav__link")].map(rect),
      reviewProperties: Object.fromEntries(
        [
          ".program-nav__link",
          ".program-about__text",
          ".program-materials__break",
          ".program-materials__icon",
          ".program-materials__item",
          ".program-contacts__tile",
        ].map((selector) => [selector, rect(root.querySelector(selector))]),
      ),
      contactGlowBlend: getComputedStyle(root.querySelector(".program-contacts"), "::before")
        .mixBlendMode,
      hero: rect(root.querySelector("h1")),
      photo: rect(root.querySelector(".program-hero__photo")),
      teacher: rect(root.querySelector(".teacher-card")),
      teachers: [...root.querySelectorAll(".teacher-card")].filter(
        (n) => n.getBoundingClientRect().height > 0,
      ).length,
      programs: [...root.querySelectorAll(".program-card")].filter(
        (n) => n.getBoundingClientRect().height > 0,
      ).length,
      broken: [...root.querySelectorAll("img")]
        .filter((n) => !n.complete || !n.naturalWidth)
        .map((n) => n.getAttribute("src")),
      images: [...root.querySelectorAll("img")]
        .filter((n) => n.getBoundingClientRect().height > 0)
        .map((n) => ({
          src: new URL(n.currentSrc).pathname,
          naturalWidth: n.naturalWidth,
          naturalHeight: n.naturalHeight,
          geometry: rect(n),
          objectFit: getComputedStyle(n).objectFit,
          objectPosition: getComputedStyle(n).objectPosition,
        })),
      buttons: [...root.querySelectorAll(".button, .program-nav__link")].map((n) => ({
        text: n.textContent.trim(),
        geometry: rect(n),
      })),
      fonts: [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => ({ family: font.family, weight: font.weight, status: font.status })),
      overflow,
    };
  });
}

try {
  await mkdir(output, { recursive: true });
  const widths = process.env.PROGRAM_DETAIL_QUICK
    ? [1920, 768, 390, 320]
    : [
        320, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200,
        1201, 1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920, 2560,
      ];
  for (const width of widths) {
    const value = await measure(width);
    metrics.push(value);
    if ([1920, 768, 390, 320].includes(width))
      await page.screenshot({
        path: fileURLToPath(new URL(`page-${width}.png`, output)),
        fullPage: true,
      });
  }
  await writeFile(
    new URL("metrics.json", output),
    JSON.stringify({ metrics, errors }, null, 2) + "\n",
  );
  for (const value of metrics)
    console.log(
      JSON.stringify({
        width: value.width,
        height: value.height,
        overflow: value.overflow,
        broken: value.broken,
        teachers: value.teachers,
        programs: value.programs,
        hero: value.hero,
        teacher: value.teacher,
        sections: value.sections,
      }),
    );
  assert.deepEqual(errors, [], "Не должно быть ошибок JavaScript и загрузки ресурсов");
  for (const value of metrics) {
    assert.deepEqual(value.broken, [], `Ресурсы ${value.width}`);
    assert.ok(
      value.scrollWidth <= value.width,
      `Горизонтальное переполнение ${value.width}: ${value.scrollWidth}`,
    );
    assert.ok(value.hero.font.includes("Unbounded"), "Заголовок использует исходный шрифт");
    assert.equal(
      value.reviewProperties[".program-nav__link"].letterSpacing,
      value.width <= 992 ? "normal" : "0.84px",
      `Навигация: tracking из узлов 16:1950 / 16:3315 / 16:2830, ширина ${value.width}`,
    );
    assert.equal(
      value.reviewProperties[".program-materials__break"].display,
      "inline",
      "Явные переносы полезных материалов сохранены на всех адаптивах",
    );
    if (value.width === 1920) {
      const sourceX = [
        100, 299.79998779296875, 586.5999755859375, 979.3999633789062, 1372.199951171875, 1669,
      ];
      for (const [index, link] of value.navigationLinks.entries()) {
        assert.ok(
          Math.abs(link.x - sourceX[index]) < 1,
          `Положение кнопки ${index + 1} соответствует 16:1950 с допуском 1px для метрик шрифта`,
        );
        assert.equal(link.height, 48, "Высота кнопки из макета");
      }
      assert.equal(value.reviewProperties[".program-about__text"].color, "rgb(11, 45, 78)");
      assert.equal(value.contactGlowBlend, "color-dodge", "Режим свечения 16:2446");
    }
    assert.equal(
      value.teachers,
      value.width <= 992 ? 4 : 6,
      "Количество преподавателей соответствует кадрам",
    );
    assert.equal(
      value.programs,
      value.width <= 992 ? 3 : 2,
      "Количество похожих программ соответствует кадрам",
    );
  }
  const links = page.locator(".program-nav__link");
  assert.equal(await links.count(), 6);
  assert.deepEqual(
    await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href"))),
    ["#about", "#scores", "#practice", "#practice", "#related", "#contacts"],
    "Полный состав и порядок навигации 16:1950",
  );
  for (const link of await links.all()) {
    const href = await link.getAttribute("href");
    assert.equal(await page.locator(href).count(), 1);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(base + "/programs/detail/");
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  const buttonPng = await page.locator(".program-nav__link").first().screenshot();
  const { data: pixels, info } = await sharp(buttonPng)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const glyphs = { left: info.width, top: info.height, right: 0, bottom: 0 };
  // Границы глифов эталона 16:1951; скругления и фон исключены из области замера.
  for (let y = 5; y < info.height - 5; y++) {
    for (let x = 10; x < info.width - 10; x++) {
      const offset = (y * info.width + x) * info.channels;
      if (pixels[offset] > 160 && pixels[offset + 1] > 160 && pixels[offset + 2] > 160) {
        glyphs.left = Math.min(glyphs.left, x);
        glyphs.top = Math.min(glyphs.top, y);
        glyphs.right = Math.max(glyphs.right, x);
        glyphs.bottom = Math.max(glyphs.bottom, y);
      }
    }
  }
  assert.deepEqual(
    glyphs,
    { left: 17, top: 20, right: 174, bottom: 30 },
    "Видимые глифы кнопки совпадают с эталоном 16:1951",
  );
  const quotas = page.locator(".program-card__quotas").first();
  await quotas.locator("summary").press("Enter");
  assert.equal(await quotas.evaluate((node) => node.open), true);
  await quotas.locator("summary").press("Enter");
  assert.equal(await quotas.evaluate((node) => node.open), false);
  await page.locator('.program-nav__link[href="#about"]').click();
  assert.equal(new URL(page.url()).hash, "#about");
  await page.locator(".program-hero__question").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .locator(".program-hero__question")
      .evaluate((node) => getComputedStyle(node).outlineStyle),
    "solid",
  );
  await page.locator(".program-hero__question").hover();
  await page.waitForTimeout(250);
  assert.equal(
    await page
      .locator(".program-hero__question")
      .evaluate((node) => getComputedStyle(node).backgroundColor),
    "rgb(0, 174, 239)",
  );
  await page.goto(base + "/programs/");
  assert.ok(
    await page.locator('a[href="/programs/detail/"]').count(),
    "Каталог содержит переход на детальную",
  );
  await page.locator('a[href="/programs/detail/"]').first().click();
  assert.equal(new URL(page.url()).pathname, "/programs/detail/");
  assert.deepEqual(errors, [], "Взаимодействия и переход каталога не создают ошибок");
  console.log(`Проверено ширин: ${metrics.length}; якоря, фокус, hover и переход каталога.`);
} finally {
  await browser.close();
}
