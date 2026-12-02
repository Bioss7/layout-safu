import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

// Проверка использует готовый preview; сборкой и сервером управляет координатор.
const base = process.env.CAREER_GUIDANCE_BASE_URL || "http://127.0.0.1:4173";
const output = new URL("../screenshots/career-guidance/audit/", import.meta.url);
const defaultWidths = [
  320, 389, 390, 391, 460, 575, 576, 577, 680, 767, 768, 769, 880, 991, 992, 993, 1100, 1199, 1200,
  1201, 1300, 1399, 1400, 1401, 1439, 1440, 1441, 1600, 1920,
];
const widths = process.env.CAREER_GUIDANCE_WIDTHS
  ? process.env.CAREER_GUIDANCE_WIDTHS.split(",").map(Number)
  : defaultWidths;
assert(
  widths.length && widths.every((width) => Number.isInteger(width) && width > 0),
  "Invalid CAREER_GUIDANCE_WIDTHS",
);
const report = { widths: [], frames: {}, failures: [], errors: [], assets: [] };
const fail = (width, id, property, expected, actual) =>
  report.failures.push({ width, id, property, expected, actual });
const flatten = (nodes) =>
  (Array.isArray(nodes) ? nodes : Object.values(nodes || {})).flatMap((node) => [
    node,
    ...flatten(node.children),
  ]);
const isSourceVisible = (node, nodes) => {
  if (node.visible === false) return false;
  const parent = nodes.find((candidate) => candidate.id === node.parentId);
  return !parent || isSourceVisible(parent, nodes);
};
const solidColor = (paint) => {
  const channels = [paint.color.r, paint.color.g, paint.color.b].map((value) =>
    Math.round(value * 255),
  );
  // CSSOM нормализует float32-прозрачность Figma при сериализации цвета.
  const alpha = Math.round((paint.opacity ?? 1) * 1e6) / 1e6;
  return alpha === 1 ? `rgb(${channels.join(", ")})` : `rgba(${channels.join(", ")}, ${alpha})`;
};
// Имена изолированных font-face проверены по _fonts.scss: они ссылаются
// на те же локальные Montserrat/HS_LunaObscura, что указаны в макете.
const fontAliases = { Montserrat: "Montserrat Career", HS_LunaObscura: "HS_LunaObscura Career" };
const expectedStyles = (node) => {
  const result = {};
  const fills = (node.fills || []).filter((paint) => paint.visible !== false);
  if (fills.length === 1 && fills[0].type === "SOLID")
    result[node.type === "TEXT" ? "color" : "background-color"] = solidColor(fills[0]);
  if (node.type === "TEXT") {
    if (node.fontName?.family) result["font-family"] = node.fontName.family;
    if (typeof node.fontWeight === "number") result["font-weight"] = String(node.fontWeight);
    if (typeof node.fontSize === "number") result["font-size"] = `${node.fontSize}px`;
    if (node.lineHeight?.unit === "PIXELS") result["line-height"] = `${node.lineHeight.value}px`;
    if (node.letterSpacing?.unit === "PIXELS")
      result["letter-spacing"] = `${node.letterSpacing.value}px`;
    if (node.letterSpacing?.unit === "PERCENT")
      result["letter-spacing"] = `${(node.letterSpacing.value * node.fontSize) / 100}px`;
  }
  if (typeof node.opacity === "number") result.opacity = String(node.opacity);
  return result;
};
const frames = {};
const tokens = JSON.parse(
  await readFile(
    new URL("../instructions/career-guidance-figma-colors.json", import.meta.url),
    "utf8",
  ),
);
const bindings = JSON.parse(
  await readFile(new URL("../career-guidance/figma/token-bindings.json", import.meta.url), "utf8"),
);
const assets = JSON.parse(
  await readFile(new URL("../career-guidance/figma/assets.json", import.meta.url), "utf8"),
).assets;
const buttonSource = JSON.parse(
  await readFile(
    new URL("../career-guidance/figma/button-states.json", import.meta.url),
    "utf8",
  ).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return readFile(
      new URL(
        "../screenshots/career-guidance/token-audit/figma-button-states.json",
        import.meta.url,
      ),
      "utf8",
    );
  }),
);
for (const asset of assets) {
  const file = await stat(new URL(`../${asset.file}`, import.meta.url));
  assert(file.size > 0, `Empty static asset: ${asset.file}`);
}
for (const width of [1920, 768, 390]) {
  const source = JSON.parse(
    await readFile(
      new URL(`../career-guidance/figma/nodes-${width}.json`, import.meta.url),
      "utf8",
    ),
  );
  frames[width] = source;
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || process.platform === "win32"
    ? {
        executablePath:
          process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
          "C:/Program Files/Google/Chrome/Application/chrome.exe",
      }
    : {}),
});
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`);
  });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${base}/career-guidance/`, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach((image) => {
        image.loading = "eager";
      });
      await Promise.all([
        document.fonts.ready,
        ...[...document.images].map((image) => image.decode().catch(() => {})),
      ]);
      window.scrollTo(0, 0);
    });
    const smoke = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      headings: document.querySelectorAll("main h1").length,
      brokenImages: [...document.images]
        .filter((image) => !image.naturalWidth)
        .map((image) => image.currentSrc),
      temporaryAssets: [...document.images]
        .filter((image) => /figma\.com\/api\/mcp\/asset/.test(image.currentSrc))
        .map((image) => image.currentSrc),
      fonts: [...document.fonts].map((font) => ({
        family: font.family,
        weight: font.weight,
        status: font.status,
      })),
    }));
    report.widths.push({ width, ...smoke });
    if (smoke.scrollWidth > width) fail(width, "document", "overflow", width, smoke.scrollWidth);
    if (smoke.headings !== 1) fail(width, "main", "h1 count", 1, smoke.headings);
    if (smoke.brokenImages.length) fail(width, "images", "loaded", [], smoke.brokenImages);
    if (smoke.temporaryAssets.length)
      fail(width, "images", "local paths", [], smoke.temporaryAssets);
    if (frames[width]) {
      const source = frames[width];
      const nodes = flatten(source.nodes);
      const frame = source.frame || source;
      const frameBox = frame.absoluteBoundingBox || frame.boundingBox;
      assert(frameBox, `Missing source frame bounding box at ${width}`);
      const actual = await page.locator(`main [data-figma-${width}]`).evaluateAll(
        (elements, width) =>
          elements.map((element) => {
            const rect = element.getBoundingClientRect(),
              css = getComputedStyle(element);
            const declarations = [];
            const readRules = (rules) => {
              for (const rule of rules) {
                if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches)
                  continue;
                if (rule.cssRules) readRules(rule.cssRules);
                if (!rule.selectorText || !rule.style) continue;
                let target = element;
                while (target) {
                  if (target.matches(rule.selectorText)) {
                    declarations.push(rule.style.cssText);
                    break;
                  }
                  target = target.parentElement;
                }
              }
            };
            for (const sheet of document.styleSheets) {
              try {
                readRules(sheet.cssRules);
              } catch {
                /* Внешние таблицы недоступны CSSOM. */
              }
            }
            return {
              id: element.getAttribute(`data-figma-${width}`),
              tag: element.tagName,
              declarations,
              pseudoFills: ["::before", "::after"].map((pseudo) => {
                const layer = getComputedStyle(element, pseudo);
                return { pseudo, content: layer.content, background: layer.backgroundColor };
              }),
              visible: !!element.getClientRects().length && css.visibility !== "hidden",
              rect: {
                x: rect.x + scrollX,
                y: rect.y + scrollY,
                width: rect.width,
                height: rect.height,
              },
              css: Object.fromEntries(
                [
                  "color",
                  "background-color",
                  "border-top-color",
                  "opacity",
                  "font-family",
                  "font-weight",
                  "font-size",
                  "line-height",
                  "letter-spacing",
                  "padding-top",
                  "padding-right",
                  "padding-bottom",
                  "padding-left",
                  "gap",
                  "border-top-left-radius",
                  "border-top-right-radius",
                  "border-bottom-left-radius",
                  "border-bottom-right-radius",
                ].map((key) => [key, css.getPropertyValue(key)]),
              ),
              text: (element.innerText ?? element.textContent).trim().replace(/\s+/g, " "),
              image:
                element instanceof HTMLImageElement
                  ? {
                      src: element.currentSrc,
                      width: element.naturalWidth,
                      height: element.naturalHeight,
                    }
                  : null,
            };
          }),
        width,
      );
      // Общая оболочка не редактируется; сдвиг якоря фиксируем отдельно,
      // затем сравниваем все внутренние координаты без накопления высот.
      const anchorIds = { 1920: "100:1521", 768: "100:1694", 390: "100:1921" };
      const anchorNode = nodes.find((node) => node.id === anchorIds[width]);
      const anchorElement = actual.find((element) => element.id === anchorIds[width]);
      assert(anchorNode && anchorElement, `Missing breadcrumbs anchor at ${width}`);
      const anchorBox = anchorNode.absoluteBoundingBox || anchorNode.boundingBox;
      const shellOffsetY = anchorElement.rect.y - (anchorBox.y - frameBox.y);
      const assetCallsites = await page.locator("main, main *").evaluateAll(
        (elements, width) =>
          elements.flatMap((element) => {
            const rect = element.getBoundingClientRect();
            if (
              !element.getClientRects().length ||
              getComputedStyle(element).visibility === "hidden"
            )
              return [];
            const calls = [];
            const slotId = element
              .closest(`[data-figma-${width}]`)
              ?.getAttribute(`data-figma-${width}`);
            if (element instanceof HTMLImageElement)
              calls.push({
                url: element.currentSrc,
                slotId,
                kind: "img",
                rect: { x: rect.x, y: rect.y + scrollY, width: rect.width, height: rect.height },
              });
            for (const pseudo of [null, "::before", "::after"]) {
              const css = getComputedStyle(element, pseudo);
              if (pseudo && ["none", "normal"].includes(css.content)) continue;
              for (const match of css.backgroundImage.matchAll(/url\(["']?([^"')]+)["']?\)/g))
                calls.push({
                  url: match[1],
                  slotId,
                  kind: pseudo || "background",
                  host: element.className,
                  rect: { x: rect.x, y: rect.y + scrollY, width: rect.width, height: rect.height },
                  geometry: {
                    top: css.top,
                    left: css.left,
                    right: css.right,
                    bottom: css.bottom,
                    width: css.width,
                    height: css.height,
                    transform: css.transform,
                  },
                });
            }
            return calls;
          }),
        width,
      );
      const coveredAssetIds = new Set();
      for (const asset of assets) {
        const sourceSlots = (asset.nodesByFrame?.[width] || []).filter((slot) => {
          const node = nodes.find((entry) => entry.id === slot.nodeId);
          return node && isSourceVisible(node, nodes);
        });
        if (!sourceSlots.length) continue;
        const callsites = assetCallsites.filter(
          (call) => new URL(call.url, base).pathname === `/${asset.file}`,
        );
        if (!callsites.length)
          fail(
            width,
            sourceSlots.map((slot) => slot.nodeId).join(","),
            "asset callsite",
            asset.file,
            "Not rendered",
          );
        else
          for (const slot of sourceSlots) {
            if (!callsites.some((call) => call.slotId === slot.nodeId))
              fail(
                width,
                slot.nodeId,
                "asset slot identity",
                asset.file,
                callsites.map((call) => call.slotId),
              );
            else coveredAssetIds.add(slot.nodeId);
          }
        report.assets.push({ width, file: asset.file, sourceSlots, callsites });
      }
      const coveredByAsset = (node) =>
        coveredAssetIds.has(node.id) ||
        actual.some((element) => element.tag === "IMG" && element.id === node.id) ||
        (node.parentId &&
          nodes.some((parent) => parent.id === node.parentId && coveredByAsset(parent)));
      const coverage = [];
      for (const element of actual.filter((entry) => entry.visible)) {
        const node = nodes.find((candidate) => candidate.id === element.id);
        if (!node) {
          fail(width, element.id, "source node", "present", "missing");
          continue;
        }
        const box = node.absoluteBoundingBox || node.boundingBox;
        if (!isSourceVisible(node, nodes)) {
          fail(width, node.id, "visibility", false, true);
          continue;
        }
        assert(box, `Missing source bounding box for ${element.id}`);
        const expected = {
          x: box.x - frameBox.x,
          y: box.y - frameBox.y + shellOffsetY,
          width: box.width,
          height: box.height,
        };
        for (const key of ["x", "y", "width", "height"])
          if (Math.abs(element.rect[key] - expected[key]) > 1)
            fail(width, node.id, key, expected[key], element.rect[key]);
        const css = expectedStyles(node);
        if (node.name === "img.career-hero__center-logo") {
          const overlay = node.fills.find(
            (paint) => paint.type === "SOLID" && paint.visible !== false,
          );
          const overlayColor = solidColor(overlay);
          if (
            element.css["background-color"] !== overlayColor &&
            !element.pseudoFills.some(
              (layer) =>
                !["none", "normal"].includes(layer.content) && layer.background === overlayColor,
            )
          )
            fail(width, node.id, "image overlay", overlayColor, element.pseudoFills);
        }
        // Рисунок экспортированных SVG проверяется по manifest и снимку, а не
        // посредством background-color HTML-обёртки.
        if (["IMG", "SVG"].includes(element.tag) || coveredAssetIds.has(node.id))
          delete css["background-color"];
        for (const [property, value] of Object.entries(css)) {
          const current = element.css[property];
          const equal =
            property === "font-family"
              ? [value, fontAliases[value]].includes(
                  current.split(",")[0].replace(/["']/g, "").trim(),
                )
              : (property === "letter-spacing" && current === "normal" && value === "0px") ||
                current === value ||
                (property === "opacity" && Math.abs(Number(current) - Number(value)) < 1e-6) ||
                (/px$/.test(value) && Math.abs(parseFloat(current) - parseFloat(value)) < 0.05);
          if (!equal) fail(width, node.id, property, value, current);
        }
        if (node.type === "TEXT" && node.characters?.trim().replace(/\s+/g, " ") !== element.text)
          fail(width, node.id, "text", node.characters?.trim().replace(/\s+/g, " "), element.text);
        const paint = (node.fills || []).find(
          (entry) => entry.visible !== false && entry.type === "SOLID",
        );
        const variableId = paint?.boundVariables?.color?.id;
        const token = variableId
          ? tokens.variables.find((entry) => entry.id === variableId)
          : tokens.paintStyles.find((entry) => entry.id === node.fillStyleId);
        const numericProperties = {
          paddingLeft: "padding-left",
          paddingRight: "padding-right",
          paddingTop: "padding-top",
          paddingBottom: "padding-bottom",
          itemSpacing: "gap",
          topLeftRadius: "border-top-left-radius",
          topRightRadius: "border-top-right-radius",
          bottomLeftRadius: "border-bottom-left-radius",
          bottomRightRadius: "border-bottom-right-radius",
        };
        for (const [sourceProperty, cssProperty] of Object.entries(numericProperties)) {
          const alias = node.boundVariables?.[sourceProperty];
          if (!alias?.id) continue;
          const numericToken = bindings.variables.find((entry) => entry.id === alias.id);
          if (!numericToken) {
            fail(
              width,
              node.id,
              `binding ${sourceProperty}`,
              alias.id,
              "Missing variable inventory",
            );
            continue;
          }
          if (
            !element.declarations.some((declaration) =>
              declaration.includes(`var(${numericToken.cssName}`),
            )
          )
            fail(
              width,
              node.id,
              `token ${sourceProperty}`,
              numericToken.cssName,
              "No matching var()",
            );
          const expectedNumber =
            node[sourceProperty] ??
            (sourceProperty.endsWith("Radius") ? node.cornerRadius : undefined);
          if (
            typeof expectedNumber === "number" &&
            (!Number.isFinite(parseFloat(element.css[cssProperty])) ||
              Math.abs(parseFloat(element.css[cssProperty]) - expectedNumber) > 0.05)
          )
            fail(width, node.id, cssProperty, expectedNumber, element.css[cssProperty]);
        }
        const textStyle = bindings.textStyles.find((entry) => entry.id === node.textStyleId);
        if (textStyle && node.type === "TEXT")
          for (const suffix of ["font-size", "line-height", "letter-spacing", "font-weight"])
            if (
              !element.declarations.some((declaration) =>
                declaration.includes(`var(${textStyle.cssPrefix}-${suffix}`),
              )
            )
              fail(
                width,
                node.id,
                `style token ${suffix}`,
                `${textStyle.cssPrefix}-${suffix}`,
                "No matching var()",
              );
        if (token && !["IMG", "SVG"].includes(element.tag) && !coveredAssetIds.has(node.id)) {
          if (
            !element.declarations.some((declaration) =>
              declaration.includes(`var(${token.cssName}`),
            )
          )
            fail(
              width,
              node.id,
              "CSS token binding",
              token.cssName,
              "No matching var() in applicable declarations",
            );
        }
        if (
          node.type === "TEXT" &&
          !smoke.fonts.some(
            (font) =>
              font.family.replace(/["']/g, "") ===
                element.css["font-family"].split(",")[0].replace(/["']/g, "").trim() &&
              font.status === "loaded" &&
              (font.weight === String(node.fontWeight) ||
                (/^\d+ \d+$/.test(font.weight) &&
                  Number(font.weight.split(" ")[0]) <= node.fontWeight &&
                  Number(font.weight.split(" ")[1]) >= node.fontWeight)),
          )
        )
          fail(
            width,
            node.id,
            "loaded font",
            `${node.fontName?.family} ${node.fontWeight}`,
            smoke.fonts,
          );
        coverage.push({
          id: node.id,
          name: node.name,
          expected,
          expectedCSS: css,
          bindings: node.boundVariables,
          textStyleId: node.textStyleId,
          fillStyleId: node.fillStyleId,
          token: token
            ? { name: token.name, cssName: token.cssName, source: token.cssNameSource }
            : null,
          actual: element,
        });
      }
      report.frames[width] = {
        sourceNodes: nodes.length,
        checkedNodes: coverage.length,
        shellOffsetY,
        unmapped: nodes
          .filter(
            (node) =>
              isSourceVisible(node, nodes) &&
              !actual.some((element) => element.id === node.id) &&
              !coveredByAsset(node),
          )
          .map((node) => ({ id: node.id, name: node.name, type: node.type })),
        coverage,
      };
      if (!coverage.length) fail(width, "main", "mapped source nodes", ">0", 0);
      for (const node of report.frames[width].unmapped)
        fail(
          width,
          node.id,
          "visible source node coverage",
          "DOM or verified asset callsite",
          node.name,
        );
      await page.screenshot({
        path: fileURLToPath(new URL(`${width}-loaded.png`, output)),
        fullPage: true,
      });
      await page.keyboard.press("Tab");
      const links = page.locator("main a, main button");
      const controls = [];
      for (let index = 0; index < (await links.count()); index++) {
        const link = links.nth(index);
        if (!(await link.isVisible())) continue;
        await link.focus();
        const control = await link.evaluate((element) => {
          const css = getComputedStyle(element);
          return {
            text: element.textContent.trim(),
            href: element.getAttribute("href"),
            focusVisible: element.matches(":focus-visible"),
            outline: css.outlineStyle,
            outlineWidth: css.outlineWidth,
            shadow: css.boxShadow,
          };
        });
        controls.push(control);
        if (!control.focusVisible || (control.outline === "none" && control.shadow === "none"))
          fail(width, control.text, "keyboard focus", "visible", control);
      }
      report.frames[width].controls = controls;
      report.frames[width].buttonStates = [];
      for (const selector of [".event-card__button", ".event-card--featured .event-card__button"]) {
        const button = page.locator(selector).first();
        const readState = () =>
          button.evaluate((element) => ({
            background: getComputedStyle(element).backgroundColor,
            color: getComputedStyle(element).color,
          }));
        await page.mouse.move(0, 0);
        const normal = await readState();
        await button.hover();
        const hover = await readState();
        await page.mouse.down();
        const pressed = await readState();
        // Завершаем нажатие вне ссылки, чтобы не открывать переходы.
        await page.mouse.move(0, 0);
        await page.mouse.up();
        report.frames[width].buttonStates.push({ selector, normal, hover, pressed });
        for (const [name, actualState, sourceState] of [
          ["normal", normal, "Default"],
          ["hover", hover, "Hover"],
          ["pressed", pressed, "Pressed"],
        ]) {
          const expectedState = buttonSource.states.find((state) =>
            state.name.includes(`State=${sourceState},`),
          );
          assert(expectedState, `Missing Figma button state: ${sourceState}`);
          const text = expectedState.children.find((child) => child.type === "TEXT");
          const expected = {
            background: solidColor(expectedState.fills.find((fill) => fill.visible !== false)),
            color: solidColor(text.fills.find((fill) => fill.visible !== false)),
          };
          for (const key of ["background", "color"])
            if (actualState[key] !== expected[key])
              fail(
                width,
                expectedState.id,
                `${selector} ${name} ${key}`,
                expected[key],
                actualState[key],
              );
        }
      }
    }
  }
  assert.deepEqual(report.errors, [], "Runtime or asset failures");
  assert.equal(
    report.failures.length,
    0,
    `${report.failures.length} mismatches; full details: screenshots/career-guidance/audit/check-report.json\n${JSON.stringify(report.failures.slice(0, 15), null, 2)}`,
  );
  console.log(
    `Career guidance: ${widths.length} widths and three source frames checked; inspect coverage and comparison images before claiming full fidelity.`,
  );
} finally {
  await writeFile(new URL("check-report.json", output), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
