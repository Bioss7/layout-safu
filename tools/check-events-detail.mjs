import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const base = "http://127.0.0.1:4186";
const artifactRoot = process.env.EVENT_SCREENSHOT_ROOT;
const pageDirectory = (slug) =>
  artifactRoot ? `${artifactRoot}/${slug}` : `screenshots/events-${slug}`;
const summaryDirectory = artifactRoot || "screenshots/events-detail";
const pages = [
  { slug: "detail", title: "Студент на один день", frame: "27:1920", mobile: "70:491" },
  { slug: "overview-tour", title: "Обзорная экскурсия", frame: "2069:3988", mobile: "2069:4109" },
  {
    slug: "university-day",
    title: "Экскурсия «Университетский день»",
    frame: "2069:4930",
    mobile: "2069:5050",
  },
  { slug: "open-day", title: "День открытых дверей САФУ", frame: "2069:6046", mobile: "2069:6170" },
];
const widths = process.argv.includes("--mobile-regressions-only")
  ? [390]
  : [
      320, 359, 360, 389, 390, 391, 480, 575, 576, 577, 672, 767, 768, 769, 880, 991, 992, 993,
      1100, 1199, 1200, 1201, 1300, 1399, 1400, 1401, 1600, 1920, 2560,
    ];
// Прямые свойства MainCard из Figma Plugin API: nodes-1920.json (первые две
// страницы), context.json (остальные). Hero-родители имеют x=0/y=0 в кадре.
// Это координаты исходника, а не значения, рассчитанные по браузерному CSS.
const desktopHero = {
  detail: { node: "27:1957", x: 100, y: 320, width: 1720, height: 422 },
  "overview-tour": { node: "2069:4866", x: 100, y: 320, width: 1720, height: 422 },
  "university-day": { node: "2069:4934", x: 100, y: 320, width: 1720, height: 478 },
  "open-day": { node: "2069:6050", x: 100, y: 320, width: 1720, height: 478 },
};
const desktopInner = {
  detail: { selector: ".hero__copy", source: "27:1994" },
  "overview-tour": { selector: ".hero__copy", source: "2069:4871" },
  "university-day": { selector: ".hero__text", source: "2069:4939" },
  "open-day": { selector: ".hero__text", source: "2069:6055" },
};
// Figma update2: one mobile button and two notices in Frame 4. The retained
// desktop label occupies one extra 22px line in HTML, an agreed content delta.
const openMobileUpdate2 = {
  card: { node: "2069:6174", height: 909 },
  button: { node: "4243:1961", height: 50 },
  notices: { parent: "4243:1960", nodes: ["4243:1962", "4243:1963"], gap: 8, widths: [199, 288] },
  agreedDesktopLabelExtraHeight: 22,
};
// Confirmed by the independent live-Figma re-audit, rather than current CSS.
// Both layouts use 56px ordinary rows (4px + 20px + 8px + 20px + 4px).
const mobileConditions = {
  detail: {
    rows: ["2068:3355", "2068:3358"],
    list: "2068:3354",
    profile: "2068:3361",
    label: "2068:3362",
    badges: "2068:3371",
    badgeNodes: ["2068:3372", "2068:3375", "2068:3378", "2068:3381", "2068:3384"],
    badgeGap: 8,
    badgeYs: [0, 44, 88, 132, 176],
    badgeListHeight: 212,
    profileGap: 8,
    firstBadgeFromRow: 32,
    resultText: ["2069:3970"],
  },
  "overview-tour": {
    rows: ["2069:4177", "2069:4153", "2069:4156"],
    list: "2069:4152",
    profile: "2069:4159",
    label: "2069:4160",
    badges: "2069:4161",
    badgeNodes: ["2069:4162", "2069:4165", "2069:4168", "2069:4171", "2069:4174"],
    badgeGap: 4,
    badgeYs: [0, 40, 80, 120, 160],
    badgeListHeight: 196,
    profileGap: 12,
    firstBadgeFromRow: 36,
    resultText: ["2069:4194", "2069:4923", "2069:4928"],
    heroContent: "2069:4677",
    // .hero__copy is an HTML wrapper, not a Figma node. Its expected gap
    // comes from Tags bottom (16 + 76) to Text top (108), in parent 4677.
    copyGapCalculation: { from: "2069:4678", y: 16, height: 76, to: "2069:4690", nextY: 108 },
  },
};
const errors = [],
  writes = [],
  failures = [],
  results = [];
const normalize = (text) => text.replace(/\s+/gu, " ").trim().toLocaleLowerCase("ru");
const check = (condition, message) => {
  if (!condition) failures.push(message);
};
const buttonSource = JSON.parse(
  await readFile("instructions/events-figma-button-states.json", "utf8"),
);
const buttonNodes = [...buttonSource.states, ...buttonSource.pressed];
const sourceColor = (id, text = false) => {
  const node = buttonNodes.find((entry) => entry.id === id);
  const paint = (text ? node.text[0].fills : node.fills)[0];
  return [paint.color.r, paint.color.g, paint.color.b, paint.opacity ?? 1].map((value) =>
    Math.round(value * 255),
  );
};
const colorMatches = (actual, expected) =>
  actual.every((value, index) => Math.abs(value - expected[index]) <= 1);
const buttonPaint = (link) =>
  link.evaluate((element) => {
    const css = getComputedStyle(element);
    const resolve = (color) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d");
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    return {
      color: css.color,
      background: css.backgroundColor,
      colorRgba: resolve(css.color),
      backgroundRgba: resolve(css.backgroundColor),
    };
  });
const settleButton = (link) =>
  link.evaluate(async (element) => {
    // Resolve the new pseudo-state before collecting transitions. Reading the
    // initial interpolated frame would compare oklab(start) to the Figma endpoint.
    getComputedStyle(element).backgroundColor;
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
  });
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4186",
    "--strictPort",
  ],
  { stdio: "pipe" },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Preview не запустился за 20 секунд")), 20000);
    let output = "";
    server.stdout.on("data", (data) => {
      output += data.toString();
      if (output.includes("http://127.0.0.1:4186")) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.stderr.on("data", (data) => {
      output += data.toString();
    });
    server.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Preview завершился: ${code}\n${output}`));
    });
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ reducedMotion: "reduce" });
  // Use the component's supported consent contract in this isolated test
  // context; do not hide or alter the shared banner via DOM or CSS.
  await context.addInitScript(() => localStorage.setItem("safu-cookie-consent-v1", "necessary"));
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${message.text()} ${message.location().url}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", (request) =>
    errors.push(`${request.failure()?.errorText} ${request.url()}`),
  );
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method()))
      writes.push(`${request.method()} ${request.url()}`);
  });
  for (const event of pages) {
    const directory = pageDirectory(event.slug);
    await mkdir(directory, { recursive: true });
    const geometry = [],
      states = [];
    for (const width of widths) {
      const label = `${event.slug} ${width}px`;
      await page.setViewportSize({ width, height: 1000 });
      const response = await page.goto(`${base}/events/${event.slug}/`);
      check(response?.status() === 200, `${label}: HTML ${response?.status()}`);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map(async (image) => {
            image.loading = "eager";
            try {
              await image.decode();
            } catch {
              /* Broken images are reported below. */
            }
          }),
        );
      });
      if (await page.locator(".js-cookie-banner").count()) {
        check(
          await page.locator(".js-cookie-banner").isHidden(),
          `${label}: cookie banner должен учитывать necessary в изолированном контексте`,
        );
      }
      const headings = await page.locator("h1").allTextContents();
      check(headings.length === 1, `${label}: h1 должен быть единственным`);
      check(
        normalize(headings[0] || "") === normalize(event.title),
        `${label}: неверный h1 ${headings[0]}`,
      );
      check(
        (await page.locator("main form").count()) === 0,
        `${label}: отсутствующая в макете форма`,
      );
      const content = normalize(await page.locator("main").innerText());
      check(
        !content.includes("этот перечень пока рассматривается"),
        `${label}: рабочие примечания мобильного кадра попали в содержание`,
      );
      if (event.slug === "detail") {
        check(
          content.includes("сафу открывает двери"),
          `${label}: потерян десктопный текст описания`,
        );
      }
      if (["overview-tour", "university-day"].includes(event.slug)) {
        check(/сентябрь\s*[-–—]\s*май/u.test(content), `${label}: неверный период проведения`);
        check(
          !content.includes("в период осенних и весенних каникул"),
          `${label}: мобильный период заменил десктопный`,
        );
        const duration = event.slug === "overview-tour" ? "до 90 минут" : "до трех часов";
        check(content.includes(duration), `${label}: неверная продолжительность`);
        const sectionHeadings = normalize(
          (await page.locator("main h2, main h3").allTextContents()).join(" "),
        );
        check(
          !/высшие школы|колледжи|дополнительно/u.test(sectionHeadings),
          `${label}: добавлены разделы только из мобильного кадра`,
        );
      }
      const measurement = await page.evaluate(() => {
        const selectors = [
          ".header",
          ".footer",
          "h1",
          ".hero__card",
          ".hero__content",
          ".hero__copy",
          ".hero__text",
          ".breadcrumbs__link",
          ".hero__image",
          ".hero__picture",
          ".hero__apply",
          "main > .section",
          ".event-panel",
          ".event-about",
          ".event-conditions",
          ".event-outcomes",
          ".event-info",
          ".event-info__row",
          ".event-info__label",
          ".event-info__value",
          ".feature-card",
          ".feature-card__title",
          ".feature-card__text",
          ".program-cta",
          ".program-cta__title",
          ".program-cta__description",
          ".event-cta",
          ".contacts",
          ".event-contacts",
          "main .button",
        ];
        const read = (element) => {
          const box = element.getBoundingClientRect(),
            css = getComputedStyle(element);
          return {
            class: element.className,
            text: element.textContent.trim().slice(0, 120),
            x: box.x,
            y: box.y + scrollY,
            width: box.width,
            height: box.height,
            fontFamily: css.fontFamily,
            fontWeight: css.fontWeight,
            fontSize: css.fontSize,
            lineHeight: css.lineHeight,
            letterSpacing: css.letterSpacing,
            padding: css.padding,
            margin: css.margin,
            gap: css.gap,
            color: css.color,
            backgroundColor: css.backgroundColor,
            backgroundImage: css.backgroundImage,
            border: css.border,
            objectFit: css.objectFit,
            objectPosition: css.objectPosition,
          };
        };
        return {
          viewport: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          blocks: Object.fromEntries(
            selectors.map((selector) => [
              selector,
              [...document.querySelectorAll(selector)].map(read),
            ]),
          ),
          fonts: [...document.fonts].map((font) => ({
            family: font.family,
            weight: font.weight,
            status: font.status,
          })),
          images: [...document.images].map((image) => ({
            src: image.currentSrc,
            width: image.naturalWidth,
            height: image.naturalHeight,
            complete: image.complete,
          })),
          temporaryUrls: [...document.querySelectorAll("[src], [href]")].flatMap((element) =>
            [element.getAttribute("src"), element.getAttribute("href")].filter((value) =>
              value?.includes("figma.com/api/mcp/asset"),
            ),
          ),
        };
      });
      if (width === 390 && mobileConditions[event.slug]) {
        const fixture = mobileConditions[event.slug];
        const details = await page.evaluate(() => {
          const read = (element) => {
            if (!element) return null;
            const rect = element.getBoundingClientRect(),
              css = getComputedStyle(element);
            return {
              x: rect.x,
              y: rect.y + scrollY,
              width: rect.width,
              height: rect.height,
              paddingTop: parseFloat(css.paddingTop),
              paddingBottom: parseFloat(css.paddingBottom),
              gap: parseFloat(css.rowGap),
              flexDirection: css.flexDirection,
              color: css.color,
            };
          };
          const all = (selector) => [...document.querySelectorAll(selector)].map(read);
          const one = (selector) => read(document.querySelector(selector));
          const extraHeading = [...document.querySelectorAll("main h2")].find(
            (element) =>
              element.textContent.replace(/[\s\u00ad-]/gu, "").toLocaleLowerCase("ru") ===
              "дополнительно",
          );
          const extraLines = [];
          if (extraHeading) {
            const walker = document.createTreeWalker(extraHeading, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              for (let index = 0; index < node.textContent.length; index++) {
                const letter = node.textContent[index];
                if (!/[а-яё]/iu.test(letter)) continue;
                const range = document.createRange();
                range.setStart(node, index);
                range.setEnd(node, index + 1);
                // At a soft wrap Chromium can include the preceding visible
                // hyphen in the first letter's Range. The final nonempty
                // fragment is the letter itself; the union spans two lines.
                const rect = [...range.getClientRects()]
                  .filter((fragment) => fragment.width > 0)
                  .at(-1);
                if (!rect) continue;
                let line = extraLines.find((candidate) => Math.abs(candidate.y - rect.y) < 0.1);
                if (!line) {
                  line = { y: rect.y, text: "" };
                  extraLines.push(line);
                }
                line.text += letter;
              }
            }
          }
          return {
            list: one(".event-panel--conditions .event-info"),
            ordinary: all(
              ".event-panel--conditions .event-info__row:not(.event-info__row--profile)",
            ),
            profile: one(".event-panel--conditions .event-info__row--profile"),
            profileLabel: one(".event-panel--conditions .event-info__label--profile"),
            badgeList: one(".event-panel--conditions .event-info__profiles"),
            badges: all(".event-panel--conditions .event-info__profile"),
            resultText: all(".step-card__description"),
            heroContent: one(".hero__content"),
            heroCopy: one(".hero__copy"),
            extraLines,
            schoolLists: [...document.querySelectorAll(".event-panel__list")].map((element) => ({
              ...read(element),
              fontSize: parseFloat(getComputedStyle(element).fontSize),
              lineHeight: parseFloat(getComputedStyle(element).lineHeight),
              items: [...element.querySelectorAll("li")].map(read),
            })),
          };
        });
        measurement.mobileFigmaRegression = { fixture, actual: details };
        const near = (actual, expected, description, source) =>
          check(
            Number.isFinite(actual) && Math.abs(actual - expected) <= 0.1,
            `${label}: ${description} ${actual} вместо ${expected} (Figma ${source})`,
          );
        near(details.list?.gap, 12, "conditions list gap", fixture.list);
        check(
          details.ordinary.length === fixture.rows.length,
          `${label}: неверное количество условий участия`,
        );
        details.ordinary.forEach((row, index) => {
          near(row.paddingTop, 4, `ordinary row ${index} padding-top`, fixture.rows[index]);
          near(row.paddingBottom, 4, `ordinary row ${index} padding-bottom`, fixture.rows[index]);
          near(row.gap, 8, `ordinary row ${index} gap`, fixture.rows[index]);
          near(row.height, 56, `ordinary row ${index} height`, fixture.rows[index]);
          near(
            row.y - details.list.y,
            index * 68,
            `ordinary row ${index} relative y`,
            fixture.rows[index],
          );
        });
        near(details.profile?.paddingTop, 4, "profile padding-top", fixture.profile);
        near(details.profile?.paddingBottom, 4, "profile padding-bottom", fixture.profile);
        near(details.profile?.gap, fixture.profileGap, "profile gap", fixture.profile);
        near(details.profileLabel?.height, 20, "profile label height", fixture.label);
        near(details.badgeList?.gap, fixture.badgeGap, "profile badge list gap", fixture.badges);
        near(
          details.badgeList?.height,
          fixture.badgeListHeight,
          "profile badge list height",
          fixture.badges,
        );
        check(details.badges.length === 5, `${label}: должно быть пять профилей`);
        check(
          details.badgeList?.flexDirection === "column",
          `${label}: профили должны идти одной колонкой (Figma ${fixture.badges})`,
        );
        details.badges.forEach((badge, index) => {
          near(badge.x, details.badges[0].x, `profile badge ${index} x`, fixture.badgeNodes[index]);
          near(
            badge.y - details.badgeList.y,
            fixture.badgeYs[index],
            `profile badge ${index} relative y`,
            fixture.badgeNodes[index],
          );
        });
        near(
          details.badges[0]?.y - details.profile?.y,
          fixture.firstBadgeFromRow,
          "first badge relative to profile row",
          fixture.profile,
        );
        check(
          details.resultText.length === fixture.resultText.length,
          `${label}: неверное количество результатов мероприятия`,
        );
        details.resultText.forEach((text, index) =>
          check(
            text.color === "rgb(84, 108, 131)",
            `${label}: result text color ${text.color} вместо #546C83 (Figma ${fixture.resultText[index]}, Main/Blue/Blue 70)`,
          ),
        );
        if (event.slug === "overview-tour") {
          near(details.heroContent?.gap, 16, "hero content gap", fixture.heroContent);
          const calculation = fixture.copyGapCalculation;
          near(
            details.heroCopy?.gap,
            calculation.nextY - (calculation.y + calculation.height),
            "hero copy calculated gap",
            `${calculation.from} -> ${calculation.to}`,
          );
        }
        if (event.slug === "detail") {
          check(
            details.extraLines.at(-1)?.text.toLocaleLowerCase("ru") === "льно",
            `${label}: последняя строка заголовка Дополнительно '${details.extraLines.at(-1)?.text}' вместо 'льно' (Figma 2069:3947)`,
          );
          check(
            details.schoolLists.length === 2,
            `${label}: ожидаются списки высших школ и колледжей`,
          );
          details.schoolLists.forEach((list, index) => {
            const source = index === 0 ? "2086:2089" : "2086:2092";
            near(list.fontSize, 16, `school list ${index} font-size`, source);
            near(list.lineHeight, 24, `school list ${index} line-height`, source);
            near(list.gap, 8, `school list ${index} gap`, source);
            near(list.height, index === 0 ? 600 : 104, `school list ${index} height`, source);
            list.items.forEach((item, itemIndex) =>
              near(
                item.x - list.x,
                24,
                `school list ${index} item ${itemIndex} visual indent`,
                source,
              ),
            );
          });
        }
      }
      if (width === 390 && ["university-day", "open-day"].includes(event.slug)) {
        const details = await page.evaluate(() => {
          const panel = document.querySelector(".event-panel--about");
          const paragraphs = [...panel.querySelectorAll(".event-panel__description")].map(
            (element) => {
              const rect = element.getBoundingClientRect();
              return {
                x: rect.x,
                y: rect.y + scrollY,
                width: rect.width,
                height: rect.height,
                bottom: rect.bottom + scrollY,
              };
            },
          );
          const profile = document.querySelector(
            ".event-panel--conditions .event-info__row--profile",
          );
          const notices = [...document.querySelectorAll(".hero__admission > span")].map(
            (element) => {
              const rect = element.getBoundingClientRect();
              return {
                x: rect.x,
                y: rect.y + scrollY,
                width: rect.width,
                height: rect.height,
                bottom: rect.bottom + scrollY,
              };
            },
          );
          return {
            panelHeight: panel.getBoundingClientRect().height,
            paragraphs,
            bodyHeight: paragraphs.at(-1).bottom - paragraphs[0].y,
            paragraphGaps: paragraphs.slice(1).map((p, index) => p.y - paragraphs[index].bottom),
            profileGap: parseFloat(getComputedStyle(profile).rowGap),
            notices,
            heroCardHeight: document.querySelector(".hero__card").getBoundingClientRect().height,
            heroButtonHeight: document
              .querySelector(".hero__apply-row .button")
              .getBoundingClientRect().height,
          };
        });
        measurement.mobileBodyRegression = details;
        const near = (actual, expected, description, source) =>
          check(
            Number.isFinite(actual) && Math.abs(actual - expected) <= 0.1,
            `${label}: ${description} ${actual} вместо ${expected} (Figma ${source})`,
          );
        near(
          details.profileGap,
          event.slug === "open-day" ? 8 : 12,
          "profile row gap",
          event.slug === "open-day" ? "2069:6220" : "2069:5100",
        );
        if (event.slug === "open-day") {
          check(details.paragraphs.length === 2, `${label}: в описании должны быть два абзаца`);
          near(details.paragraphGaps[0], 26, "description paragraph gap", "2069:6210");
          near(details.bodyHeight, 676, "description union height", "2069:6210");
          near(details.panelHeight, 760, "about panel height", "2069:6207");
          check(
            details.notices.length === 2,
            `${label}: в hero должны быть два уведомления (Figma ${openMobileUpdate2.notices.parent})`,
          );
          near(
            details.notices[1]?.y - details.notices[0]?.bottom,
            openMobileUpdate2.notices.gap,
            "hero notices visible gap",
            `${openMobileUpdate2.notices.nodes[0]} -> ${openMobileUpdate2.notices.nodes[1]}`,
          );
          near(
            details.heroButtonHeight,
            openMobileUpdate2.button.height + openMobileUpdate2.agreedDesktopLabelExtraHeight,
            "hero button height with agreed two-line desktop label",
            openMobileUpdate2.button.node,
          );
          const expectedCardHeight =
            openMobileUpdate2.card.height + openMobileUpdate2.agreedDesktopLabelExtraHeight;
          check(
            Math.abs(details.heroCardHeight - expectedCardHeight) <= 1,
            `${label}: hero card height ${details.heroCardHeight} вместо ${expectedCardHeight} (Figma ${openMobileUpdate2.card.node}, agreed label delta; 1px geometry tolerance)`,
          );
          measurement.mobileSourceUpdate2 = openMobileUpdate2;
          details.notices.forEach((notice, index) =>
            near(
              notice.width,
              openMobileUpdate2.notices.widths[index],
              `hero notice ${index} fixed width`,
              openMobileUpdate2.notices.nodes[index],
            ),
          );
          near(
            details.notices[0]?.x + details.notices[0]?.width / 2,
            details.notices[1]?.x + details.notices[1]?.width / 2,
            "hero notices centered together",
            openMobileUpdate2.notices.parent,
          );
        } else {
          check(
            Math.abs(details.heroCardHeight - 885) <= 1,
            `${label}: hero card height ${details.heroCardHeight} вместо 885 (updated Figma 2069:5054)`,
          );
        }
      }
      geometry.push(measurement);
      if (width === 1920) {
        const expected = desktopHero[event.slug];
        const actual = measurement.blocks[".hero__card"][0];
        for (const property of ["x", "y", "width", "height"]) {
          check(
            actual && Math.abs(actual[property] - expected[property]) <= 1,
            `${label}: hero ${property} ${actual?.[property]} вместо ${expected[property]} (Figma ${expected.node})`,
          );
        }
        const inner = desktopInner[event.slug];
        const innerBox = measurement.blocks[inner.selector][0];
        check(
          innerBox && Math.abs(innerBox.width - 1014) <= 1,
          `${label}: hero inner width ${innerBox?.width} вместо 1014 (Figma ${inner.source})`,
        );
      }
      if (width === 390) {
        const links = measurement.blocks[".breadcrumbs__link"];
        check(links.length >= 1, `${label}: отсутствует ссылка Главная в хлебных крошках`);
        check(
          links[0] && Math.abs(links[0].width - 67) <= 1,
          `${label}: breadcrumbs home width ${links[0]?.width} вместо 67 (Figma component 130:19074;130:19068)`,
        );
        for (const link of links) {
          const tracking = link.letterSpacing === "normal" ? 0 : parseFloat(link.letterSpacing);
          check(
            tracking === 0,
            `${label}: breadcrumbs linked text tracking ${link.letterSpacing} вместо 0 (Figma component 130:19068)`,
          );
        }
      }
      check(
        measurement.scrollWidth <= width + 1,
        `${label}: переполнение ${measurement.scrollWidth}px`,
      );
      for (const image of measurement.images)
        check(
          image.complete && image.width > 0 && image.height > 0,
          `${label}: изображение не загружено ${image.src}`,
        );
      check(measurement.temporaryUrls.length === 0, `${label}: временные Figma URL`);
      for (const family of ["Montserrat", "HS_LunaObscura"])
        check(
          measurement.fonts.some(
            (font) => font.family.includes(family) && font.status === "loaded",
          ),
          `${label}: не загружен ${family}`,
        );
      const ctas = page.locator("main").getByRole("link", { name: /заявку|зарегистрировать/iu });
      check((await ctas.count()) >= 2, `${label}: отсутствуют hero/нижний CTA`);
      for (let index = 0; index < (await ctas.count()); index++) {
        check(
          (await ctas.nth(index).getAttribute("href")) === "#",
          `${label}: CTA должен оставаться ссылкой-заглушкой`,
        );
        check(await ctas.nth(index).isVisible(), `${label}: CTA ${index} скрыт`);
      }
      if ([390, 1920].includes(width)) {
        const screenshot = await page.screenshot({
          path: `${directory}/${width}.png`,
          fullPage: true,
        });
        if (width === 390 && mobileConditions[event.slug]) {
          const pixel = await page.evaluate(
            async (dataUrl) => {
              const image = new Image();
              image.src = dataUrl;
              await image.decode();
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 1;
              const context = canvas.getContext("2d");
              context.drawImage(image, 20, 270, 1, 1, 0, 0, 1, 1);
              return [...context.getImageData(0, 0, 1, 1).data];
            },
            `data:image/png;base64,${screenshot.toString("base64")}`,
          );
          const source = event.slug === "detail" ? "2005:793" : "2069:4671";
          measurement.mobileHeroBackgroundRegression = {
            point: [20, 270],
            expected: [243, 245, 246, 255],
            actual: pixel,
            source,
          };
          check(
            colorMatches(pixel, [243, 245, 246, 255]),
            `${label}: hero background pixel20,270 ${pixel} вместо #F3F5F6 (Figma Hero ${source} fills[] over parent Main/Blue/Blue 5)`,
          );
        }
        for (let index = 0; index < (await ctas.count()); index++) {
          const link = ctas.nth(index);
          await link.focus();
          await page.keyboard.press("Tab");
          await page.keyboard.press("Shift+Tab");
          const focus = await link.evaluate((element) => {
            const css = getComputedStyle(element);
            return {
              active: document.activeElement === element,
              visible: element.matches(":focus-visible"),
              outlineStyle: css.outlineStyle,
              outlineWidth: css.outlineWidth,
              outlineColor: css.outlineColor,
              boxShadow: css.boxShadow,
            };
          });
          check(
            focus.active && focus.visible,
            `${label}: CTA ${index} не получает клавиатурный фокус`,
          );
          check(
            (focus.outlineStyle !== "none" && parseFloat(focus.outlineWidth) > 0) ||
              focus.boxShadow !== "none",
            `${label}: CTA ${index} без видимого фокуса`,
          );
          await link.screenshot({ path: `${directory}/cta-${index}-focus-${width}.png` });
          await page.keyboard.press("Tab");
          await page.mouse.move(0, 0);
          await settleButton(link);
          const normal = await buttonPaint(link);
          await link.hover();
          await settleButton(link);
          const hover = await buttonPaint(link);
          await link.screenshot({ path: `${directory}/cta-${index}-hover-${width}.png` });
          await page.mouse.down();
          await settleButton(link);
          const active = await buttonPaint(link);
          await link.screenshot({ path: `${directory}/cta-${index}-active-${width}.png` });
          await page.mouse.up();
          // Hero instances use Secondary M. Lower CTA overrides its default
          // to Accent 100; mobile uses Secondary M, desktop uses Primary L.
          // Source values come from direct Figma states, not browser output.
          const secondary = index === 0 || width === 390;
          const normalBackground = sourceColor(index === 0 ? "1:85" : "95:416");
          const expected = {
            normal: {
              background: normalBackground,
              color: sourceColor(index === 0 ? "1:85" : "95:416", true),
            },
            hover: {
              background: sourceColor(secondary ? "1:89" : "95:416"),
              color: sourceColor("1:89", true),
            },
            active: {
              background: sourceColor(secondary ? "1:93" : "95:420"),
              color: sourceColor("1:93", true),
            },
          };
          for (const [state, measured] of Object.entries({ normal, hover, active })) {
            check(
              colorMatches(measured.backgroundRgba, expected[state].background),
              `${label}: CTA ${index} ${state} background ${measured.background} не совпадает с Figma`,
            );
            check(
              colorMatches(measured.colorRgba, expected[state].color),
              `${label}: CTA ${index} ${state} text ${measured.color} не совпадает с Figma`,
            );
          }
          states.push({
            width,
            index,
            text: await link.innerText(),
            focus,
            normal,
            hover,
            active,
            expected,
          });
          await link.click();
          check(
            new URL(page.url()).pathname === `/events/${event.slug}/`,
            `${label}: CTA выполняет неожиданный переход`,
          );
        }
      }
    }
    await writeFile(`${directory}/geometry.json`, JSON.stringify(geometry, null, 2) + "\n");
    await writeFile(`${directory}/states.json`, JSON.stringify(states, null, 2) + "\n");
    results.push({ ...event, widths, directory });
  }
  await mkdir(summaryDirectory, { recursive: true });
  await writeFile(
    `${summaryDirectory}/verification.json`,
    JSON.stringify(
      {
        source: "RmpdAzpdydrCq3TrKyzoTD; desktop content authoritative on all widths",
        sourceRevision:
          "Figma update2: Overview group tag and University intro match existing code; Open mobile notices Frame 4243:1960 and agreed desktop-label delta checked",
        consent: {
          storageKey: "safu-cookie-consent-v1",
          value: "necessary",
          isolatedContext: true,
        },
        geometryPolicy:
          "Desktop hero is checked against direct Figma node properties with 1px tolerance; other recorded geometry is browser measurement. Visual comparison is separate.",
        results,
        errors,
        writes,
        failures,
      },
      null,
      2,
    ) + "\n",
  );
  assert.deepEqual(errors, [], "Ошибки браузера и загрузки ресурсов");
  assert.deepEqual(writes, [], "Статические страницы не отправляют данные");
  assert.deepEqual(failures, [], "Проверки страниц мероприятий");
  console.log(
    `Мероприятия: ${pages.length} страницы × ${widths.length} ширин; ресурсы, шрифты, CTA и фокус — OK`,
  );
} finally {
  await browser?.close();
  server.kill();
}
