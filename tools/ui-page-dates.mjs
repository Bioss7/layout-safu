import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// История относится к HTML страницы; время копирования файла не считается созданием.
export async function collectPageDates(root, pages) {
  const result = [];

  for (const page of pages) {
    const file = `${page.url.slice(1)}index.html`;
    let createdAt = null;
    let updatedAt = null;

    try {
      const { stdout } = await run("git", ["log", "--follow", "--format=%cI", "--", file], {
        cwd: root,
        windowsHide: true,
      });
      const dates = stdout.trim().split(/\r?\n/).filter(Boolean);

      createdAt = dates.at(-1) || null;
      updatedAt = dates[0] || null;

      const { stdout: changes } = await run("git", ["status", "--porcelain", "--", file], {
        cwd: root,
        windowsHide: true,
      });

      if (changes.trim()) {
        updatedAt = (await stat(resolve(root, file))).mtime.toISOString();
      }
    } catch {
      // Без Git подтверждённых исторических дат нет; каталог остаётся доступным.
    }

    result.push({ ...page, createdAt, updatedAt });
  }

  return result;
}
