import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.env.LAYOUT_BASE_URL || "http://127.0.0.1:4194";
const root = new URL("../", import.meta.url);
const sources = new URL("programs/detail/figma/variants/", root);
const output = new URL("screenshots/programs-detail/variants/", root);
const manifest = JSON.parse(await readFile(new URL("variants.json", sources), "utf8"));
const referenceIndex = JSON.parse(await readFile(new URL("reference-index.json", sources), "utf8"));
const variantIds = [
  "bachelor-specialist",
  "healthcare-1",
  "healthcare-2",
  "math-natural-sciences",
  "social-sciences",
  "arts-culture",
  "education",
  "agriculture",
];
const widths = [
  320, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
  1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920, 2560,
];
const screenshotWidths = [1920, 768, 390];
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
const metrics = [];
const comparisons = [];
const menu = page.locator(".js-program-theme-menu");
const summary = menu.locator("summary");
let behavior;

// Собирает реальные ошибки ресурсов и выполнения, не маскируя их успешным снимком.
function observeErrors(target) {
  target.on("pageerror", (error) => errors.push(error.message));
  target.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`${message.text()} ${message.location().url}`);
    }
  });
  target.on("response", (response) => {
    if (response.status() >= 400 && response.url().startsWith(base)) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  target.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method())) {
      errors.push(`Unexpected request: ${request.method()} ${request.url()}`);
    }
  });
}

// Ждёт шрифты, фотографии и именно выбранную CSS-заливку после переключения схемы.
async function waitForAssets() {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const intro = document.querySelector(".js-program-intro");
    const background = getComputedStyle(intro).backgroundImage;
    const imageUrls = [...background.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(
      (match) => match[1],
    );
    const images = [...intro.querySelectorAll("img")];
    for (const image of images) image.loading = "eager";
    await Promise.all(images.map((image) => image.decode()));
    await Promise.all(
      imageUrls.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) {
          throw new Error(`Пустой фон первого экрана: ${url}`);
        }
      }),
    );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return imageUrls;
  });
}

// Измеряет сам блок и соседей: цветовая схема не должна двигать текст, фото и факты.
async function measure() {
  return page.evaluate(() => {
    const intro = document.querySelector(".js-program-intro");
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y + scrollY, width: box.width, height: box.height };
    };
    const style = getComputedStyle(intro);
    const title = intro.querySelector("h1");
    const breadcrumb = intro.querySelector("[aria-current='page']");
    const pressed = [...document.querySelectorAll(".js-program-theme")]
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.dataset.programTheme);
    return {
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      intro: rect(intro),
      title: rect(title),
      photo: rect(intro.querySelector(".program-hero__photo")),
      facts: rect(document.querySelector(".program-facts")),
      backgroundImage: style.backgroundImage,
      backgroundColor: style.backgroundColor,
      backgroundPosition: style.backgroundPosition,
      backgroundSize: style.backgroundSize,
      breadcrumbColor: getComputedStyle(breadcrumb).color,
      titleFont: getComputedStyle(title).fontFamily,
      rootClasses: [...intro.classList],
      pressed,
      images: [...intro.querySelectorAll("img")].map((image) => ({
        src: image.currentSrc,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        complete: image.complete,
        geometry: rect(image),
      })),
      fonts: [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => ({ family: font.family, weight: font.weight })),
    };
  });
}

// Снимок хранилищ сравнивается только после штатного закрытия общей cookie-плашки.
async function persistence() {
  return page.evaluate(() => {
    const contents = (storage) =>
      Object.fromEntries(
        Object.keys(storage)
          .sort()
          .map((key) => [key, storage.getItem(key)]),
      );
    return {
      url: location.href,
      local: contents(localStorage),
      session: contents(sessionStorage),
    };
  });
}

// Открывает нативный details и выбирает вариант настоящим кликом по кнопке.
async function choose(id) {
  if (!(await menu.evaluate((element) => element.open))) await summary.click();
  await menu.locator(`.js-program-theme[data-program-theme="${id}"]`).click();
  await waitForAssets();
  const value = await measure();
  assert.deepEqual(value.pressed, [id], `Ровно одна нажатая кнопка: ${id}`);
  assert.ok(value.rootClasses.includes(`program-intro--${id}`), `Модификатор схемы ${id}`);
  return value;
}

// Проверяет неизменность раскладки без привязки к высоте демонстрационных кадров Figma.
function assertGeometry(actual, expected, label) {
  for (const selector of ["intro", "title", "photo", "facts"]) {
    for (const coordinate of ["x", "y", "width", "height"]) {
      const delta = Math.abs(actual[selector][coordinate] - expected[selector][coordinate]);
      assert.ok(delta < 0.02, `${label}: ${selector}.${coordinate}, сдвиг ${delta}`);
    }
  }
}

// Приводит исходный HEX к формату computed color браузера для прямого сравнения.
function rgb(hex) {
  const full = hex.replace(/^#/, "");
  assert.equal(full.length, 6, `Ожидается исходный HEX: ${hex}`);
  const channels = [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16));
  return `rgb(${channels.join(", ")})`;
}

// Сохраняет исходник и браузер рядом, без растяжения и подгонки различающихся высот.
async function saveScreenshot(value, variant) {
  const type = value.width === 1920 ? "desktop" : value.width === 768 ? "tablet" : "mobile";
  const source = variant[type];
  const clip = {
    x: 0,
    y: type === "desktop" ? value.intro.y : 0,
    width: value.width,
    height: type === "desktop" ? value.intro.height : value.photo.y,
  };
  const name = `${variant.id}-${value.width}.png`;
  await page.evaluate(() => scrollTo(0, 0));
  const viewport = page.viewportSize();
  const requiredHeight = Math.ceil(clip.y + clip.height);
  if (requiredHeight > viewport.height) {
    await page.setViewportSize({ width: viewport.width, height: requiredHeight });
    assertGeometry(await measure(), value, "Высота окна для снимка не меняет блок");
  }
  const actual = await page.screenshot({
    path: fileURLToPath(new URL(name, output)),
    clip,
    animations: "disabled",
    caret: "hide",
    style: ".js-program-theme-menu { visibility: hidden !important; }",
  });
  if (requiredHeight > viewport.height) await page.setViewportSize(viewport);
  const referencePath = new URL(source.reference, sources);
  assert.ok((await stat(referencePath)).size > 0, `Эталон ${source.reference} непустой`);
  const reference = await readFile(referencePath);
  const metadata = await sharp(reference).metadata();
  const rendered = await sharp(actual).metadata();
  const indexed = referenceIndex.references.find((entry) => entry.nodeId === source.nodeId);
  assert.ok(indexed, `Границы исходного снимка подтверждены для ${source.nodeId}`);
  assert.equal(metadata.width, indexed.width, `Полная ширина экспорта ${source.nodeId}`);
  assert.equal(metadata.height, indexed.height, `Полная высота экспорта ${source.nodeId}`);
  assert.equal(indexed.boundingBox.width, source.width, `Ширина viewport ${source.nodeId}`);
  assert.equal(indexed.boundingBox.height, source.height, `Высота viewport ${source.nodeId}`);
  const sourceCrop = {
    left: indexed.viewportOffset.x,
    top: indexed.viewportOffset.y,
    width: source.width,
    height: source.height,
  };
  // Экспорт содержит20px выступающего декора: вырезается только viewport копии для сравнения.
  const referenceViewport = await sharp(reference).extract(sourceCrop).png().toBuffer();
  await sharp({
    create: {
      width: source.width + rendered.width,
      height: Math.max(source.height, rendered.height),
      channels: 4,
      background: "#ffffff",
    },
  })
    .composite([
      { input: referenceViewport, left: 0, top: 0 },
      { input: actual, left: source.width, top: 0 },
    ])
    .png()
    .toFile(fileURLToPath(new URL(`comparison-${name}`, output)));
  comparisons.push({
    id: variant.id,
    width: value.width,
    sourceNode: source.nodeId,
    source: { width: source.width, height: source.height },
    rawReference: { width: metadata.width, height: metadata.height },
    sourceCrop,
    actual: { width: rendered.width, height: rendered.height },
    deltaHeight: rendered.height - source.height,
    screenshot: name,
    comparison: `comparison-${name}`,
    limitation:
      type === "desktop"
        ? "Сохранены содержание и геометрия основной страницы; исходный вариант Figma имеет высоту864. Совпадение высоты не заявляется."
        : "Снимок от верха viewport до фотографии включает общую шапку. Отличия общей оболочки остаются вне задачи.",
  });
}

// Контактные листы показывают все восемь схем; исходные сравнения остаются в полном размере.
async function saveOverviews() {
  for (const width of screenshotWidths) {
    const records = comparisons.filter((comparison) => comparison.width === width);
    const tiles = [];
    for (const record of records) {
      const input = await readFile(new URL(record.comparison, output));
      const metadata = await sharp(input).metadata();
      const tileWidth = Math.min(metadata.width, 960);
      const resized = await sharp(input).resize({ width: tileWidth }).png().toBuffer();
      const dimensions = await sharp(resized).metadata();
      const label = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${tileWidth}" height="26"><rect width="100%" height="100%" fill="white"/><text x="8" y="19" font-family="Arial" font-size="16" fill="#0b2d4e">${record.id} — ${width}px</text></svg>`,
      );
      tiles.push({ image: resized, label, width: tileWidth, height: dimensions.height + 26 });
    }
    const cellWidth = Math.max(...tiles.map((tile) => tile.width));
    const cellHeight = Math.max(...tiles.map((tile) => tile.height));
    const layers = [];
    for (const [index, tile] of tiles.entries()) {
      const left = (index % 2) * (cellWidth + 16);
      const top = Math.floor(index / 2) * (cellHeight + 16);
      layers.push({ input: tile.label, left, top });
      layers.push({ input: tile.image, left, top: top + 26 });
    }
    await sharp({
      create: {
        width: cellWidth * 2 + 16,
        height: cellHeight * 4 + 48,
        channels: 4,
        background: "#ffffff",
      },
    })
      .composite(layers)
      .png()
      .toFile(fileURLToPath(new URL(`overview-${width}.png`, output)));
  }
}

// Проверяет клавиатуру, Escape, перезагрузку и безопасное повторное подключение скрипта.
async function checkBehavior() {
  await page.setViewportSize({ width: 390, height: 1080 });
  await page.goto(`${base}/programs/detail/`, { waitUntil: "networkidle" });
  await waitForAssets();
  const initial = await measure();
  assert.deepEqual(initial.pressed, ["arts-culture"], "Начальная схема — искусство и культура");
  await summary.focus();
  await summary.press("Enter");
  assert.ok(await menu.evaluate((element) => element.open), "Enter открывает меню");
  assertGeometry(await measure(), initial, "Открытое меню не занимает место в потоке");
  const enterButton = menu.locator('[data-program-theme="healthcare-1"]');
  await enterButton.focus();
  await enterButton.press("Enter");
  assert.deepEqual((await measure()).pressed, ["healthcare-1"], "Enter выбирает схему");
  if (!(await menu.evaluate((element) => element.open))) await summary.click();
  const spaceButton = menu.locator('[data-program-theme="education"]');
  await spaceButton.focus();
  await spaceButton.press("Space");
  assert.deepEqual((await measure()).pressed, ["education"], "Space выбирает схему");
  if (!(await menu.evaluate((element) => element.open))) await summary.click();
  await menu.locator('[data-program-theme="agriculture"]').focus();
  await page.keyboard.press("Escape");
  assert.equal(await menu.evaluate((element) => element.open), false, "Escape закрывает меню");
  assert.ok(
    await summary.evaluate((element) => element === document.activeElement),
    "Фокус возвращён к summary",
  );
  const scriptUrl = await page.evaluate(
    () =>
      [...document.scripts].find((script) => /\/hero-variants\.js(?:\?|$)/.test(script.src))?.src,
  );
  assert.ok(scriptUrl, "Подключён отдельный hero-variants.js");
  await choose("agriculture");
  await page.addScriptTag({ url: scriptUrl });
  assert.deepEqual(
    (await measure()).pressed,
    ["agriculture"],
    "Повторная инициализация сохраняет выбор",
  );
  await choose("healthcare-2");
  await page.reload({ waitUntil: "networkidle" });
  await waitForAssets();
  assert.deepEqual(
    (await measure()).pressed,
    ["arts-culture"],
    "Перезагрузка возвращает начальную схему",
  );
  const empty = await context.newPage();
  observeErrors(empty);
  // Сохраняет обычный origin: первая инициализация компонента происходит уже без его DOM.
  await empty.route(scriptUrl, (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: "" }),
  );
  await empty.goto(`${base}/programs/detail/`, { waitUntil: "networkidle" });
  await empty.evaluate(() => document.body.replaceChildren());
  await empty.unroute(scriptUrl);
  await empty.addScriptTag({ url: scriptUrl });
  await empty.close();
  return {
    keyboard: true,
    escape: true,
    layoutUnchanged: true,
    reload: true,
    reinitialization: true,
    absentMarkup: true,
  };
}

observeErrors(page);
await mkdir(output, { recursive: true });
try {
  assert.deepEqual(manifest.variants.map((variant) => variant.id).sort(), [...variantIds].sort());
  for (const variant of manifest.variants) {
    for (const path of Object.values(variant.backgrounds)) {
      assert.ok(
        (await stat(new URL(path.replace(/^\//, ""), root))).size > 0,
        `Локальный фон ${path}`,
      );
    }
  }
  await page.goto(`${base}/programs/detail/`, { waitUntil: "networkidle" });
  const consent = page.locator(".cookie-banner button").first();
  if (await consent.isVisible()) await consent.click();
  assert.deepEqual(errors, [], "Начальная загрузка без ошибок ресурсов и JavaScript");
  assert.equal(await menu.count(), 1, "Одно меню проверки");
  assert.equal(await menu.locator("button.js-program-theme").count(), 8, "Восемь доступных кнопок");
  for (const button of await menu.locator("button.js-program-theme").all()) {
    assert.ok((await button.textContent()).trim(), "Кнопка имеет доступное название");
    assert.ok(
      ["true", "false"].includes(await button.getAttribute("aria-pressed")),
      "Кнопка сообщает состояние aria-pressed",
    );
  }
  const persisted = await persistence();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    const baseline = await choose("arts-culture");
    for (const variant of manifest.variants) {
      const value = await choose(variant.id);
      assertGeometry(value, baseline, `${variant.id}, ${width}px`);
      assert.ok(value.scrollWidth <= width, `Нет переполнения: ${variant.id}, ${width}px`);
      assert.ok(value.titleFont.includes("Unbounded"), "Исходный шрифт заголовка загружен");
      assert.ok(
        value.fonts.some((font) => font.family.includes("Unbounded")),
        "FontFace Unbounded загружен, а не только указан в CSS",
      );
      for (const image of value.images) {
        assert.ok(
          image.complete && image.naturalWidth && image.naturalHeight,
          `Непустое изображение: ${image.src}`,
        );
      }
      const type = width <= 576 ? "mobile" : width <= 992 ? "tablet" : "desktop";
      const expectedBackground = variant.backgrounds[type].split("/").at(-1);
      assert.ok(
        value.backgroundImage.includes(expectedBackground),
        `Источник фона: ${variant.id}, ${type}`,
      );
      if (width > 992 && variant.breadcrumb?.desktop) {
        assert.equal(
          value.breadcrumbColor,
          rgb(variant.breadcrumb.desktop),
          `Цвет последнего пункта: ${variant.id}`,
        );
      }
      assert.deepEqual(await persistence(), persisted, "Переключение не меняет URL или хранилища");
      if (screenshotWidths.includes(width)) await saveScreenshot(value, variant);
      metrics.push({ id: variant.id, ...value });
    }
    console.log(`Проверены восемь схем: ${width}px`);
  }
  behavior = await checkBehavior();
  assert.deepEqual(errors, [], "Без ошибок JavaScript, ресурсов и отправки данных");
  assert.equal(comparisons.length, 24, "Сохранены все24 сравнения");
  await saveOverviews();
  console.log(
    "Проверено224 сочетания ширины/схемы;24 снимка; клавиатура, Escape, reload и повторная инициализация.",
  );
} finally {
  await writeFile(
    new URL("metrics.json", output),
    `${JSON.stringify({ metrics, comparisons, behavior, errors }, null, 2)}\n`,
  );
  await browser.close();
}
