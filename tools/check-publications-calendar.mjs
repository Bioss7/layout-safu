import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/publications/", import.meta.url);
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
const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
const errors = [];
const report = [];
page.setDefaultTimeout(5000);
page.on("pageerror", (error) => errors.push(error.message));

// Восстанавливает диапазон публичным событием без изменения фильтров каталога.
async function setRange(calendar, from, to) {
  await calendar.evaluate(
    (node, detail) => {
      node.dispatchEvent(new CustomEvent("calendar:set", { detail }));
    },
    { from, to },
  );
}

// Проверяет доступную геометрию, а не только отсутствие переполнения документа.
async function fits(popup, width) {
  const rect = await popup.boundingBox();
  assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width + 1);
  return rect;
}

try {
  await mkdir(output, { recursive: true });
  await page.goto(`${base}/publications/`, { waitUntil: "networkidle" });
  await page.locator(".js-demo-menu").evaluate((node) => {
    node.hidden = true;
  });
  await page.addStyleTag({ content: ".cookie-banner { display: none !important; }" });
  const publication = page.locator('.js-calendar[data-calendar-kind="publication"]');
  await publication.locator(".js-calendar-toggle").click();
  const pubPopup = publication.locator(".js-calendar-popup");
  await pubPopup.waitFor({ state: "visible" });
  await publication.locator('.air-datepicker-cell[data-iso-date="2026-11-10"]').click();
  await publication.locator('.air-datepicker-cell[data-iso-date="2026-11-24"]').click();
  await page.waitForFunction(() =>
    document
      .querySelector('.js-calendar[data-calendar-kind="publication"] .calendar__summary')
      .textContent.includes("24 ноя"),
  );
  assert.equal(
    await publication.locator(".calendar__summary").textContent(),
    "10 ноя — 24 ноя 2026",
  );
  await pubPopup.press("Escape");
  assert.equal(
    await publication
      .locator(".js-calendar-toggle")
      .evaluate((node) => node === document.activeElement),
    true,
  );
  await page.locator('.js-catalog-tab[data-tab="patents"]').click();
  const calendar = page.locator('.js-calendar[data-calendar-kind="patent"]');
  const from = calendar.locator(".js-calendar-from");
  const to = calendar.locator(".js-calendar-to");
  const popup = calendar.locator(".js-calendar-popup");
  await from.fill("29.02.2024");
  await to.fill("01.03.2024");
  await to.press("Tab");
  assert.equal(await from.getAttribute("aria-invalid"), null);
  await from.fill("29.02.2025");
  await from.press("Tab");
  assert.equal(await from.getAttribute("aria-invalid"), "true");
  assert.equal(await calendar.locator(".js-calendar-error").isVisible(), true);
  await from.fill("02.03.2024");
  await from.press("Tab");
  assert.equal(await from.getAttribute("aria-invalid"), "true");
  await setRange(calendar, "2025-12-31", "2026-01-02");
  assert.equal(await from.inputValue(), "31.12.2025");
  assert.equal(await to.inputValue(), "02.01.2026");
  assert.equal(await from.getAttribute("aria-invalid"), null);
  await calendar.evaluate((node) =>
    node.dispatchEvent(new CustomEvent("calendar:open", { detail: { mode: "years" } })),
  );
  assert.equal(await calendar.locator(".calendar__year").count(), 84);
  await calendar.locator('.calendar__year[data-year="2026"]').click();
  assert.equal(await calendar.locator('[data-mode="months"]').getAttribute("aria-pressed"), "true");
  await calendar.locator('.air-datepicker-cell.-month-[data-month="10"]').click();
  assert.equal(await calendar.locator('[data-mode="days"]').getAttribute("aria-pressed"), "true");
  assert.equal(await from.inputValue(), "31.12.2025");
  await calendar.locator('.air-datepicker-cell[data-iso-date="2026-11-10"]').focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.activeElement.dataset.isoDate === "2026-11-11");
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector(".js-calendar-from").value === "11.11.2026",
  );
  assert.equal(await to.inputValue(), "");
  await page.keyboard.press("Escape");
  assert.equal(await popup.isVisible(), false);

  // Проверяет естественный клик у нижнего края без автопрокрутки screenshot элемента.
  await page.setViewportSize({ width: 390, height: 844 });
  await calendar.evaluate((node) => {
    window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 664);
  });
  await calendar.locator(".js-calendar-toggle").first().click();
  await page.waitForFunction(() => {
    const node = document.querySelector(
      '.js-calendar[data-calendar-kind="patent"] .js-calendar-popup',
    );
    const rect = node.getBoundingClientRect();

    return rect.top >= 7.9 && rect.bottom <= window.innerHeight - 7.9;
  });
  assert.equal(
    await popup.evaluate((node) => node.classList.contains("calendar__popup--above")),
    true,
  );
  await popup.press("Escape");
  assert.equal(
    await calendar
      .locator(".js-calendar-toggle")
      .first()
      .evaluate((node) => node === document.activeElement),
    true,
  );

  await page.setViewportSize({ width: 390, height: 420 });
  await calendar.scrollIntoViewIfNeeded();
  await calendar.locator(".js-calendar-toggle").first().click();
  await page.waitForFunction(() => {
    const node = document.querySelector(
      '.js-calendar[data-calendar-kind="patent"] .js-calendar-popup',
    );
    const rect = node.getBoundingClientRect();

    return rect.top >= 7.9 && rect.bottom <= window.innerHeight - 7.9;
  });
  assert.ok(await popup.evaluate((node) => node.scrollHeight > node.clientHeight));
  const documentScroll = await page.evaluate(() => window.scrollY);
  await popup.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  assert.equal(await page.evaluate(() => window.scrollY), documentScroll);
  await popup.press("Escape");

  for (const width of [320, 390, 768, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await setRange(calendar, "2026-11-10", "2026-11-24");
    // Для сравнения с полным standalone-макетом оставляем место под popup.
    await calendar.evaluate((node) => {
      window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 200);
    });
    await calendar.locator(".js-calendar-toggle").first().click();
    await popup.waitFor({ state: "visible" });
    const rect = await fits(popup, width);
    const days = await calendar.evaluate((node) => {
      const cell = node.querySelector('.air-datepicker-cell[data-iso-date="2026-11-11"]');
      const boundary = node.querySelector('.air-datepicker-cell[data-iso-date="2026-11-10"]');
      const weekday = node.querySelector(".air-datepicker-body--day-name");
      const mode = node.querySelector(".calendar__mode");
      const size = cell.getBoundingClientRect();
      const dayStyle = getComputedStyle(cell);

      return {
        cellWidth: size.width,
        cellHeight: size.height,
        weekdayHeight: weekday.getBoundingClientRect().height,
        modeWidth: mode.getBoundingClientRect().width,
        modeHeight: mode.getBoundingClientRect().height,
        fontSize: dayStyle.fontSize,
        lineHeight: dayStyle.lineHeight,
        ink: dayStyle.color,
        range: dayStyle.backgroundColor,
        boundary: getComputedStyle(boundary).backgroundColor,
        muted: getComputedStyle(weekday).color,
      };
    });
    assert.equal(rect.height, 463);
    assert.equal(days.cellHeight, 40);
    assert.equal(days.weekdayHeight, 24);
    assert.equal(days.modeHeight, 36);
    assert.equal(days.range, "rgb(230, 247, 253)");
    assert.equal(days.boundary, "rgb(0, 174, 239)");
    assert.equal(days.muted, "rgb(133, 150, 166)");

    if (width >= 768) {
      assert.equal(rect.width, 369);
      assert.equal(days.cellWidth, 47);
      assert.equal(days.modeWidth, 111);
    }

    await page.mouse.move(0, 0);
    await popup.screenshot({ path: fileURLToPath(new URL(`calendar-days-${width}.png`, output)) });
    await calendar.locator('[data-mode="months"]').click();
    await popup.screenshot({
      path: fileURLToPath(new URL(`calendar-months-${width}.png`, output)),
    });
    await calendar.locator('[data-mode="years"]').click();
    const years = await calendar.locator(".calendar__years").evaluate((node) => ({
      viewportHeight: node.clientHeight,
      contentHeight: node.scrollHeight,
      cellWidth: node.querySelector(".calendar__year").getBoundingClientRect().width,
      cellHeight: node.querySelector(".calendar__year").getBoundingClientRect().height,
      scrollTop: node.scrollTop,
    }));
    assert.equal(years.viewportHeight, 268);
    assert.equal(years.contentHeight, 1568);
    assert.equal(years.cellHeight, 48);
    assert.equal(years.scrollTop, 0);

    if (width >= 768) assert.equal(years.cellWidth, 101);

    await page.mouse.move(0, 0);
    await popup.screenshot({ path: fileURLToPath(new URL(`calendar-years-${width}.png`, output)) });
    await page.locator("h1").click();
    assert.equal(await popup.isVisible(), false);
    report.push({ width, popup: rect, days, years, keyboard: "passed", dateValidation: "passed" });
  }

  assert.deepEqual(errors, []);
  await writeFile(
    new URL("calendar-report.json", output),
    `${JSON.stringify({ base, source: { fileKey: "ZelHmIqd7hrPpHS5sGLgzA", nodes: ["1934:2623", "1934:2689", "1934:2717"], popup: "369 × 463", day: "47 × 40", weekday: "47 × 24", mode: "111 × 36", yearsViewport: "335 × 268", yearsContentHeight: 1568, year: "101 × 48" }, report, errors }, null, 2)}\n`,
  );
  console.log(
    "publications calendar: реальная страница, диапазоны, валидация, клавиатура и 320/390/768/1920 — OK",
  );
} finally {
  await browser.close();
}
