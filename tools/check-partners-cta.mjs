import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import sharp from "sharp";

// Сверяет CTA с узлами 57:766 (1920 px) и 57:932 (390 px), не с текущим CSS.
const base = "http://127.0.0.1:4180";
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4180",
    "--strictPort",
  ],
  { stdio: "pipe" },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (data) => {
      if (data.toString().includes("4180")) resolve();
    });
    server.on("error", reject);
    server.on("exit", (code) => reject(new Error(`Preview exited: ${code}`)));
  });
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-lcd-text"],
  });
  const page = await browser.newPage();
  const output = "screenshots/partners";
  await mkdir(output, { recursive: true });
  // Экспортированные композиции иконок сохраняют исходный размер 40 × 40 px.
  for (const name of ["briefcase", "users", "trending-up"]) {
    for (const suffix of ["", "-mobile"]) {
      const asset = await sharp(`partners/assets/img/cta/${name}${suffix}.png`).metadata();

      assert.equal(asset.width, 40);
      assert.equal(asset.height, 40);
    }
  }
  const baseline = process.argv.includes("--baseline");
  const metrics = [];
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${base}/partners/`, { waitUntil: "networkidle" });
    const cookieChoice = page.locator('[data-cookie-consent="necessary"]');

    if (await cookieChoice.isVisible()) await cookieChoice.click();
    await page.evaluate(() => document.fonts.ready);
    const cta = page.locator(".partner-cta");
    await cta.screenshot({
      path: `${output}/cta-${width}-${baseline ? "before" : "after"}.png`,
      style: ".back-to-top { visibility: hidden !important; }",
    });
    await page.screenshot({
      path: `${output}/page-${width}-${baseline ? "before" : "after"}.png`,
      fullPage: true,
    });
    const result = await cta.evaluate((root) => {
      const origin = root.getBoundingClientRect();
      // Координаты всех элементов приводим к началу CTA без накопления округлений.
      function measure(selector) {
        return [...root.querySelectorAll(selector)].map((node) => {
          const box = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            x: box.x - origin.x,
            y: box.y - origin.y,
            width: box.width,
            height: box.height,
            font: style.fontFamily,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight,
            lineHeight: style.lineHeight,
            color: style.color,
            background: style.backgroundColor,
            padding: style.padding,
            border: style.borderLeftWidth,
          };
        });
      }
      return {
        top: origin.y + scrollY,
        height: origin.height,
        title: measure(".partner-title"),
        description: measure(".partner-cta__description"),
        cards: measure(".partner-cta__benefit"),
        icons: measure(".partner-cta__icon"),
        links: measure(".partner-cta__link"),
      };
    });
    metrics.push({ width, ...result });
    if (baseline) continue;
    assert(
      Math.abs(result.height - (width === 1920 ? 538 : 1028)) <= 1,
      `CTA height ${width}: ${result.height}`,
    );
    assert.equal(result.cards.length, 3);
    assert.equal(result.links.length, 3);
    for (let i = 0; i < 3; i++) {
      const card = result.cards[i];
      const expected =
        width === 1920
          ? { x: 100 + 580 * i, y: 214, width: 560, height: 274 }
          : { x: 16, y: 260 + 252 * i, width: 358, height: 232 };
      for (const key of ["x", "y", "width", "height"])
        assert(
          Math.abs(card[key] - expected[key]) <= 1,
          `Card ${i} ${width} ${key}: ${card[key]} vs ${expected[key]}`,
        );
      assert.equal(result.links[i].fontSize, width === 1920 ? "18px" : "16px");
      assert.equal(result.links[i].fontWeight, "500");
      assert.equal(result.links[i].color, "rgb(255, 255, 255)");
    }

    const link = cta.locator(".partner-cta__link").first();

    await link.hover();
    await page.waitForFunction(() => {
      const node = document.querySelector(".partner-cta__link");

      return getComputedStyle(node).color === "rgb(0, 174, 239)";
    });
    await page.mouse.move(0, 0);
    await page.keyboard.press("Tab");
    await link.focus();
    assert.equal(await link.evaluate((node) => node.matches(":focus-visible")), true);
    assert.equal(await link.evaluate((node) => getComputedStyle(node).outlineStyle), "solid");
  }
  await writeFile(
    `${output}/cta-${baseline ? "before" : "after"}-metrics.json`,
    JSON.stringify(metrics, null, 2) + "\n",
  );
  console.log(
    baseline ? "CTA baseline captured." : "CTA matches Figma geometry at 1920 and 390 px.",
  );
} finally {
  await browser?.close();
  server.kill();
}
