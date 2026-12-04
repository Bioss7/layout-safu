import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { renderResearchCenterPreview } from "../science/research-center/render-preview.mjs";

const root = resolve(import.meta.dirname, "..");
const owners = [
  "",
  "main",
  "about",
  "404",
  "web-form",
  "programs",
  "abiturient",
  "students",
  "partners",
  "stp",
  "schoolchildren",
  "career-guidance",
  "questions-and-answers",
  "science",
  "science-events",
  "scientists",
  "competition-lists",
  "publications",
  "vacancies",
  "science-services",
  "science-services/detail",
  "science-equipment/detail",
  "events",
  "international",
  "foreign-students",
  "events/detail",
  "events/overview-tour",
  "events/university-day",
  "events/open-day",
  "events/pro-safu",
  "events/pro-safu/detail",
  "template-main",
  "template-abiturient",
  "template-international",
  "science/research-center",
];
const posix = (path) => path.replaceAll("\\", "/");
const local = (path) => posix(relative(root, path));
const stylesheetOwners = Object.fromEntries(
  owners.filter(Boolean).map((owner) => [owner.replaceAll("/", "-"), owner]),
);

export function renderSharedHtml(html, overlay = false, schoolchildren = false, science = false) {
  const shared = html.replace(/<!-- safu:(header|footer) -->/g, (_, block) =>
    readFileSync(resolve(root, "assets/html", `${block}.html`), "utf8")
      .replaceAll(
        "{{headerModifier}}",
        `${overlay ? " header--overlay" : ""}${schoolchildren ? " header--schoolchildren" : ""}${science ? " header--science" : ""}`,
      )
      .replaceAll("{{footerModifier}}", science ? " footer--science" : ""),
  );
  // Самостоятельная оболочка будущего отдельного шаблона Битрикс.
  return shared.replace(/<!-- foreign-students:(header|footer) -->/g, (_, block) =>
    readFileSync(resolve(root, "foreign-students/assets/html", `${block}.html`), "utf8"),
  );
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

export function scriptInputs() {
  return Object.fromEntries(
    owners
      .concat("programs/detail")
      .flatMap((owner) => {
        const directory = resolve(root, owner, "assets/js");
        return existsSync(directory) ? files(directory) : [];
      })
      .filter((file) => file.endsWith(".js"))
      .map((file) => [local(file).slice(0, -3), file]),
  );
}

export function assetFileName({ names = [], originalFileNames = [] }) {
  const name = names[0] || "";
  if (name.endsWith(".css")) {
    const stem = name.slice(0, -4).replace(/^css-/, "");
    if (stem === "programs-detail") return "programs/assets/css/programs-detail.css";
    if (stem === "common") return "assets/css/common.css";
    if (stylesheetOwners[stem]) return `${stylesheetOwners[stem]}/assets/css/${stem}.css`;
    if (/^(?:ui|pages)/.test(stem)) return "ui/assets/[name][extname]";
    throw new Error(`Unknown stylesheet owner: ${name}`);
  }
  const source = originalFileNames
    .map(posix)
    .map((file) => (file.startsWith(posix(root) + "/") ? file.slice(posix(root).length + 1) : file))
    .find((file) =>
      /^(?:(?:main|about|404|web-form|programs|abiturient|students|partners|stp|schoolchildren|career-guidance|questions-and-answers|events(?:\/(?:detail|overview-tour|university-day|open-day|pro-safu(?:\/detail)?))?|international|foreign-students|science(?:\/research-center)?|scientists|competition-lists|publications|vacancies|science-events|science-services(?:\/detail)?|science-equipment\/detail|template-main|template-abiturient|template-international)\/)?assets\/(?:img|fonts|vendor)\//.test(
        file,
      ),
    );
  if (source) return source;
  if (originalFileNames.some((file) => posix(file).startsWith("ui/")))
    return "ui/assets/[name][extname]";
  throw new Error(`Unknown asset owner: ${originalFileNames.join(", ")} (${name})`);
}

export function pageAssets() {
  let building = false;
  return {
    name: "safu-page-assets",
    configResolved(config) {
      building = config.command === "build";
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, context) {
        const pageDirectory = dirname(context.filename);
        const overlay =
          posix(context.filename) === posix(resolve(root, "index.html")) ||
          /[\\/](?:abiturient|students|partners|stp|schoolchildren|career-guidance)[\\/]index\.html$/.test(
            context.filename,
          );
        const schoolchildren = /[\\/](?:schoolchildren|career-guidance)[\\/]index\.html$/.test(
          context.filename,
        );
        const science = posix(context.filename) === posix(resolve(root, "science/index.html"));
        html = renderSharedHtml(html, overlay, schoolchildren, science);
        if (!local(context.filename).startsWith("ui/") && !html.includes("js-back-to-top")) {
          const button = readFileSync(resolve(root, "assets/html/back-to-top.html"), "utf8");
          html = html.replace(/<\/body>/i, `${button}\n</body>`);
        }
        if (
          !local(context.filename).startsWith("ui/") &&
          !html.includes('class="cookie-banner js-cookie-banner"')
        ) {
          const banner = readFileSync(resolve(root, "assets/html/cookie-banner.html"), "utf8");
          html = html.replace(/<\/body>/i, `${banner}\n</body>`);
        }
        html = html.replace(/<!-- safu:research-center(-without-stats)? -->/g, (_, withoutStats) =>
          renderResearchCenterPreview(!withoutStats),
        );
        // Относительные ссылки работают и в dev, и после размещения dist в подкаталоге.
        html = html
          .replace(
            /(\b(?:src|href|poster)=")(\/(?!\/)[^"]*\/assets\/[^"?#]+)([^"]*")/g,
            (_, before, url, after) => {
              let path = posix(relative(pageDirectory, resolve(root, "." + url)));
              if (!path.startsWith(".")) path = "./" + path;
              return before + path + after;
            },
          )
          .replace(/(\b(?:src|href)=")\/assets\/([^"?#]+)([^"]*")/g, (_, before, url, after) => {
            let path = posix(relative(pageDirectory, resolve(root, "assets", url)));
            if (!path.startsWith(".")) path = "./" + path;
            return before + path + after;
          });
        if (!building) return html;
        // Сохраняем пути изображений научных страниц при объединении одинаковых ресурсов Vite.
        if (
          /[\\/](?:scientists|publications|vacancies|science|science-events|science-services(?:[\\/]detail)?|science-equipment[\\/]detail)[\\/]index\.html$/.test(
            context.filename,
          )
        ) {
          html = html.replace(
            /<(?:img|source)\b[^>]*>/g,
            (tag) => `<!-- safu-built:${Buffer.from(tag).toString("base64")} -->`,
          );
        }
        // CSS собирается отдельными входами, чтобы Vite не смешивал общий и страничный код.
        return html.replace(
          /<link\b[^>]*href="[^"]*\/assets\/(?:scss\/[^"/]+\.scss|vendor\/[^"/]+\.css)"[^>]*>|<script\b[^>]*src="[^"]*\/assets\/(?:js|vendor)\/[^"?]+\.js"[^>]*><\/script>/g,
          (tag) => {
            const output = tag.replace(/\/scss\/([^/".]+)\.scss/, "/css/$1.css");
            return `<!-- safu-built:${Buffer.from(output).toString("base64")} -->`;
          },
        );
      },
    },
    configureServer(server) {
      server.watcher.add(resolve(root, "assets/html"));
      server.watcher.add(resolve(root, "foreign-students/assets/html"));
      server.watcher.on("change", (file) => {
        if (
          local(file).startsWith("assets/html/") ||
          local(file).startsWith("foreign-students/assets/html/")
        )
          server.ws.send({ type: "full-reload" });
      });
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const outputs = new Set(Object.keys(bundle));
        // Rollup объединяет одинаковый CSS, но классический HTML сохраняет путь каждой страницы.
        for (const asset of Object.values(bundle)) {
          if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) continue;
          for (const name of asset.names || []) {
            const owner = name.replace(/^css-/, "").replace(/\.css$/, "");
            if (!stylesheetOwners[owner]) continue;
            const alias = `${stylesheetOwners[owner]}/assets/css/${owner}.css`;
            if (outputs.has(alias)) continue;
            this.emitFile({ type: "asset", fileName: alias, source: asset.source });
            outputs.add(alias);
          }
        }
        // Копируем также файлы, выбираемые динамически из JS и data-атрибутов.
        for (const owner of owners) {
          for (const file of files(resolve(root, owner, "assets"))) {
            const name = local(file);
            if (!/\/assets\/(?:img|fonts|vendor)\//.test("/" + name)) continue;
            this.emitFile({ type: "asset", fileName: name, source: readFileSync(file) });
            outputs.add(name);
          }
        }
        this.emitFile({
          type: "asset",
          fileName: "layout-assets.json",
          source: JSON.stringify([...outputs].sort(), null, 2) + "\n",
        });
      },
    },
  };
}

export function restoreAssetTags() {
  return {
    name: "safu-classic-assets",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        return html.replace(/<!-- safu-built:([A-Za-z0-9+/=]+) -->/g, (_, encoded) =>
          Buffer.from(encoded, "base64").toString("utf8"),
        );
      },
    },
  };
}
