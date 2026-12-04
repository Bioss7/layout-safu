import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium, expect } from "@playwright/test";

const port = "4184",
  base = "http://127.0.0.1:" + port,
  output = "screenshots/stp";
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    port,
    "--strictPort",
  ],
  { stdio: "pipe", windowsHide: true },
);
let browser;
const errors = [],
  report = { widths: [], geometry: {}, internal: {}, hover: {}, marquee: {} };
const selectors = [
  ".stp-hero",
  ".marquee",
  ".section--program",
  ".section--dashboard",
  ".section--competencies",
  ".section--companies",
  ".section--cases",
  ".section--contacts",
];
const widths = [
  360, 390, 480, 575, 576, 577, 640, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200, 1201,
  1300, 1399, 1400, 1401, 1600, 1920, 2560,
];
const rects = (l) =>
  l.evaluateAll((ns) =>
    ns.map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height };
    }),
  );
const near = (a, b, label, t = 1) =>
  assert(Math.abs(a - b) <= t, label + ": " + a + " вместо " + b);

// Проверяет шесть страниц повторяющихся предприятий и независимость управления от ширины.
async function companySlider(page, width) {
  await page.setViewportSize({ width, height: 1080 });
  await page.goto(base + "/stp/", { waitUntil: "networkidle" });
  const slider = page.locator(".reviews-slider--companies");
  const pages = slider.locator(".pagination__button");
  const previous = slider.locator(".js-reviews-prev");
  const next = slider.locator(".js-reviews-next");
  const active = slider.locator(".swiper-slide-active .stp-company");

  await expect(pages).toHaveCount(6);
  await expect(active).toHaveCount(width === 1920 ? 4 : 1);
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  for (let index = 0; index < 6; index += 1) {
    await pages.nth(index).click();
    await expect(pages.nth(index)).toHaveAttribute("aria-current", "page");
    await expect(slider.locator(".pagination__button[aria-current]")).toHaveCount(1);
    assert((await active.first().innerText()).includes("Партнер"));
  }
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(pages.nth(4)).toHaveAttribute("aria-current", "page");
  await pages.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(pages.nth(1)).toHaveAttribute("aria-current", "page");
  await pages.nth(2).focus();
  await page.keyboard.press("Space");
  await expect(pages.nth(2)).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: width === 1920 ? 390 : 1920, height: 1080 });
  await expect(active).toHaveCount(width === 1920 ? 1 : 4);
  await expect(pages.nth(2)).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width, height: 1080 });
  await expect(active).toHaveCount(width === 1920 ? 4 : 1);
  await pages.first().click();
  await expect(pages.first()).toHaveAttribute("aria-current", "page");
  await expect.poll(() => slider.evaluate((n) => n.swiper.animating)).toBe(false);
  const viewport = slider.locator(".reviews-slider__viewport");
  await viewport.scrollIntoViewIfNeeded();
  const box = await viewport.boundingBox();
  const start = box.x + Math.min(box.width - 30, box.width * 0.8);
  await page.mouse.move(start, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 100, { steps: 12 });
  await page.mouse.up();
  await expect(pages.nth(1)).toHaveAttribute("aria-current", "page");
  await next.hover();
  await expect(next).toHaveCSS("background-color", "rgb(0, 174, 239)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Событие matchMedia доставляется браузером асинхронно после emulateMedia.
  await expect.poll(() => slider.evaluate((n) => n.swiper.params.speed)).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => slider.evaluate((n) => n.swiper.params.speed)).toBe(300);
  report.slider ??= {};
  report.slider[width] = {
    pages: 6,
    cardsPerPage: width === 1920 ? 4 : 1,
    keyboard: true,
    drag: true,
    preservesPageOnResize: true,
    reducedMotion: true,
  };
}

// Проверяет реальные экземпляры Chart.js, подсказки при наведении и reduced motion.
async function dashboardCharts(page, width) {
  await page.setViewportSize({ width, height: 1080 });
  await page.goto(base + "/stp/", { waitUntil: "networkidle" });
  const canvases = page.locator(".js-stat-card-chart");
  await expect
    .poll(() =>
      canvases.evaluateAll(
        (nodes) =>
          nodes.length === 2 && nodes.every((node) => Boolean(window.Chart?.getChart(node))),
      ),
    )
    .toBe(true);
  const checked = [];

  for (const [type, value, index, label] of [
    ["bar", 3, 0, "Янв"],
    ["doughnut", 70268872.71, 0, "Хоз. договор"],
    ["doughnut", 127000000, 1, "Гранты"],
    ["doughnut", 97228800, 2, "Госзадание"],
  ]) {
    const canvas = page.locator(`canvas[data-chart="${type}"]`);
    await canvas.scrollIntoViewIfNeeded();
    const point = await canvas.evaluate((node, index) => {
      const chart = Chart.getChart(node);
      chart.stop();
      chart.update("none");
      const rect = node.getBoundingClientRect();
      const center = chart.getDatasetMeta(0).data[index].getCenterPoint();
      const pixels = node.getContext("2d").getImageData(0, 0, node.width, node.height).data;
      return {
        x: rect.x + center.x,
        y: rect.y + center.y,
        painted: pixels.some((channel, i) => i % 4 === 3 && channel > 0),
      };
    }, index);
    assert(point.painted, "Canvas содержит отрисованный график");
    await page.mouse.move(point.x, point.y);
    await expect
      .poll(() => canvas.evaluate((node) => Chart.getChart(node).tooltip.opacity))
      .toBe(1);
    const tooltip = await canvas.evaluate((node) => {
      const tooltip = Chart.getChart(node).tooltip;
      return {
        raw: tooltip.dataPoints[0].raw,
        text: tooltip.body[0].lines[0].trim().replace(/\s/g, " "),
        title: tooltip.title[0],
        width: tooltip.width,
        canvasWidth: node.clientWidth,
      };
    });
    assert.equal(tooltip.raw, value);
    assert(tooltip.width <= tooltip.canvasWidth, "Подсказка целиком помещается в canvas");
    assert.equal(tooltip.title, label);
    if (type === "doughnut")
      assert.equal(
        tooltip.text,
        new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          .format(value)
          .replace(/\s/g, " ") + " ₽",
      );
    else assert.equal(tooltip.text, "Янв: 3");
    await canvas.locator("xpath=ancestor::article").screenshot({
      path: `${output}/chart-${type}-${width}.png`,
      animations: "disabled",
    });
    checked.push({ type, tooltip });
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      canvases.evaluateAll((nodes) =>
        nodes.every((node) => Chart.getChart(node).options.animation === false),
      ),
    )
    .toBe(true);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect
    .poll(() =>
      canvases.evaluateAll((nodes) =>
        nodes.every((node) => Chart.getChart(node).options.animation.duration === 1000),
      ),
    )
    .toBe(true);
  report.charts ??= {};
  report.charts[width] = { checked, reducedMotion: true };
}
async function marquee(page, width) {
  // Снимки с animations: disabled управляют Web Animations вручную.
  // Для проверки CSS hover начинаем с нового документа.
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const root = page.locator(".marquee"),
    track = page.locator(".marquee__track");
  await page.mouse.move(0, 0);
  await expect(root).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(track).toHaveCSS("animation-duration", "90s");
  await expect(track).toHaveCSS("animation-play-state", "running");
  const groups = await rects(page.locator(".marquee__group"));
  near(groups[0].width, groups[1].width, "Равные группы", 0.01);
  near(groups[1].x - groups[0].x, groups[0].width, "Стык групп", 0.01);
  const position = () => track.evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).m41);
  await root.hover();
  await expect(track).toHaveCSS("animation-play-state", "paused");
  await track.evaluate(async (n) => {
    await n.getAnimations()[0].ready;
  });
  const paused = await position();
  await page.waitForTimeout(120);
  near(await position(), paused, "Пауза", 0.01);
  await page.mouse.move(0, 0);
  await expect(track).toHaveCSS("animation-play-state", "running");
  const running = await position();
  await page.waitForTimeout(120);
  assert(Math.abs((await position()) - running) > 1, "Движение должно возобновиться");
  // Сравниваем соседние копии по обе стороны стыка, без зависимости от таймера теста.
  const seam = await track.evaluate((n) => {
    const a = n.getAnimations()[0];
    a.pause();
    a.currentTime = 89999;
    const before = n.children[1].getBoundingClientRect().left;
    a.currentTime = 90001;
    const after = n.children[0].getBoundingClientRect().left;
    a.currentTime = 0;
    a.play();
    return { before, after };
  });
  near(seam.before, seam.after, "Бесшовность", 1);
  report.marquee[width] = { background: "white", duration: 90, paused: true, resumed: true, seam };
  // Проверка стыка через Web Animations переопределяет CSS play-state.
  // Новый документ возвращает CSS полный контроль перед следующими проверками.
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
}
async function states(page, width) {
  await page.setViewportSize({ width, height: 1080 });
  await page.goto(base + "/stp/", { waitUntil: "networkidle" });
  const checked = [];
  const hover = async (l, label, values) => {
    await page.mouse.move(0, 0);
    await l.hover();
    for (const [k, v] of Object.entries(values)) await expect(l).toHaveCSS(k, v);
    checked.push(label);
  };
  for (const [i, l] of (await page.locator(".stp-hero__breadcrumbs a").all()).entries())
    await hover(l, "breadcrumbs " + i, {
      color: "rgb(0, 174, 239)",
      "text-decoration-line": "none",
    });
  const more = page.locator(".stp-program__more");
  await hover(more, "program more", { color: "rgb(0, 174, 239)" });
  await page.mouse.down();
  await expect(more).toHaveCSS("color", "rgb(35, 66, 96)");
  await page.mouse.move(0, 0);
  await page.mouse.up();
  for (const [i, l] of (await page.locator(".stp-project").all()).entries())
    await hover(l, "project " + i, {
      "background-color": "rgb(0, 174, 239)",
      color: "rgb(255, 255, 255)",
    });
  const panels = page.locator(".js-stp-accordion"),
    buttons = page.locator(".js-accordion-trigger");
  for (let i = 0; i < 4; i++) {
    await buttons.nth(i).hover();
    await expect(panels.nth(i)).toHaveCSS(
      "background-color",
      i === 0 ? "rgba(255, 255, 255, 0.7)" : "rgb(0, 174, 239)",
    );
    await expect(buttons.nth(i)).toHaveCSS(
      "color",
      i === 0 ? "rgb(11, 45, 78)" : "rgb(255, 255, 255)",
    );
    checked.push("accordion " + i);
  }
  // Default экземпляров Link уже accent; в Figma Hover также accent.
  for (const [i, l] of (await page.locator(".stp-link").all()).entries())
    await hover(l, "dashboard link " + i, {
      color: "rgb(0, 174, 239)",
      "text-decoration-line": "none",
    });
  for (const [i, l] of (await page.locator(".stp-contact__list a").all()).entries())
    await hover(l, "contact " + i, {
      "text-decoration-line": "underline",
      color: "rgb(11, 45, 78)",
    });
  for (const s of [
    ".stp-competency",
    ".stp-metric",
    ".swiper-slide-active .stp-company",
    ".stp-case",
  ]) {
    for (const card of await page.locator(s).all()) {
      await page.mouse.move(0, 0);
      const appearance = () =>
        card.evaluate((n) => {
          const s = getComputedStyle(n);
          return [s.backgroundColor, s.backgroundImage, s.boxShadow, s.transform, s.cursor];
        });
      const before = await appearance();
      await card.hover();
      assert.deepEqual(await appearance(), before, "Статичная карточка " + s);
    }
  }
  await page.mouse.move(0, 0);
  await page.keyboard.press("Tab");
  for (const l of await page.locator("main a, main button").all()) {
    if (!(await l.isEnabled())) continue;
    await l.focus();
    await expect(l).toHaveCSS("outline-style", "solid");
    await expect(l).toHaveCSS("outline-width", "3px");
  }
  for (let i = 1; i < 4; i++) {
    await buttons.nth(i).focus();
    await page.keyboard.press(i % 2 ? "Enter" : "Space");
    await expect(buttons.nth(i)).toHaveAttribute("aria-expanded", "true");
    const body = page.locator("#" + (await buttons.nth(i).getAttribute("aria-controls")));
    await expect(body).toBeVisible();
    assert((await body.innerText()).trim().length > 0);
  }
  await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "true");
  await buttons.nth(0).click();
  await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#program-body-0")).toBeHidden();
  report.hover[width] = {
    checked,
    staticCards: true,
    keyboardFocus: true,
    independentAccordions: true,
  };
}
try {
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (d) => {
      if (d.toString().includes(port)) resolve();
    });
    server.on("error", reject);
    server.on("exit", (c) => reject(new Error("Preview exited: " + c)));
  });
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(() => localStorage.setItem("safu-cookie-consent-v1", "necessary"));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(base) && r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto(base + "/stp/", { waitUntil: "networkidle" });
  await mkdir(output, { recursive: true });
  await expect(page.locator(".stp-dashboard__cards canvas[data-chart]")).toHaveCount(2);
  await expect(page.locator(".reviews-slider--companies .pagination__button")).toHaveCount(6);
  // Именованный стиль «Цвета Главной/Blue/BG» кадров 1:446 и 1:939.
  await expect(page.locator("main.stp")).toHaveCSS("background-color", "rgb(237, 244, 250)");
  for (const s of ["h1", "header", "footer"]) assert.equal(await page.locator(s).count(), 1);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1080 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".swiper-slide-active .stp-company")).toHaveCount(
      width <= 576 ? 1 : width <= 992 ? 2 : width <= 1200 ? 3 : 4,
    );
    assert.equal(await page.locator(".stp-competency:visible").count(), 6);
    assert.equal(await page.locator(".stp-case:visible").count(), 4);
    assert(
      !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)),
      "Переполнение страницы " + width,
    );
    const bad = await page
      .locator(
        ".stp-competency,.stp-case,.stp-contact,.stp-stat,.stp-project,.stp-metric,.stp-companies__title",
      )
      .evaluateAll((ns) =>
        ns.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className),
      );
    assert.deepEqual(bad, [], "Переполнение карточек " + width);
    report.widths.push(width);
    if ([1920, 390].includes(width)) {
      await marquee(page, width);
      for (const s of selectors) await page.locator(s).scrollIntoViewIfNeeded();
      await page.evaluate(() =>
        Promise.all([...document.images].map((i) => i.decode().catch(() => {}))),
      );
      report.geometry[width] = await page.locator(selectors.join(",")).evaluateAll((ns) =>
        ns.map((n) => {
          const r = n.getBoundingClientRect();
          return {
            selector: n.className,
            x: r.x,
            y: r.y + scrollY,
            width: r.width,
            height: r.height,
          };
        }),
      );
      const chart = (await rects(page.locator(".stat-card__media--stp")))[0];
      const companyTitle = (await rects(page.locator(".stp-companies__title")))[0];
      near(companyTitle.height, width === 1920 ? 156 : 224, "Заголовок предприятий: высота Figma");
      near(chart.height, 140, "Высота графика главной");
      await expect
        .poll(() =>
          page
            .locator("canvas[data-chart]")
            .evaluateAll((nodes) => nodes.every((node) => Boolean(window.Chart?.getChart(node)))),
        )
        .toBe(true);
      const chartData = await page.locator("canvas[data-chart]").evaluateAll((nodes) =>
        nodes.map((node) => {
          const instance = Chart.getChart(node);
          instance.stop();
          instance.update("none");
          return {
            type: instance.config.type,
            labels: instance.data.labels,
            values: instance.data.datasets[0].data,
            elements: instance.getDatasetMeta(0).data.map((element) => ({
              x: element.x,
              y: element.y,
              width: element.width,
              height: element.height,
            })),
          };
        }),
      );
      assert.deepEqual(chartData[0].values, [3, 5, 4, 8, 6, 10]);
      assert.deepEqual(chartData[1].values, [70268872.71, 127000000, 97228800]);
      assert.equal(chartData[0].type, "bar");
      assert.equal(chartData[1].type, "doughnut");
      if (width === 1920) {
        const columns = await rects(page.locator(".stp-dashboard__cards > *"));
        columns.forEach((r, i) => {
          near(r.x, 100 + i * 434, "Колонка x");
          near(r.width, 418, "Колонка width");
          near(r.height, 434, "Колонка height");
        });
        const interiors = await page
          .locator(".stp-stat")
          .evaluateAll((ns) =>
            ns.map(
              (n) =>
                n.clientWidth -
                parseFloat(getComputedStyle(n).paddingLeft) -
                parseFloat(getComputedStyle(n).paddingRight),
            ),
          );
        interiors.forEach((w) => near(w, 354, "Внутренняя ширина"));
        near(chart.x, 1019, "График x");
        near(chart.y, 2313, "График y");
        near(chart.width, 316, "График width");
        const bars = chartData[0].elements;
        assert.equal(bars.length, 6);
        bars.forEach((r, i) => {
          assert(r.width > 0 && r.width <= 48, "Столбец Chart.js: ширина");
          assert(r.height > 0, "Столбец Chart.js: высота");
          if (i > 0) assert(r.x - bars[i - 1].x > r.width, "Столбцы не пересекаются");
        });
        const companies = await rects(page.locator(".swiper-slide-active .stp-company"));
        companies.forEach((r, i) => {
          near(r.width, 412, "Предприятие width");
          near(r.height, 260, "Предприятие height");
          near(r.x, 100 + i * 436, "Предприятие x");
          near(r.y, 5170, "Предприятие y");
        });
        // Координаты исходных узлов Figma в системе кадра 1920, а не накопление высот.
        for (const [s, x, y, w, h] of [
          [".stp-hero__title", 100, 304, 1115, 168],
          [".stp-program__header", 100, 1012, 1720, 96],
          [".stp-program__columns", 100, 1188, 1720, 564],
          [".stp-competency", 99.5, 3494, 563, 510],
          [".stp-case__picture", 100, 5801, 418, 235],
          [".stp-contact__avatar", 124, 7393, 56, 56],
        ]) {
          const r = (await rects(page.locator(s).first()))[0];
          for (const [k, v] of Object.entries({ x, y, width: w, height: h }))
            near(r[k], v, s + " " + k, 2);
        }
        report.internal[width] = { columns, interiors, chart, bars, companies, chartData };
      } else {
        const cards = await rects(page.locator(".stp-competency"));
        [368, 392, 370].forEach((h, i) => near(cards[i].height, h, "Компетенция height"));
        const cases = await rects(page.locator(".stp-case"));
        [879.2679443359375, 853.2679443359375, 879.2679443359375].forEach((h, i) =>
          near(cases[i].height, h, "Кейс height", 0.1),
        );
        report.internal[width] = { chart, competencies: cards, cases, chartData };
      }
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({
        path: output + "/page-" + width + ".png",
        fullPage: true,
        animations: "disabled",
      });
      for (const s of selectors)
        await page.locator(s).screenshot({
          path: output + "/" + width + "-" + s.slice(1) + ".png",
          animations: "disabled",
        });
    }
  }
  for (const [width, heights] of [
    [1920, [802, 90, 1022, 1332, 1404, 899, 1444, 731]],
    [390, [832, 58, 1478, 3067, null, 1000, null, 1389]],
  ])
    heights.forEach((h, i) => {
      if (h !== null)
        near(report.geometry[width][i].height, h, "Секция " + selectors[i] + " на " + width, 2);
    });
  for (const width of [1920, 390]) await states(page, width);
  for (const width of [1920, 390]) await companySlider(page, width);
  for (const width of [1920, 390]) await dashboardCharts(page, width);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.locator(".stp-dashboard__live")).toHaveCSS("animation-name", "stp-live");
  await expect(page.locator(".stp-dashboard__live")).toHaveCSS("animation-duration", "1s");
  const frames = await page.locator(".stp-dashboard__live").evaluate((n) =>
    n
      .getAnimations()[0]
      .effect.getKeyframes()
      .map((k) => k.opacity),
  );
  assert.deepEqual(frames, ["1", "0"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".marquee__track")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".marquee__group[aria-hidden]")).toBeHidden();
  await expect(page.locator(".stp-dashboard__live")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".stp-dashboard__live")).toHaveCSS("opacity", "1");
  const broken = await page
    .locator("main img")
    .evaluateAll((ns) => ns.filter((n) => !n.complete || !n.naturalWidth).map((n) => n.src));
  assert.deepEqual(broken, []);
  assert.deepEqual(errors, []);
  Object.assign(report, { errors, reducedMotion: true, live: { keyframes: frames, duration: 1 } });
  await writeFile(output + "/geometry.json", JSON.stringify(report.geometry, null, 2));
  await writeFile(output + "/checks.json", JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        widths: widths.length,
        hoverInstances: report.hover[1920].checked.length,
        errors,
        marquee: report.marquee,
        internal: report.internal,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server.kill();
}
