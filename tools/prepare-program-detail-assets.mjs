import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { readFile, mkdir, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const cache = new URL("programs/detail/figma/", root);
const assets = new URL("programs/assets/img/detail/", root);
const read = async (name) => JSON.parse(await readFile(new URL(name, cache), "utf8"));
const fills = await read("fills.json");
const special = await read("page-and-button-properties.json");
const contacts = await read("contact-fills.json");
const sources = new Map();
for (const [hash, path] of [
  ["39ee9bb933dbbae6cbffbc1b46f808d6281e6668", "benefits/background.png"],
  ["672edf79edb5996af12a866340b60aa8b156e596", "scores/texture.png"],
]) {
  const bytes = await readFile(new URL(path, assets));
  sources.set(hash, { bytes, metadata: await sharp(bytes).metadata() });
}
const requested = new Set(process.argv.slice(2));
const records = requested.size ? await read("background-exports.json") : [];

// Воспроизводит матрицу CROP Figma: нормализованные координаты блока → координаты изображения.
async function renderFill(node, name) {
  const width = Math.round(node.width);
  const height = Math.round(node.height);
  const layers = [];

  for (const fill of node.fills) {
    if (fill.visible === false) continue;

    if (fill.type === "SOLID") {
      const { r, g, b } = fill.color;
      layers.push(
        `<rect width="100%" height="100%" fill="rgb(${r * 255},${g * 255},${b * 255})" opacity="${fill.opacity}"/>`,
      );
    } else if (fill.type === "IMAGE") {
      const image = sources.get(fill.imageHash);
      if (!image) throw new Error(`Нет исходного изображения для заливки ${fill.imageHash}`);
      const { bytes: source, metadata } = image;
      const [[a, b, c], [d, e, f]] = fill.imageTransform;
      const determinant = a * e - b * d;
      const matrix = [
        (width * e) / determinant / metadata.width,
        (-height * d) / determinant / metadata.width,
        (-width * b) / determinant / metadata.height,
        (height * a) / determinant / metadata.height,
        (width * (b * f - e * c)) / determinant,
        (height * (d * c - a * f)) / determinant,
      ];
      layers.push(
        `<image width="${metadata.width}" height="${metadata.height}" transform="matrix(${matrix.join(" ")})" opacity="${fill.opacity}" href="data:image/png;base64,${source.toString("base64")}"/>`,
      );
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${layers.join("")}</svg>`;
  await mkdir(new URL("backgrounds/", assets), { recursive: true });
  let pipeline = sharp(Buffer.from(svg));
  if (node.relativeTransform?.[0][0] === -1) pipeline = pipeline.flop();
  await pipeline
    .webp({ lossless: true })
    .toFile(fileURLToPath(new URL(`backgrounds/${name}.webp`, assets)));
  const record = {
    nodeId: node.id,
    name,
    width,
    height,
    imageHashes: node.fills.filter((fill) => fill.type === "IMAGE").map((fill) => fill.imageHash),
    method:
      "Figma normalized imageTransform, inverted for SVG rasterization; original fill order and opacity",
  };
  const previous = records.findIndex((item) => item.name === name);
  if (previous >= 0) records[previous] = record;
  else records.push(record);
}

for (const [id, name] of [
  ["16:1898", "page-1920"],
  ["16:2780", "page-390"],
  ["16:3264", "page-768"],
  ["16:2131", "benefits-1920"],
  ["16:3022", "benefits-390"],
  ["16:3507", "benefits-768"],
  ["16:2065", "exams-1920"],
  ["16:2069", "scores-1920"],
  ["16:2941", "exams-390"],
  ["16:2944", "scores-390"],
  ["16:3426", "exams-768"],
  ["16:3429", "scores-768"],
  ["16:2445", "contacts-1920"],
  ["16:3228", "contacts-390"],
  ["16:3809", "contacts-768"],
]) {
  if (requested.size && !requested.has(name)) continue;
  const node = [...contacts, ...special, ...fills].find((item) => item.id === id);
  // Настольные испытания содержат исходную текстуру под полупрозрачным цветным слоем.
  if (["16:2065", "16:2069"].includes(id))
    node.fills = [
      ...fills.find((item) => item.id === (id === "16:2065" ? "16:2064" : "16:2068")).fills,
      ...node.fills,
    ];
  await renderFill(node, name);
}

await writeFile(new URL("background-exports.json", cache), JSON.stringify(records, null, 2) + "\n");
console.log(`Подготовлено фоновых ресурсов: ${records.length}`);
