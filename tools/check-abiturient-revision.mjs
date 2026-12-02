import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32"
    ? {
        executablePath:
          process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
      }
    : {}),
});
const baseURL = process.env.ABITURIENT_BASE_URL || "http://127.0.0.1:4173";
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [1920, 1440, 1200, 992, 768, 576, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(`${baseURL}/abiturient/`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator(".review-card");
    assert.equal(await cards.count(), 4, "Четыре истории без демонстрационных повторов");
    assert.equal(new Set(await cards.locator(".review-card__title").allTextContents()).size, 4);
    assert.equal(await page.locator(".js-reviews").evaluate((e) => e.swiper.realIndex), 0);
    const navigation = page.locator(".reviews-slider__pagination");
    assert.equal(
      await navigation.isVisible(),
      width <= 1200,
      "Навигация нужна только при прокрутке",
    );
    if (width <= 1200) {
      await page.locator(".js-reviews-next").click();
      await page.waitForFunction(() => document.querySelector(".js-reviews").swiper.realIndex > 0);
      assert.equal(await page.locator('.js-review-dot[aria-current="true"]').count(), 1);
      for (const dot of await page.locator(".js-review-dot").all()) {
        const target = Number(await dot.getAttribute("data-review-slide"));
        await dot.click();
        await page.waitForFunction(
          (target) => document.querySelector(".js-reviews").swiper.snapIndex === target,
          target,
        );
      }
    }
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Нет переполнения: ${width}`,
    );
  }
  await page.locator(".swiper-slide-active .js-review-read").first().click();
  await page.locator(".js-info-dialog").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#faq-tab-budget").getAttribute("aria-selected"), "true");
  await page.locator("#applicant-name").fill("Тест");
  await page.locator("#applicant-email").fill("test@example.com");
  await page.locator("#applicant-question").fill("Как подать документы?");
  await page.locator(".js-topic-trigger").click();
  await page.locator(".js-topic-option").first().click();
  await page.locator(".js-question-submit").click();
  assert.equal(await page.locator("#applicant-consent").getAttribute("aria-invalid"), "true");
  await page.locator("#applicant-consent").check();
  await page.locator(".js-question-submit").click();
  assert.match(await page.locator(".js-form-status").textContent(), /не отправлено/);
  assert.deepEqual(errors, []);
  console.log("Обновление 02.12: четыре истории, навигация, FAQ, согласие и адаптивность — OK");
} finally {
  await browser.close();
}
