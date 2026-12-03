import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { pageAssets } from "./page-assets.mjs";

const root = resolve(import.meta.dirname, "..");
const transform = pageAssets().transformIndexHtml.handler;

test("Публичные страницы получают один общий cookie-баннер и относительный скрипт", () => {
  const pages = JSON.parse(readFileSync(resolve(root, "ui/data/pages.json"), "utf8"));
  for (const page of pages) {
    const filename = resolve(root, "." + page.url, "index.html");
    const source = readFileSync(filename, "utf8");
    const html = transform(source, { filename });
    assert.equal((html.match(/class="cookie-banner js-cookie-banner"/g) || []).length, 1, page.id);
    assert.equal(
      (html.match(/src="[^\"]*assets\/js\/cookie-banner.js"/g) || []).length,
      1,
      page.id,
    );
    assert.ok(!html.includes('src="/assets/js/cookie-banner.js"'), page.id);
    assert.equal(
      (transform(html, { filename }).match(/class="cookie-banner js-cookie-banner"/g) || []).length,
      1,
      page.id,
    );
  }
});

test("Служебные страницы /ui/ не получают баннер", () => {
  const filename = resolve(root, "ui/index.html");
  const html = transform(readFileSync(filename, "utf8"), { filename });
  assert.ok(!html.includes("js-cookie-banner"));
  assert.ok(!html.includes("assets/js/cookie-banner.js"));
});
