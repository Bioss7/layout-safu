import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.env.FAQ_BASE_URL || "http://127.0.0.1:4174";
const output = new URL("../screenshots/questions-and-answers/", import.meta.url);
const widths = [
  320, 389, 390, 391, 460, 575, 576, 577, 680, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200,
  1201, 1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920, 2200,
];
const report = { widths: [], errors: [], assets: [], behavior: [], geometry: [] };
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32"
    ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" }
    : {}),
});
const page = await browser.newPage();
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("response", (response) => {
  if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`);
});
try {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${base}/questions-and-answers/`);
    await page.evaluate(() => document.fonts.ready);
    const data = await page.evaluate(() => {
      const rect = (selector) => {
        const element = document.querySelector(selector);
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          font: style.font,
          color: style.color,
          background: style.backgroundColor,
          padding: style.padding,
          gap: style.gap,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        hero: rect(".hero"),
        faq: rect(".section--faq"),
        title: rect(".hero__title"),
        button: rect(".hero__button"),
        filters: rect(".filters"),
        first: rect(".accordion"),
        images: [...document.querySelectorAll("main img")]
          .filter((img) => !img.complete || !img.naturalWidth)
          .map((img) => img.src),
        fonts: [400, 500, 600].every((weight) =>
          document.fonts.check(`${weight} 16px "Montserrat FAQ"`),
        ),
      };
    });
    report.widths.push({ width, ...data });
    assert.equal(data.overflow, false, `Переполнение при ${width}px`);
    assert.deepEqual(data.images, [], `Изображения при ${width}px`);
    assert.equal(data.fonts, true, `Шрифты при ${width}px`);
    if ([1920, 768, 390].includes(width)) {
      const sourceId = { 1920: "11-2730", 768: "26-1072", 390: "26-1134" }[width];
      const source = JSON.parse(
        await readFile(
          new URL(`../questions-and-answers/figma/${sourceId}-properties.json`, import.meta.url),
          "utf8",
        ),
      );
      const hero = source[0].rows[0];
      const faq = source[1].rows[0];
      assert(Math.abs(data.hero.height - hero.wh[1]) <= 1, `Высота hero ${width}`);
      assert(Math.abs(data.faq.height - faq.wh[1]) <= 1, `Высота FAQ ${width}`);
      const sourceHero = source[0].rows;
      const intro = sourceHero.find((node) => node.n === "Вводная панель");
      const title = sourceHero.find((node) => node.n === "H1");
      const textButton = sourceHero.find((node) => node.n === "TextButton");
      const button = sourceHero.find((node) => node.n === "Button Accent");
      const near = (actual, expected, label) =>
        assert(
          Math.abs(actual - expected) <= 1,
          `${label} при ${width}px: ${actual}, Figma ${expected}`,
        );
      near(data.title.x, intro.xy[0] + title.xy[0], "Координата заголовка X");
      near(data.title.y - data.hero.y, intro.xy[1] + title.xy[1], "Координата заголовка Y");
      near(data.title.width, title.wh[0], "Ширина заголовка");
      near(data.title.height, title.wh[1], "Высота заголовка");
      near(
        data.button.y - data.hero.y,
        intro.xy[1] + textButton.xy[1] + button.xy[1],
        "Координата кнопки Y",
      );
      near(data.button.width, button.wh[0], "Ширина кнопки");
      near(data.button.height, button.wh[1], "Высота кнопки");
      const sourceFaq = source[1].rows;
      const layout = sourceFaq.find((node) => node.n === "Рубрики и список вопросов");
      const results = sourceFaq.find((node) => node.n === "Результаты");
      const list = sourceFaq.find((node) => node.n === "Список вопросов");
      const card = sourceFaq.find((node) => node.n === "Вопрос и ответ");
      near(
        data.first.x,
        layout.xy[0] + results.xy[0] + list.xy[0] + card.xy[0],
        "Координата карточки X",
      );
      near(
        data.first.y - data.faq.y,
        layout.xy[1] + results.xy[1] + list.xy[1] + card.xy[1],
        "Координата карточки Y",
      );
      near(data.first.width, card.wh[0], "Ширина карточки");
      near(data.first.height, card.wh[1], "Высота карточки");
      report.geometry.push({
        width,
        heroHeight: hero.wh[1],
        faqHeight: faq.wh[1],
        tolerance: 1,
        shellOffset: data.hero.y - hero.xy[1],
      });
      await page.screenshot({
        path: fileURLToPath(new URL(`${width}.png`, output)),
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.reload();
  const demoTitles = await page
    .locator(".js-question[data-demo] .accordion__text")
    .allTextContents();
  assert.equal(demoTitles.length, 20);
  assert(demoTitles.every((title) => title.trim().startsWith("Пример:")));
  assert.equal(new Set(demoTitles.map((title) => title.trim())).size, 20);
  const first = page.locator(".js-accordion-trigger").first();
  await first.click();
  assert.equal(await first.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator(".js-accordion-body").first().isVisible(), true);
  await page.locator(".js-accordion-trigger").nth(1).click();
  assert.equal(await first.getAttribute("aria-expanded"), "true", "Независимые ответы");
  await first.click();
  assert.equal(await page.locator(".js-accordion-body").first().isVisible(), false);
  report.behavior.push("Независимые аккордеоны и aria-expanded");
  const search = page.locator(".js-search");
  await search.fill("магистратуру");
  await search.press("Enter");
  assert.equal(await page.locator(".js-question:visible").count(), 1);
  await search.fill("несуществующий вопрос");
  await search.press("Enter");
  assert.equal(await page.locator(".js-empty").isVisible(), true);
  await page.screenshot({ path: fileURLToPath(new URL("empty-390.png", output)), fullPage: true });
  await page.locator(".js-search-clear").click();
  assert.equal(await page.locator(".js-question:visible").count(), 10);
  report.behavior.push("Поиск, Enter, пустой результат и очистка");
  const toggle = page.locator(".js-rubrics-toggle");
  await toggle.click();
  await page.locator(".js-rubrics-search").fill("нет такой рубрики");
  assert.equal(await page.locator(".js-rubrics-empty").isVisible(), true);
  await page.locator(".js-rubrics-search").fill("Поступление");
  assert.equal(await page.locator(".js-rubric:visible").count(), 1);
  await page.locator(".js-rubric:visible").click();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.evaluate((el) => el === document.activeElement), true);
  await toggle.click();
  await page.locator(".js-rubrics-search").fill("");
  await page.locator('.js-rubric[data-category="Льготы СВО"]').click();
  assert.equal(await page.locator(".js-empty").isVisible(), true);
  await toggle.click();
  await page.locator('.js-rubric[data-category=""]').click();
  await toggle.click();
  await page.keyboard.press("Escape");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  report.behavior.push("Мобильные рубрики, поиск рубрик, выбор, Escape и возврат фокуса");
  const sort = page.locator(".js-sort-trigger");
  await sort.click();
  await page.locator(".js-sort-option").nth(1).click();
  assert.equal(await page.locator(".js-sort-label").textContent(), "Текст");
  await sort.click();
  await page.locator(".js-sort-reset").click();
  assert.equal(await page.locator(".js-sort-label").textContent(), "Сортировка");
  await sort.focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await page
      .locator(".js-sort-option")
      .first()
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(await sort.getAttribute("aria-expanded"), "false");
  await sort.click();
  await page.locator(".hero__title").click();
  assert.equal(await sort.getAttribute("aria-expanded"), "false");
  report.behavior.push("Сортировка: выбор, сброс, клавиатура и закрытие снаружи");
  assert.equal(await page.locator(".pagination__button").count(), 3);
  assert.equal(await page.locator(".js-page-previous").isDisabled(), true);
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "02");
  assert.equal(await page.locator(".js-question:visible").count(), 10);
  assert.equal(await page.locator(".js-question:visible[data-demo]").count(), 10);
  await page.locator(".js-accordion-trigger:visible").first().click();
  assert.equal(await page.locator(".js-accordion-body:visible").count(), 1);
  await page.locator(".js-page-next").click();
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "03");
  assert.equal(await page.locator(".js-question:visible").count(), 10);
  assert.equal(await page.locator(".js-page-next").isDisabled(), true);
  await search.fill("магистратуру");
  await search.press("Enter");
  assert.equal(await page.locator('[aria-current="page"].pagination__button').textContent(), "01");
  assert.equal(await page.locator(".js-question:visible").count(), 1);
  await page.locator(".js-search-clear").click();
  await toggle.click();
  await page.locator('.js-rubric[data-category="Возврат документов"]').click();
  assert.equal(await page.locator(".js-question:visible").count(), 2);
  report.behavior.push(
    "Три страницы, границы пагинации, раскрытие примера, сброс поиска и фильтрация примеров",
  );
  assert.deepEqual(report.errors, [], "Ошибки браузера и загрузки ресурсов");
} finally {
  await writeFile(new URL("audit.json", output), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(
  `FAQ: ${report.widths.length} ширин; ${report.behavior.length} групп взаимодействий; ошибок: ${report.errors.length}.`,
);
