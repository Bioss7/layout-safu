import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = new URL("../", import.meta.url);
const cache = new URL("programs/detail/figma/variants/", root);
const assets = new URL("programs/assets/img/detail/hero/variants/", root);
const read = async (name) => JSON.parse(await readFile(new URL(name, cache), "utf8"));
const manifest = await read("variants.json");
const sourceRecords = await read("source-images.json");
const sources = new Map();

for (const record of sourceRecords) {
  const path = record.existing ? new URL(record.existing, root) : new URL(record.localFile, assets);
  const bytes = await readFile(path);
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height) throw new Error(`Повреждён исходник ${record.hash}`);
  sources.set(record.hash, { bytes, width: metadata.width, height: metadata.height });
}

// Воспроизводит FILL через cover, а CROP — обратной нормализованной матрицей Figma.
function renderImage(fill, width, height) {
  const image = sources.get(fill.imageHash);
  if (!image) throw new Error(`Нет исходника ${fill.imageHash}`);
  const href = `data:image/png;base64,${image.bytes.toString("base64")}`;

  if (fill.scaleMode === "FILL") {
    const scale = Math.max(width / image.width, height / image.height);
    const renderedWidth = image.width * scale;
    const renderedHeight = image.height * scale;
    return `<image x="${(width - renderedWidth) / 2}" y="${(height - renderedHeight) / 2}" width="${renderedWidth}" height="${renderedHeight}" opacity="${fill.opacity}" href="${href}"/>`;
  }

  if (fill.scaleMode !== "CROP") throw new Error(`Неподдерживаемая заливка ${fill.scaleMode}`);

  const [[a, b, c], [d, e, f]] = fill.imageTransform;
  const determinant = a * e - b * d;
  if (Math.abs(determinant) < 1e-12) throw new Error(`Вырожденная матрица ${fill.imageHash}`);
  const matrix = [
    (width * e) / determinant / image.width,
    (-height * d) / determinant / image.width,
    (-width * b) / determinant / image.height,
    (height * a) / determinant / image.height,
    (width * (b * f - e * c)) / determinant,
    (height * (d * c - a * f)) / determinant,
  ];
  return `<image width="${image.width}" height="${image.height}" transform="matrix(${matrix.join(" ")})" opacity="${fill.opacity}" href="${href}"/>`;
}

await mkdir(assets, { recursive: true });
const exports = [];

for (const variant of manifest.variants) {
  for (const size of ["desktop", "tablet", "mobile"]) {
    const frame = variant[size];
    const properties = await read(frame.properties);
    const fillNode = size === "desktop" ? properties : properties.children[0];
    const layers = [];

    for (const fill of fillNode.fills) {
      if (fill.visible === false) continue;
      if (fill.blendMode !== "NORMAL")
        throw new Error(`Неподдерживаемый blendMode ${fill.blendMode}`);

      if (fill.type === "IMAGE") layers.push(renderImage(fill, frame.width, frame.height));
      else if (fill.type === "SOLID") {
        const { r, g, b } = fill.color;
        layers.push(
          `<rect width="100%" height="100%" fill="rgb(${r * 255},${g * 255},${b * 255})" opacity="${fill.opacity}"/>`,
        );
      } else throw new Error(`Неподдерживаемый тип заливки ${fill.type}`);
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}">${layers.join("")}</svg>`;
    const filename = `${variant.id}-${frame.width}.webp`;
    await sharp(Buffer.from(svg))
      .webp({ lossless: true })
      .toFile(fileURLToPath(new URL(filename, assets)));
    exports.push({
      id: variant.id,
      nodeId: fillNode.id,
      width: frame.width,
      height: frame.height,
      filename,
      fills: fillNode.fills,
      method:
        "FILL cover; CROP inverted normalized matrix; original paint order, opacity and alpha",
    });
  }
}

await writeFile(new URL("background-exports.json", cache), JSON.stringify(exports, null, 2) + "\n");
console.log(`Подготовлено фоновых ресурсов: ${exports.length}`);
