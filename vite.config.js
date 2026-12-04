import { resolve } from "node:path";
import { defineConfig } from "vite";
import { uiPreview } from "./tools/ui-preview.mjs";
import { formatOnSave } from "./tools/format-on-save.mjs";
import { stpTypograf } from "./tools/html-typograf.mjs";
import { pageAssets, restoreAssetTags, scriptInputs, assetFileName } from "./tools/page-assets.mjs";

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [pageAssets(), stpTypograf(), restoreAssetTags(), uiPreview(), formatOnSave()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        index: resolve("index.html"),
        about: resolve("about/index.html"),
        404: resolve("404/index.html"),
        "web-form": resolve("web-form/index.html"),
        programs: resolve("programs/index.html"),
        abiturient: resolve("abiturient/index.html"),
        students: resolve("students/index.html"),
        partners: resolve("partners/index.html"),
        stp: resolve("stp/index.html"),
        schoolchildren: resolve("schoolchildren/index.html"),
        "career-guidance": resolve("career-guidance/index.html"),
        "questions-and-answers": resolve("questions-and-answers/index.html"),
        science: resolve("science/index.html"),
        "science-events": resolve("science-events/index.html"),
        scientists: resolve("scientists/index.html"),
        "competition-lists": resolve("competition-lists/index.html"),
        publications: resolve("publications/index.html"),
        vacancies: resolve("vacancies/index.html"),
        "science-services": resolve("science-services/index.html"),
        "science-services-detail": resolve("science-services/detail/index.html"),
        "science-equipment-detail": resolve("science-equipment/detail/index.html"),
        "css-science-equipment-detail": resolve(
          "science-equipment/detail/assets/scss/science-equipment-detail.scss",
        ),
        "css-science-services-detail": resolve(
          "science-services/detail/assets/scss/science-services-detail.scss",
        ),
        events: resolve("events/index.html"),
        international: resolve("international/index.html"),
        "foreign-students": resolve("foreign-students/index.html"),
        "events-detail": resolve("events/detail/index.html"),
        "events-pro-safu-detail": resolve("events/pro-safu/detail/index.html"),
        "css-events-pro-safu-detail": resolve(
          "events/pro-safu/detail/assets/scss/events-pro-safu-detail.scss",
        ),
        "css-events-detail": resolve("events/detail/assets/scss/events-detail.scss"),
        ...Object.fromEntries(
          ["overview-tour", "university-day", "open-day", "pro-safu"].flatMap((page) => [
            [`events-${page}`, resolve(`events/${page}/index.html`)],
            [`css-events-${page}`, resolve(`events/${page}/assets/scss/events-${page}.scss`)],
          ]),
        ),
        "template-main": resolve("template-main/index.html"),
        "template-abiturient": resolve("template-abiturient/index.html"),
        "template-international": resolve("template-international/index.html"),
        "ui-catalog": resolve("ui/index.html"),
        "ui-statistics": resolve("ui/statistics/index.html"),
        "programs-detail": resolve("programs/detail/index.html"),
        "css-programs-detail": resolve("programs/assets/scss/programs-detail.scss"),
        "science-research-center": resolve("science/research-center/index.html"),
        "science-research-center-without-stats": resolve(
          "science/research-center/without-stats/index.html",
        ),
        "css-science-research-center": resolve(
          "science/research-center/assets/scss/science-research-center.scss",
        ),
        "css-common": resolve("assets/scss/common.scss"),
        ...Object.fromEntries(
          [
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
            "events",
            "international",
            "foreign-students",
            "template-main",
            "template-abiturient",
            "template-international",
          ].map((page) => [`css-${page}`, resolve(`${page}/assets/scss/${page}.scss`)]),
        ),
        ...scriptInputs(),
      },
      output: {
        entryFileNames: ({ name }) =>
          name.startsWith("ui-") ? "ui/assets/js/[name].js" : "[name].js",
        chunkFileNames: "ui/assets/js/[name].js",
        assetFileNames: assetFileName,
      },
    },
  },
});
