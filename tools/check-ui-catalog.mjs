import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.UI_BASE_URL || "http://127.0.0.1:4173";
const pages = JSON.parse(await readFile(new URL("../ui/data/pages.json", import.meta.url), "utf8"));
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32" ? { channel: "chrome" } : {}),
});
const page = await browser.newPage();
const errors = [];

page.on("pageerror", (error) => errors.push(error.message));

// Проверяем каталог отдельно: статистика и чтение журналов не запускаются.
try {
  await page.goto(`${base}/ui/`, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => !document.querySelector(".js-remarks-status").textContent.includes("Загрузка"),
  );

  assert.equal(await page.locator(".catalog__card").count(), pages.length);
  assert.equal(await page.locator(".js-catalog-total").textContent(), String(pages.length));
  assert.deepEqual(
    await page.locator(".catalog__number").allTextContents(),
    pages.map((_, index) => `№ ${index + 1}`),
  );
  assert.deepEqual(
    await page
      .locator(".catalog__card h2 a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
    pages.map((entry) => entry.url),
  );
  assert.equal(await page.locator(".catalog__dates").count(), pages.length);
  assert.ok(await page.locator(".catalog__dates time").count());
  assert.equal(await page.locator("details").getAttribute("open"), null);
  assert.equal(await page.locator(".js-remarks").isVisible(), false);

  await page.locator("summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".js-remarks").isVisible(), true);

  const remarks = await (await page.request.get(`${base}/__ui/remarks`)).json();
  assert.equal(await page.locator(".js-remarks li").count(), remarks.length);

  await page.keyboard.press("Space");
  assert.equal(await page.locator(".js-remarks").isVisible(), false);

  for (const width of [320, 390, 576, 768, 992, 1200, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });

    const layout = await page.evaluate(() => {
      const catalog = document.querySelector(".catalog").getBoundingClientRect();
      const cards = [...document.querySelectorAll(".catalog__card")].map((card) => {
        const { x, y, width, right, bottom } = card.getBoundingClientRect();
        return { x, y, width, right, bottom };
      });

      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        width: catalog.width,
        cards,
      };
    });

    assert.equal(layout.overflow, false, `${width}: нет горизонтального переполнения`);
    assert.ok(layout.cards[0].width <= layout.width, `${width}: карточки внутри сетки`);

    if (width >= 768) {
      assert.equal(layout.cards[0].y, layout.cards[1].y, `${width}: несколько плиток в ряду`);
    }

    for (const [index, card] of layout.cards.entries()) {
      if (index) {
        const previous = layout.cards[index - 1];

        if (Math.abs(card.y - previous.y) < 1) {
          assert.ok(card.x > previous.right, `${width}: порядок слева направо`);
        } else {
          assert.ok(card.y > previous.bottom, `${width}: перенос на следующий ряд`);
          assert.ok(card.x <= previous.x, `${width}: новый ряд начинается слева`);
        }
      }
    }
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "screenshots/ui/catalog-1920.png" });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({ path: "screenshots/ui/catalog-390.png" });

  await page.route("**/__ui/remarks", (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await page.locator(".js-remarks-status").textContent(), /Не удалось загрузить/);
  assert.equal(await page.locator(".catalog__card").count(), pages.length);
  assert.deepEqual(errors, []);

  console.log(`UI: ${pages.length} страниц, номера, даты, спойлер, ошибка загрузки, 8 ширин — OK.`);
} finally {
  await browser.close();
}
