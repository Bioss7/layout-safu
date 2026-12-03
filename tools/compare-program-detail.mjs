import sharp from "sharp";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const output = new URL("screenshots/programs-detail/", root);
const cache = new URL("programs/detail/figma/", root);
const read = async (url) => JSON.parse(await readFile(url, "utf8"));
const metrics = (await read(new URL("metrics.json", output))).metrics;
const geometry = await read(new URL("section-geometry.json", cache));
const sourceFrames = { 1920: "16:1898", 768: "16:3264", 390: "16:2780" };
const sections = {
  "Навигация по разделам": "program-nav",
  "Условия поступления": "admission",
  "Вступительные испытания и баллы": "scores",
  "О программе": "about",
  "Преимущества обучения": "benefits",
  "Практика и трудоустройство": "practice",
  "Преподаватели программы": "teachers",
  "Полезные материалы": "materials",
  "Похожие программы": "related",
  "Контакты и нижняя часть": "contacts",
};
const report = [];

// Помещает эталон слева, браузер справа, сохраняя исходные пропорции без подгонки высот.
async function sideBySide(left, right, width, name) {
  const first = await sharp(left).resize({ width }).png().toBuffer();
  const second = await sharp(right).resize({ width }).png().toBuffer();
  const a = await sharp(first).metadata();
  const b = await sharp(second).metadata();
  await sharp({
    create: {
      width: width * 2,
      height: Math.max(a.height, b.height),
      channels: 3,
      background: "#ffffff",
    },
  })
    .composite([
      { input: first, left: 0, top: 0 },
      { input: second, left: width, top: 0 },
    ])
    .png()
    .toFile(fileURLToPath(new URL(name, output)));
}

await mkdir(output, { recursive: true });
for (const width of [1920, 768, 390]) {
  const actual = metrics.find((item) => item.width === width);
  const reference = new URL(`reference-${width}.png`, cache);
  const screenshot = new URL(`page-${width}.png`, output);
  await sideBySide(
    fileURLToPath(reference),
    fileURLToPath(screenshot),
    Math.min(width, 768),
    `comparison-${width}.png`,
  );
  const sourceRoot = geometry.find((node) => node.id === sourceFrames[width]);
  const sourceSections =
    width === 1920
      ? geometry
          .find((node) => node.id === "16:1957")
          .children.map((node) => ({ ...node, y: node.y + 1554 }))
      : sourceRoot.children;
  if (width === 1920)
    sourceSections.push(
      sourceRoot.children.find((node) => node.id === "16:2444"),
      sourceRoot.children.find((node) => node.id === "16:1950"),
    );
  const firstFrame = sourceRoot.children.find((node) => node.name === "Первый экран");
  const facts = Object.entries(actual.sections).find(
    ([className]) => className === "program-facts",
  )[1];
  const referenceHero = await sharp(fileURLToPath(reference))
    .extract({ left: 0, top: 0, width, height: Math.round(firstFrame.height) })
    .png()
    .toBuffer();
  const actualHero = await sharp(fileURLToPath(screenshot))
    .extract({ left: 0, top: 0, width, height: Math.round(facts.y + facts.height) })
    .png()
    .toBuffer();
  await sideBySide(referenceHero, actualHero, Math.min(width, 960), `hero-${width}.png`);
  for (const node of sourceSections) {
    const name = sections[node.name];
    if (!name) continue;
    const found = Object.entries(actual.sections).find(([className]) =>
      className.includes(`section--${name}`),
    );
    if (!found) continue;
    let box = found[1];
    if (name === "program-nav") {
      const verticalPadding = width === 1920 ? 28 : 0;
      box = {
        ...actual.navigation,
        y: actual.navigation.y - verticalPadding,
        height: actual.navigation.height + verticalPadding * 2,
        padding: "0px",
      };
    }
    const padding = Number(box.padding.split(" ").at(2)?.replace("px", "") || 0);
    const actualHeight = name === "contacts" ? box.height : box.height - padding;
    let expectedHeight = node.height;
    if (name === "contacts") expectedHeight = width === 1920 ? 290 : width === 390 ? 744 : 696;
    const left = await sharp(fileURLToPath(reference))
      .extract({ left: 0, top: Math.round(node.y), width, height: Math.round(expectedHeight) })
      .png()
      .toBuffer();
    const right = await sharp(fileURLToPath(screenshot))
      .extract({ left: 0, top: Math.round(box.y), width, height: Math.round(actualHeight) })
      .png()
      .toBuffer();
    await sideBySide(left, right, Math.min(width, 960), `${name}-${width}.png`);
    report.push({
      width,
      section: name,
      sourceNode: node.id,
      expected: { y: node.y, height: expectedHeight },
      actual: { y: box.y, height: actualHeight },
      delta: { y: box.y - node.y, height: actualHeight - expectedHeight },
    });
  }
}
await writeFile(new URL("comparison-metrics.json", output), JSON.stringify(report, null, 2) + "\n");
console.log(`Подготовлено сравнений секций: ${report.length}; эталон слева, браузер справа.`);
