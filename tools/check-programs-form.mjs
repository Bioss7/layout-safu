import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4195";
const output = new URL("../screenshots/programs/", import.meta.url);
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

const page = await browser.newPage();
const errors = [];
const posts = [];
const geometry = [];
const frames = {
  1920: { y: 2762, height: 797, formHeight: 597 },
  768: { y: 3335, height: 1152, formHeight: 752 },
  390: { y: 4407, height: 1572, formHeight: 848 },
};

// Запоминает ошибки исполнения, чтобы проверка не скрыла поломанный интерфейс.
page.on("pageerror", (error) => errors.push(error.message));

// Демонстрационная форма не должна отправлять персональные данные.
page.on("request", (request) => {
  if (request.method() === "POST") posts.push(request.url());
});

try {
  await mkdir(output, { recursive: true });

  for (const width of [1920, 768, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(`${base}/programs/`);
    await page.evaluate(() => document.fonts.ready);

    const block = page.locator(".contacts--catalog");
    await block.scrollIntoViewIfNeeded();
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".contacts--catalog img")]
        .filter((image) => image.getClientRects().length > 0)
        .every((image) => image.complete && image.naturalWidth > 0),
    );
    const measurements = await block.evaluate((root) => {
      const bounds = root.getBoundingClientRect();
      const result = {
        block: { x: bounds.x, y: bounds.y + scrollY, width: bounds.width, height: bounds.height },
      };
      const selectors = [
        ".contacts__inner",
        ".contacts__content",
        ".contacts__title",
        ".contacts__intro",
        ".contacts__details",
        ".contact-form",
        ".contact-form__fields",
        ".contact-form__inputs",
        ".contact-form__actions",
        ".contact-form__consent",
        ".contact-form__submit",
        ".contact-form__promise",
      ];

      for (const selector of selectors) {
        const element = root.querySelector(selector);
        const rectangle = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        result[selector] = {
          x: rectangle.x - bounds.x,
          y: rectangle.y - bounds.y,
          width: rectangle.width,
          height: rectangle.height,
          padding: style.padding,
          gap: style.gap,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          color: style.color,
          backgroundColor: style.backgroundColor,
        };
      }

      return result;
    });
    geometry.push({ width, ...measurements });

    assert.equal(measurements[".contact-form"].height, frames[width].formHeight);

    if (width === 1920 || width === 390) {
      assert.equal(measurements.block.height, frames[width].height);
    }

    // Исключаем только общие служебные оверлеи, не подменяя CSS проверяемых блоков.
    const screenshot = new URL(`contacts-${width}.png`, output);
    await block.screenshot({
      path: fileURLToPath(screenshot),
      style:
        ".cookie-banner,.demo-menu-anchor,.skip-link,.back-to-top{visibility:hidden!important}",
    });

    const reference = new URL(
      `../programs/figma/screenshots/default-${width}.png`,
      import.meta.url,
    );
    const cropped = await sharp(fileURLToPath(reference))
      .extract({ left: 0, top: frames[width].y, width, height: frames[width].height })
      .png()
      .toBuffer();
    const referenceOutput = new URL(`contacts-${width}-figma.png`, output);
    await sharp(cropped).toFile(fileURLToPath(referenceOutput));
    const actual = await sharp(fileURLToPath(screenshot)).metadata();
    const comparison = new URL(`contacts-${width}-comparison.png`, output);
    await sharp({
      create: {
        width: width * 2,
        height: Math.max(frames[width].height, actual.height),
        channels: 3,
        background: "#eeeeee",
      },
    })
      .composite([
        { input: cropped, left: 0, top: 0 },
        { input: fileURLToPath(screenshot), left: width, top: 0 },
      ])
      .png()
      .toFile(fileURLToPath(comparison));
  }

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${base}/programs/`);
  await page.locator(".js-cookie-banner-choice").first().click();
  const form = page.locator(".js-contact-form");
  const menu = page.locator(".js-demo-menu");

  await form.locator('[type="submit"]').click();
  assert.equal(
    await form.locator('input[aria-invalid="true"],textarea[aria-invalid="true"]').count(),
    7,
  );
  assert.equal(await page.locator(":focus").getAttribute("role"), "combobox");

  await menu.locator("summary").click();
  await menu.locator('[data-target="form"][data-state="filled"]').click();
  await page.waitForFunction(
    () => document.querySelector('.js-contact-form [name="surname"]').value === "Иванова",
  );
  await menu.locator("summary").click();
  await form.locator('[type="submit"]').click();
  await page.waitForFunction(() =>
    document.querySelector(".contact-form__status").textContent.includes("Заявка не отправлена"),
  );
  await form.locator(".js-contact-form-retry").click();
  assert.equal(await form.locator('[name="surname"]').inputValue(), "Иванова");

  await form.locator('[name="email"]').fill("invalid");
  await form.locator('[name="phone"]').fill("123");
  await form.locator('[name="consent"]').uncheck();
  await form.locator('[type="submit"]').click();

  for (const name of ["email", "phone", "consent"]) {
    assert.equal(await form.locator(`[name="${name}"]`).getAttribute("aria-invalid"), "true");
  }

  await menu.locator("summary").click();
  await menu.locator('[data-target="form"][data-state="open"]').click();
  await page.waitForFunction(
    () =>
      document.querySelector(".js-contact-form-topic-trigger").getAttribute("aria-expanded") ===
      "true",
  );
  await menu.locator("summary").click();
  await form.locator(".js-contact-form-topic-trigger").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  assert.equal(
    await form.locator(".js-contact-form-topic-trigger").getAttribute("aria-expanded"),
    "false",
  );

  await menu.locator("summary").click();
  await menu.locator('[data-target="form"][data-state="error"]').click();
  await page.waitForFunction(() =>
    document.querySelector(".contact-form__status").textContent.includes("Демонстрация ошибки"),
  );
  await menu.locator('[data-target="form"][data-state="retry"]').click();
  await form.locator('[name="surname"]').waitFor({ state: "visible" });
  assert.equal(await form.locator('[name="surname"]').inputValue(), "Иванова");
  await menu.locator('[data-target="catalog"][data-state="error"]').click();
  await page.locator(".js-catalog-error").waitFor({ state: "visible" });

  assert.deepEqual(errors, []);
  assert.deepEqual(posts, []);
  await writeFile(new URL("contacts-geometry.json", output), JSON.stringify(geometry, null, 2));
  console.log(
    "Форма: валидация, клавиатура, меню, деморезультат и повтор — успешно; POST и ошибок JS нет.",
  );
  console.log(
    geometry.map((row) => ({
      width: row.width,
      contacts: row.block.height,
      form: row[".contact-form"].height,
    })),
  );
} finally {
  await browser.close();
}
