import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.PRO_SAFU_DETAIL_BASE || "http://127.0.0.1:4191";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
});
const path = "/events/pro-safu/detail/";
const visibleCards = () => page.locator(".js-related-card:visible");
try {
  await page.goto(base + path);
  await page.evaluate(() => document.fonts.ready);
  const consent = page.locator(".js-cookie-banner-choice").last();
  if (await consent.isVisible()) await consent.click();
  assert.equal(await visibleCards().count(), 1, "One recommendation on mobile");
  const pager = page.locator(".js-pagination");
  assert.equal(await pager.isVisible(), true);
  await pager.getByRole("button", { name: "Следующее мероприятие", exact: true }).click();
  assert.equal(await visibleCards().getAttribute("id"), "related-card-2");
  assert.equal((await pager.locator('[aria-current="page"]').textContent()).trim(), "02");
  await pager.getByRole("button", { name: "Мероприятие 4", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(visibleCards()).toHaveAttribute("id", "related-card-4");
  assert.equal(await pager.locator(".js-page-next").isDisabled(), true);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(visibleCards()).toHaveCount(4);
  assert.equal(await pager.isVisible(), false);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(visibleCards()).toHaveCount(1);
  await expect(visibleCards()).toHaveAttribute("id", "related-card-4");
  const widths = [
    320, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
    1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920, 2560,
  ];
  const geometry = [];
  await mkdir("screenshots/pro-safu-detail", { recursive: true });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    await page.evaluate(() => document.fonts.ready);
    await expect(visibleCards()).toHaveCount(width <= 576 ? 1 : 4);
    const result = await page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
      };
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        hero: rect(".hero__card"),
        overview: rect(".event-about__inner"),
        outcomes: rect(".event-panel--outcomes"),
        cta: rect(".program-cta"),
        related: rect(".catalog__cards"),
        contacts: rect(".contacts"),
      };
    });
    assert.equal(result.overflow, false, `No overflow at ${width}px`);
    // Прямые координаты кадров Figma, без накопления округлённых высот.
    // На 390px учтены согласованные desktop-тексты описания и контактов.
    const expected = {
      1920: {
        hero: [100, 320, 1720, 650],
        overview: [100, 1050, 1720, 524],
        outcomes: [100, 1654, 1720, 656],
        cta: [100, 2390, 1720, 174],
        related: [100, 2724, 1720, 596],
        contacts: [0, 3400, 1920, 286],
      },
      390: {
        hero: [16, 296, 358, 1242],
        overview: [16, 1578, 358, 1249],
        outcomes: [16, 2867, 358, 944],
        cta: [16, 3851, 358, 242],
        related: [16, 4213, 358, 574],
        contacts: [0, 4891, 390, 540],
      },
    }[width];
    if (expected)
      for (const [block, values] of Object.entries(expected)) {
        Object.values(result[block]).forEach((value, i) =>
          assert.ok(
            Math.abs(value - values[i]) <= 1,
            `${width} ${block} ${i}: ${value} / ${values[i]}`,
          ),
        );
      }
    geometry.push({ width, ...result });
    if ([1920, 390].includes(width)) {
      if (width === 390)
        await pager.getByRole("button", { name: "Мероприятие 1", exact: true }).click();
      await page.screenshot({
        path: `screenshots/pro-safu-detail/page-${width}.png`,
        fullPage: true,
      });
    }
  }
  await page.goto(base + "/events/pro-safu/");
  await page.locator(".js-search").fill("Нервная проводимость");
  assert.equal(await page.locator(".js-event-card:visible").count(), 1);
  const format = page.locator('.js-topic:has([name="format"])');
  await format.locator(".js-topic-trigger").click();
  await format.getByRole("option", { name: "Квест", exact: true }).click();
  await format.locator(".js-topic-trigger").press("Escape");
  assert.equal(await page.locator(".js-event-card:visible").count(), 1);
  // Проверяем переход именно при blur поля поиска: повторный render не должен съесть click.
  await page.locator(".js-search").fill("Нервная проводимость и");
  await page.locator(".js-event-card:visible .event-card__more").click();
  await expect(page).toHaveURL(base + path);
  await page.locator('.breadcrumbs__link[href="/events/pro-safu/"]').click();
  await expect(page).toHaveURL(base + "/events/pro-safu/");
  assert.deepEqual(errors, []);
  await writeFile("screenshots/pro-safu-detail/geometry.json", JSON.stringify(geometry, null, 2));
  console.log(
    `Passed: pagination, keyboard, resize, catalog links, ${widths.length} widths; no browser/resource errors.`,
  );
} finally {
  await browser.close();
}
