import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const port = 4191;
const base = process.env.LAYOUT_BASE_URL || `http://127.0.0.1:${port}`;
const output = "screenshots/web-form";
const server = process.env.LAYOUT_BASE_URL
  ? null
  : spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "preview",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      { stdio: "pipe" },
    );
const errors = [];
const posts = [];
const geometry = [];
const widths = [
  320, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
  1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920, 2560,
];

let browser;
let page;

// Дожидается локального preview, не оставляя зависший процесс при отказе запуска.
async function waitForServer() {
  if (!server) return;

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Preview не запустился за 10 секунд")), 10000);

    server.stdout.on("data", (chunk) => {
      if (chunk.toString().includes(String(port))) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Preview завершился: ${code}`));
    });
  });
}

// Открывает страницу и закрывает cookie-баннер его обычной кнопкой.
async function open(query = "") {
  await page.goto(`${base}/web-form/${query}`);
  await page.evaluate(() => document.fonts.ready);
  const cookie = page.locator(".js-cookie-banner-choice").last();

  if (await cookie.isVisible()) await cookie.click();
}

// Переключает состояние через пользовательское меню и ждёт завершения обработчика.
async function demo(target, state) {
  await page.locator(".js-demo-menu").evaluate((menu) => {
    menu.open = true;
  });
  await page.locator(`[data-target="${target}"][data-state="${state}"]`).click();
  await page.waitForTimeout(30);
  await page.locator(".js-demo-menu").evaluate((menu) => {
    menu.open = false;
  });
  await page.mouse.move(0, 0);
}

// Передаёт метаданные локального файла в нативный input без внешней загрузки.
async function chooseFile(name, size = 1024, mimeType = "application/pdf") {
  await page
    .locator(".js-file-input")
    .setInputFiles({ name, mimeType, buffer: Buffer.alloc(size) });
}

try {
  await waitForServer();
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on("request", (request) => {
    if (request.method() !== "GET") posts.push(request.url());
  });
  await open();

  // Все предоставленные экраны отличаются только загрузчиком.
  for (const [state, expectedHeight] of [
    ["default", 172],
    ["hover", 172],
    ["dragover", 172],
    ["uploading", 274],
    ["attached", 262],
    ["error", 262],
    ["limit", 262],
    ["disabled", 172],
  ]) {
    await demo("upload", state);
    const measured = await page.locator(".file-upload").evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return {
        x: bounds.x,
        y: bounds.y + window.scrollY,
        width: bounds.width,
        height: bounds.height,
      };
    });
    assert.deepEqual(measured, { x: 368, y: 1706, width: 800, height: expectedHeight }, state);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${output}/1920-${state}.png`, fullPage: true });
    geometry.push({ state, ...measured });
  }

  // Проверяет все основные и промежуточные ширины, включая длинные имена файлов.
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    await demo("form", "default");
    const overflowing = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflowing, false, `Переполнение страницы при ${width}px`);
    await demo("upload", "attached");
    await page.locator(".js-file-name").evaluate((name) => {
      name.textContent = "Очень-длинное-имя-файла-без-пробелов-".repeat(12) + ".pdf";
    });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      `Длинный файл при ${width}px`,
    );
    await demo("form", "select");
    const trigger = page.locator(".js-topic-trigger").first();
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    await trigger.press("Escape");
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    const responsive = await page.locator(".contact-form").evaluate((card) => {
      const bounds = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      const titleStyle = getComputedStyle(card.querySelector("h1"));
      const button = card.querySelector(".js-submit");
      const buttonStyle = getComputedStyle(button);
      return {
        cardWidth: bounds.width,
        cardPadding: style.padding,
        titleFontSize: titleStyle.fontSize,
        titleLineHeight: titleStyle.lineHeight,
        titleFontWeight: titleStyle.fontWeight,
        buttonWidth: button.getBoundingClientRect().width,
        buttonHeight: button.getBoundingClientRect().height,
        buttonPadding: buttonStyle.padding,
        buttonFontSize: buttonStyle.fontSize,
        buttonLineHeight: buttonStyle.lineHeight,
        buttonFontWeight: buttonStyle.fontWeight,
        uploadButtonHeight: card.querySelector(".js-file-choose").getBoundingClientRect().height,
      };
    });
    assert.equal(
      responsive.titleFontSize,
      width <= 576 ? "20px" : width <= 768 ? "28px" : width <= 992 ? "32px" : "40px",
    );
    assert.equal(responsive.buttonFontSize, width <= 576 ? "14px" : "16px");
    assert.equal(responsive.buttonHeight, 64);
    assert.equal(responsive.uploadButtonHeight, 44);
    geometry.push({ width, overflow: false, ...responsive });

    if ([320, 390, 768, 1200].includes(width)) {
      await demo("form", "default");
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${output}/${width}-default.png`, fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await demo("form", "default");

  // Нативный выбор: неверный формат, размер, точная граница и отмена прогресса.
  await chooseFile("document.exe", 1024, "application/octet-stream");
  assert.match(await page.locator(".js-file-hint").innerText(), /формат не поддерживается/);
  assert.equal(await page.locator(".js-file-choose").innerText(), "Выбрать другой");
  await chooseFile("document.pdf", 10 * 1024 * 1024 + 1);
  assert.match(await page.locator(".js-file-hint").innerText(), /Допустимый размер/);
  await chooseFile("document.pdf", 10 * 1024 * 1024);
  assert.equal(await page.locator(".js-file-upload").getAttribute("data-invalid"), "false");
  await page.locator(".js-file-remove").click();
  await page.waitForTimeout(1400);
  assert.equal(
    await page.locator(".file-upload__file").count(),
    0,
    "Удалённый файл не воскресает после таймера",
  );
  await chooseFile("document.pdf");
  await page.waitForFunction(
    () => document.querySelector(".js-file-upload").dataset.pending === "false",
  );
  assert.equal(await page.locator(".file-upload__file--attached").count(), 1);

  // Количество проверяется суммарно между последовательными выборами.
  await page.locator(".js-file-input").setInputFiles(
    Array.from({ length: 5 }, (_, index) => ({
      name: `image-${index}.jpg`,
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(100),
    })),
  );
  assert.equal(await page.locator(".file-upload__file--error").count(), 1);
  assert.match(await page.locator(".js-file-hint").innerText(), /не более 5 файлов/);
  await page.locator(".file-upload__file--error .js-file-remove").click();
  assert.equal(await page.locator(".js-file-upload").getAttribute("data-invalid"), "false");

  // Перетаскивание использует те же ограничения и снимает подсветку после отмены.
  await demo("form", "default");
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["test"], "drop.PNG", { type: "image/png" }));
    return data;
  });
  const zone = page.locator(".js-file-dropzone");
  await zone.dispatchEvent("dragenter", { dataTransfer: transfer });
  assert.match(await page.locator(".js-file-lead").innerText(), /Отпустите/);
  await zone.dispatchEvent("pointercancel");
  assert.match(await page.locator(".js-file-lead").innerText(), /Перетащите/);
  await zone.dispatchEvent("dragenter", { dataTransfer: transfer });
  await zone.dispatchEvent("drop", { dataTransfer: transfer });
  assert.equal(await page.locator(".js-file-name").innerText(), "drop.PNG");
  await demo("upload", "disabled");
  await zone.dispatchEvent("drop", { dataTransfer: transfer });
  assert.equal(await page.locator(".file-upload__file").count(), 0);
  assert.equal(await page.locator(".js-file-choose").isDisabled(), true);
  await transfer.dispose();

  // Пустая форма не отправляется; исправление значений снимает ошибки.
  await demo("form", "default");
  await page.locator(".js-submit").click();
  assert.equal(await page.locator("#name").getAttribute("aria-invalid"), "true");
  assert.equal(
    await page.locator("#name").evaluate((field) => document.activeElement === field),
    true,
  );
  await page.locator("#name").fill("Анна");
  assert.equal(await page.locator("#name").getAttribute("aria-invalid"), "false");
  await page.locator("#email").fill("bad");
  await page.locator("#email").blur();
  assert.match(await page.locator("#error-email").innerText(), /корректную/);
  await page.locator("#phone").fill("12");
  await page.locator("#phone").blur();
  assert.match(await page.locator("#error-phone").innerText(), /корректный/);

  // Select: клавиатурный выбор, типографический поиск, Escape и внешний клик.
  const citizenship = page.locator("#citizenship-trigger");
  await citizenship.focus();
  await citizenship.press("ArrowDown");
  await citizenship.press("End");
  await citizenship.press("Enter");
  assert.equal(await page.locator('[name="citizenship"]').inputValue(), "Другая страна");
  await citizenship.press("ArrowDown");
  await citizenship.dispatchEvent("keydown", { key: "б" });
  await citizenship.press("Enter");
  assert.equal(await page.locator('[name="citizenship"]').inputValue(), "Беларусь");
  await citizenship.click();
  await page.locator("#form-title").click();
  assert.equal(await citizenship.getAttribute("aria-expanded"), "false");

  // Состояния файлов блокируют отправку до завершения или исправления.
  await demo("form", "filled");
  await demo("upload", "uploading");
  await page.locator(".js-submit").click();
  assert.match(await page.locator(".js-form-status").innerText(), /Дождитесь/);
  await demo("upload", "error");
  await page.locator(".js-submit").click();
  assert.match(await page.locator(".js-form-status").innerText(), /Удалите/);
  await demo("upload", "default");
  await page.locator("#phone").fill("");
  await page.locator("#captcha").fill("wrong");
  await page.locator(".js-submit").click();
  assert.match(await page.locator("#error-captcha").innerText(), /Неверный код/);
  await page.locator(".js-captcha-refresh").click();
  const code = (await page.locator(".js-captcha-challenge").innerText()).replaceAll(" ", "");
  await page.locator("#captcha").fill(code);
  await page.locator(".js-submit").click();
  assert.equal(await page.locator(".js-submit").isDisabled(), true);
  await page.waitForFunction(() => !document.querySelector(".js-form-result").hidden);
  assert.match(await page.locator(".js-result-title").innerText(), /Заявка отправлена/);
  await page.locator(".js-form-again").click();
  assert.equal(await page.locator("#name").inputValue(), "");
  assert.equal(await page.locator("#captcha").inputValue(), "");

  // Повтор после ошибки сохраняет заполненные поля и завершается успехом.
  await open("?form-demo=error");
  await demo("form", "filled");
  await page.locator(".js-submit").click();
  await page.waitForFunction(() => !document.querySelector(".js-form-result").hidden);
  assert.match(await page.locator(".js-result-title").innerText(), /Не удалось/);
  await page.locator(".js-form-again").click();
  await page.waitForFunction(() => !document.querySelector(".js-form-result").hidden);
  assert.match(await page.locator(".js-result-title").innerText(), /Заявка отправлена/);
  await demo("form", "pending");
  await demo("form", "default");
  await page.waitForTimeout(1400);
  assert.equal(await page.locator(".js-form-result").isVisible(), false);
  assert.equal(await page.locator(".js-submit").isEnabled(), true);

  // Все пункты меню формы воспроизводимы и позволяют вернуться к исходному виду.
  for (const state of [
    "invalid",
    "filled",
    "select",
    "pending",
    "success",
    "error",
    "retry",
    "default",
  ]) {
    await demo("form", state);

    if (state === "pending") assert.equal(await page.locator(".js-submit").isDisabled(), true);
    else if (["success", "error"].includes(state))
      assert.equal(await page.locator(".js-form-result").isVisible(), true);
    else if (state === "retry") {
      await page.waitForFunction(() => !document.querySelector(".js-form-result").hidden);
      assert.match(await page.locator(".js-result-title").innerText(), /Заявка отправлена/);
    }
  }
  await demo("form", "filled");
  await demo("upload", "attached");
  const assetGeometry = await page.locator("main img").evaluateAll((items) =>
    items
      .map((image) => {
        const rect = image.getBoundingClientRect();
        return {
          src: image.getAttribute("src"),
          width: rect.width,
          height: rect.height,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
        };
      })
      .filter((image) => image.width && image.height),
  );
  assert.ok(
    assetGeometry.every((image) => Math.abs(image.width / image.height - 1) < 0.001),
    "Иконки сохраняют пропорции",
  );
  assert.ok(
    assetGeometry
      .filter((image) => image.src.endsWith("/clear.svg"))
      .every((image) => image.width === 16),
    "Глиф очистки: 32px исходник в 16px слоте",
  );
  assert.equal(assetGeometry.find((image) => image.src.endsWith("/document.svg")).width, 18);
  assert.equal(assetGeometry.find((image) => image.src.endsWith("/upload.svg")).width, 24);
  await demo("form", "default");

  // Реальное наведение и базовые цвета проверяются независимо от демонстрационного меню.
  await page.locator(".js-file-dropzone").hover({ position: { x: 8, y: 8 } });
  assert.equal(
    await page
      .locator(".js-file-dropzone")
      .evaluate((zone) => getComputedStyle(zone).backgroundColor),
    "rgb(242, 251, 254)",
  );
  await page.mouse.move(0, 0);
  assert.equal(
    await page.locator("#name").evaluate((field) => getComputedStyle(field).backgroundColor),
    "rgba(11, 45, 78, 0.05)",
  );
  assert.equal(
    await page.locator(".js-submit").evaluate((button) => getComputedStyle(button).backgroundColor),
    "rgb(11, 45, 78)",
  );

  // Повторная инициализация не удваивает обработчики и записи файлов.
  for (const script of ["topic-select", "file-upload", "question-form", "demo-menu"]) {
    await page.addScriptTag({ path: `dist/web-form/assets/js/${script}.js` });
  }
  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await chooseFile("повторная-инициализация.JPEG", 100, "image/jpeg");
  assert.equal(await page.locator(".file-upload__file").count(), 1);
  await demo("form", "default");

  // Имя файла отображается текстом; разметка из имени не исполняется.
  const unsafeName = "<img src=x onerror=alert(1)>.pdf";
  await chooseFile(unsafeName);
  assert.equal(await page.locator(".js-file-name").innerText(), unsafeName);
  assert.equal(await page.locator(".js-file-name img").count(), 0);
  await demo("form", "default");

  // Скрипты безопасно завершают инициализацию на странице без своих компонентов.
  const empty = await browser.newPage();
  empty.on("pageerror", (error) => errors.push(error.message));
  await empty.setContent("<!doctype html><html><body></body></html>");
  for (const script of ["topic-select", "file-upload", "question-form", "demo-menu"]) {
    await empty.addScriptTag({ path: `dist/web-form/assets/js/${script}.js` });
  }
  await empty.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await empty.close();

  // Ресурсы доступны локально; все видимые изображения имеют ненулевые размеры.
  const images = await page.locator("main img").evaluateAll((items) =>
    items.map((image) => ({
      src: image.getAttribute("src"),
      loaded: image.complete && image.naturalWidth > 0,
      width: image.getBoundingClientRect().width,
      height: image.getBoundingClientRect().height,
    })),
  );
  assert.ok(
    images.every((image) => image.loaded),
    "Все локальные изображения загружены",
  );
  const mainHtml = await readFile("dist/web-form/index.html", "utf8");
  assert.equal(mainHtml.includes("figma.com/api/mcp/asset"), false);
  assert.deepEqual(posts, [], "Демонстрация не выполняет запросы отправки");
  assert.deepEqual(errors, [], "Нет ошибок JavaScript и загрузки ресурсов");
  await writeFile(
    `${output}/report.json`,
    JSON.stringify({ widths, geometry, images, assetGeometry, errors, posts }, null, 2),
  );
  console.log(
    `Веб-форма: 8 состояний, ${widths.length} ширин, файлы, клавиатура, CAPTCHA, отправка и повтор — успешно.`,
  );
} finally {
  await browser?.close();
  server?.kill();
}
