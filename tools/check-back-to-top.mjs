import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.BACK_TO_TOP_BASE_URL || "http://127.0.0.1:4192";
const directory = "screenshots/back-to-top";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
const measurements = [];
page.on("pageerror", (error) => errors.push(error.message));

async function scrollTo(y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

async function geometry() {
  return page.evaluate(() => {
    const button = document.querySelector(".js-back-to-top");
    const icon = button.querySelector(".back-to-top__icon");
    const footer = document.querySelector("footer");
    const rect = button.getBoundingClientRect();
    const style = getComputedStyle(button);
    return {
      hidden: button.hidden,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      bottom: rect.bottom,
      rightGap: innerWidth - rect.right,
      bottomGap: innerHeight - rect.bottom,
      footerTop: footer.getBoundingClientRect().top,
      background: style.backgroundColor,
      color: style.color,
      radius: style.borderRadius,
      shadow: style.boxShadow,
      padding: style.padding,
      iconWidth: icon.getBoundingClientRect().width,
      iconHeight: icon.getBoundingClientRect().height,
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

async function settleFooter() {
  await page.locator("footer").evaluate(async (footer) => {
    await Promise.all(
      footer.getAnimations({ subtree: true }).map((animation) => animation.finished),
    );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

try {
  await mkdir(directory, { recursive: true });
  await page.goto(base, { waitUntil: "networkidle" });
  assert.equal(await page.locator(".js-back-to-top").count(), 1, "Общая кнопка подключена");
  await page.locator('[data-cookie-consent="necessary"]').click();
  for (const width of [1920, 1400, 993, 992, 769, 768, 767, 576, 390, 320]) {
    const height = width < 768 ? 733 : 900;
    const gap = width <= 768 ? 16 : 24;
    await page.setViewportSize({ width, height });
    await page.goto(base, { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Вернуться вверх", exact: true });
    await scrollTo(height - 1);
    assert.equal(await button.isVisible(), false, `${width}: первый экран`);
    await scrollTo(height);
    assert.equal(await button.isVisible(), true, `${width}: второй экран`);
    const floating = await geometry();
    assert.equal(floating.width, 60);
    assert.equal(floating.height, 60);
    assert.equal(floating.iconWidth, 24);
    assert.equal(floating.iconHeight, 24);
    assert.equal(floating.rightGap, gap);
    assert.equal(floating.bottomGap, gap);
    assert.equal(floating.background, "rgba(255, 255, 255, 0.5)");
    assert.equal(floating.color, "rgb(11, 45, 78)");
    assert.equal(floating.radius, "4px");
    assert.equal(floating.overflow, false);
    await scrollTo(
      await page
        .locator("footer")
        .evaluate((el) => el.getBoundingClientRect().top + scrollY - innerHeight + 180),
    );
    const stopped = await geometry();
    assert.ok(
      Math.abs(stopped.footerTop - stopped.bottom - gap) < 1,
      `${width}: остановка перед подвалом`,
    );
    await page.locator(".js-footer-toggle").click();
    await settleFooter();
    const expanded = await geometry();
    assert.ok(expanded.bottom <= expanded.footerTop - gap + 1, `${width}: раскрытый подвал`);
    await page.locator(".js-footer-toggle").click();
    await settleFooter();
    await scrollTo(height);
    await page.keyboard.press("Tab");
    await button.focus();
    assert.notEqual(await button.evaluate((el) => getComputedStyle(el).outlineStyle), "none");
    if ([1920, 390].includes(width)) {
      await button.evaluate((el) => el.blur());
      const bounds = await button.boundingBox();
      await page.screenshot({
        path: `${directory}/${width}-button.png`,
        clip: { x: bounds.x - 3, y: bounds.y - 3, width: 68, height: 68 },
      });
      await page.screenshot({ path: `${directory}/${width}-page.png` });
      await scrollTo(
        await page
          .locator("footer")
          .evaluate((el) => el.getBoundingClientRect().top + scrollY - innerHeight + 180),
      );
      await page.screenshot({ path: `${directory}/${width}-footer.png` });
      await scrollTo(height);
      await button.focus();
    }
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => scrollY === 0);
    assert.equal(await button.isVisible(), false);
    assert.equal(
      await page.locator(".js-back-to-top").evaluate((el) => el === document.activeElement),
      false,
    );
    measurements.push({ width, height, floating, stopped });
  }

  // Все публичные страницы сборки, включая вложенные и отдельную оболочку иностранцев.
  const outputs = JSON.parse(await readFile("dist/layout-assets.json", "utf8"));
  const paths = outputs.filter((file) => file.endsWith(".html") && !file.startsWith("ui/"));
  for (const path of paths) {
    await page.goto(`${base}/${path}`, { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator(".js-back-to-top").count(), 1, path);
    await scrollTo(0);
    assert.equal(await page.locator(".js-back-to-top").isVisible(), false, path);
  }
  await page.goto(`${base}/foreign-students/`, { waitUntil: "networkidle" });
  await scrollTo(
    await page
      .locator("footer")
      .evaluate((el) => el.getBoundingClientRect().top + scrollY - innerHeight + 180),
  );
  const foreign = await geometry();
  assert.ok(foreign.bottom <= foreign.footerTop - 16 + 1);

  await page.goto(base, { waitUntil: "networkidle" });
  // Открываем панели на прокрученной странице, не прокручивая шапку в видимую область.
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base, { waitUntil: "networkidle" });
    for (const panel of ["search", "menu"]) {
      await scrollTo(1000);
      assert.equal(await page.locator(".js-back-to-top").isVisible(), true);
      await page.locator(`[data-header-toggle="${panel}"]`).evaluate((el) => el.click());
      await scrollTo(1000);
      assert.equal(await page.locator(".js-back-to-top").isVisible(), false, `${width}: ${panel}`);
      await page.keyboard.press("Escape");
      await scrollTo(1000);
      assert.equal(
        await page.locator(".js-back-to-top").isVisible(),
        true,
        `${width}: закрытие ${panel}`,
      );
    }
  }
  await page.goto(`${base}/foreign-students/`, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 900 });
  for (const panel of ["search", "menu"]) {
    await scrollTo(1000);
    assert.equal(await page.locator(".js-back-to-top").isVisible(), true);
    await page
      .locator(`[data-student-open="${panel}"]`)
      .first()
      .evaluate((el) => el.click());
    await scrollTo(1000);
    assert.equal(
      await page.locator(".js-back-to-top").isVisible(),
      false,
      `foreign-students: ${panel}`,
    );
    await page.keyboard.press("Escape");
    await scrollTo(1000);
    assert.equal(await page.locator(".js-back-to-top").isVisible(), true);
  }
  await page.goto(base, { waitUntil: "networkidle" });
  await scrollTo(1000);
  await page.setViewportSize({ width: 733, height: 390 });
  await scrollTo(1000);
  assert.equal((await geometry()).bottomGap, 16, "Мобильная альбомная ориентация");
  await page.setViewportSize({ width: 390, height: 733 });
  await scrollTo(1000);
  assert.equal((await geometry()).bottomGap, 16, "Возврат в портретную ориентацию");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await scrollTo(1000);
  await page.getByRole("button", { name: "Вернуться вверх", exact: true }).click();
  assert.equal(await page.evaluate(() => scrollY), 0, "Без анимации при reduced motion");
  // Короткая страница без прокрутки не показывает кнопку.
  await page.evaluate(() => {
    document.querySelector("main").style.display = "none";
    document.querySelector("footer").style.display = "none";
  });
  await page.waitForTimeout(100);
  assert.equal(await page.locator(".js-back-to-top").isVisible(), false);
  assert.deepEqual(errors, []);
  await writeFile(`${directory}/measurements.json`, JSON.stringify(measurements, null, 2) + "\n");
  console.log(
    `Проверены ${paths.length} публичных страниц, 10 ширин, порог, подвал, клавиатура и reduced motion.`,
  );
} finally {
  await browser.close();
}
