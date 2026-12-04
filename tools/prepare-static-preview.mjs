import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const { values, positionals } = parseArgs({
  options: { page: { type: "string", multiple: true } },
  allowPositionals: true,
});
const output = resolve(positionals[0] || resolve(root, "../.cache/static-preview"));
const cache = resolve(root, "../.cache");
const prefix = "/layout-preview";
const supportedPages = [
  "programs",
  "programs/detail",
  "publications",
  "web-form",
  "partners",
  "competition-lists",
  "vacancies",
];
const pages = values.page ?? supportedPages;

if (positionals.length > 1 || pages.some((page) => !supportedPages.includes(page)))
  throw new Error("Неизвестная страница или лишний аргумент статического предпросмотра.");

if (!output.startsWith(cache + sep))
  throw new Error("Пакет должен находиться внутри .cache проекта.");

const assets = JSON.parse(await readFile(resolve(dist, "layout-assets.json"), "utf8"));
const selected = assets.filter(
  (name) => name.startsWith("assets/") || pages.some((page) => name.startsWith(page + "/assets/")),
);
const versions = {};

// Vite может объединять одинаковые изображения под адресом другой страницы.
function collectDependencies(text, base) {
  const values = [];

  for (const match of text.matchAll(
    /\b(?:src|href|poster|srcset|data-image|data-image-mobile|data-image-success|data-image-error)="([^"]+)"/g,
  )) {
    values.push(...match[1].split(",").map((candidate) => candidate.trim().split(/\s+/)[0]));
  }

  for (const match of text.matchAll(/url\(\s*["']?([^\s"')]+)/g)) values.push(match[1]);

  for (const value of values) {
    const url = new URL(value, base);

    if (url.origin !== "https://preview.invalid") continue;

    const name = decodeURIComponent(url.pathname.slice(1));

    if (assets.includes(name) && !selected.includes(name)) selected.push(name);
  }
}

for (const page of pages) {
  collectDependencies(
    await readFile(resolve(dist, page, "index.html"), "utf8"),
    `https://preview.invalid/${page}/`,
  );
}

for (let index = 0; index < selected.length; index += 1) {
  const name = selected[index];

  if (name.endsWith(".css")) {
    collectDependencies(
      await readFile(resolve(dist, name), "utf8"),
      "https://preview.invalid/" + name,
    );
  }
}

// Изолированные ресурсы сохраняют исходную структуру и относительные зависимости CSS.
for (const name of selected) {
  const content = await readFile(resolve(dist, name));
  const target = resolve(output, "layout-preview", name);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(resolve(dist, name), target);

  if (/\.(css|js)$/.test(name)) {
    versions[name] = createHash("sha256").update(content).digest("hex").slice(0, 12);
  }
}

// Перенаправляет ресурсы и переходы между опубликованными статическими страницами.
function rewrite(value, page) {
  if (!value || /^(?:#|data:|mailto:|tel:)/i.test(value)) return value;

  const url = new URL(value, `https://preview.invalid/${page}/`);

  if (url.origin !== "https://preview.invalid") return value;

  const name = decodeURIComponent(url.pathname.slice(1));
  const asset = selected.includes(name);
  const route = pages.some((entry) => name === entry + "/" || name === entry + "/index.html");

  if (!asset && !route) return value;

  if (asset && versions[name]) url.searchParams.set("v", versions[name]);

  return prefix + url.pathname + url.search + url.hash;
}

// HTML публикуется отдельно от PHP-страниц и не подключает локальные API.
for (const page of pages) {
  let html = await readFile(resolve(dist, page, "index.html"), "utf8");
  html = html.replace(
    /\b(src|href|poster|srcset|data-image|data-image-mobile|data-image-success|data-image-error)="([^"]+)"/g,
    (attribute, name, value) => {
      if (name !== "srcset") return `${name}="${rewrite(value, page)}"`;

      if (/\bdata:/i.test(value)) return attribute;

      return `${name}="${value
        .split(",")
        .map((candidate) => candidate.replace(/\S+/, (url) => rewrite(url, page)))
        .join(",")}"`;
    },
  );

  if (html.includes("/__ui/")) throw new Error("Локальный API в публичном HTML: " + page);

  const target = resolve(output, "layout-preview", page, "index.html");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html);
}

console.log(
  JSON.stringify({
    pages: pages.map((page) => prefix + "/" + page + "/"),
    assets: selected.length,
    output,
  }),
);
