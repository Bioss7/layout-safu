import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/publications/", import.meta.url);
const frames = JSON.parse(
  await readFile(new URL("../publications/figma/geometry.json", import.meta.url), "utf8"),
);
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
const report = [];

try {
  const page = await browser.newPage();

  for (const frame of frames) {
    const tab = frame.name.includes("Патенты") ? "patents" : "publications";
    await page.setViewportSize({ width: frame.width, height: 1080 });
    await page.goto(base + "/publications/", { waitUntil: "networkidle" });
    await page.locator(`.js-catalog-tab[data-tab="${tab}"]`).click();
    await page.mouse.move(0, 0);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
      window.scrollTo(0, 0);
    });

    // Снимает исходные браузерные координаты; расхождения с Figma не округляются.
    const actual = await page.evaluate(() => {
      const rect = (selector) => {
        const node = document.querySelector(selector);
        const box = node.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      const properties = (selector) => {
        const node = document.querySelector(selector);
        const style = getComputedStyle(node);
        return {
          selector,
          ...rect(selector),
          fontFamily: style.fontFamily,
          fontWeight: style.fontWeight,
          fontSize: style.fontSize,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          padding: style.padding,
          gap: style.gap,
          color: style.color,
          backgroundColor: style.backgroundColor,
        };
      };
      const hero = document.querySelector(".hero").getBoundingClientRect();

      return {
        hero: { x: 0, y: 0, width: hero.width, height: hero.bottom },
        tabs: rect(".catalog__top"),
        filters: rect(".filters"),
        toolbar: rect(".catalog__toolbar"),
        card: rect(".js-catalog-results > li:first-child article"),
        banner: rect(".catalog-banner"),
        typography: [
          ".hero__title",
          ".catalog__submit",
          ".js-catalog-results > li:first-child h3",
          ".js-catalog-results > li:first-child .button",
          ".catalog-banner__title",
        ].map(properties),
        fonts: [...document.fonts]
          .filter((font) => font.family.includes("Montserrat") || font.family.includes("Luna"))
          .map((font) => ({ family: font.family, weight: font.weight, status: font.status })),
      };
    });
    const names = {
      hero: "Главный экран",
      tabs: "Вкладки и поиск",
      filters: "Фильтры",
      toolbar: "Панель результатов",
      banner: tab === "patents" ? "Баннер / Центр патентования" : "Баннер / Отдел научных изданий",
    };
    const comparisons = [];

    for (const [key, name] of Object.entries(names)) {
      const expected = frame.nodes.find((node) => node.name === name);

      if (!expected) continue;

      const delta = Object.fromEntries(
        ["x", "y", "width", "height"].map((property) => [
          property,
          actual[key][property] - expected[property],
        ]),
      );
      comparisons.push({ key, sourceNode: expected.id, expected, actual: actual[key], delta });
    }

    report.push({ nodeId: frame.nodeId, width: frame.width, tab, comparisons, actual });
  }

  await mkdir(output, { recursive: true });
  await writeFile(new URL("measurements.json", output), JSON.stringify(report, null, 2) + "\n");
  console.log("Измерения шести кадров и типографики сохранены без округления.");
} finally {
  await browser.close();
}
