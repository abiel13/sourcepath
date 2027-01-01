import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "services/retrieval/src/sourcepath_retrieval/retrieval/eval.md");
const destination = resolve(root, "docs/demo-recording/hybrid-eval-table.png");
const markdown = await readFile(source, "utf8");
const excerpt = markdown
  .split(/## Semantic Search vs Hybrid Search\r?\n/)[1]
  ?.split("## What changed")[0];
if (!excerpt) throw new Error("The eval.md comparison section is missing.");
const tables = excerpt
  .trim()
  .split(/\n\s*\n/)
  .map((block) =>
    block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("|") && !/^\|[-:|\s]+\|$/.test(line))
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim()),
      ),
  );
if (tables.length !== 2 || tables.some((table) => table.length < 2))
  throw new Error("Unexpected eval.md table shape.");
const escape = (value) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const render = (rows) =>
  `<table><thead><tr>${rows[0].map((cell) => `<th>${escape(cell)}</th>`).join("")}</tr></thead><tbody>${rows
    .slice(1)
    .map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.SOURCEPATH_CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 720 },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<html><head><style>
    *{box-sizing:border-box}body{margin:0;padding:60px 66px;background:#151923;color:#edf0f8;font-family:Inter,Arial,sans-serif}
    .eyebrow{color:#aa99ff;font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}h1{font-size:38px;letter-spacing:-.04em;margin:15px 0 8px}
    p{color:#aab4ca;margin:0 0 38px;font-size:17px}table{width:100%;border-collapse:collapse;background:#202638;border:1px solid #3c4357;border-radius:12px;overflow:hidden;margin:0 0 28px}
    th,td{padding:18px 22px;text-align:left;border-bottom:1px solid #3c4357;font-size:18px}th{color:#c6bbff;background:#292d45}tr:last-child td{border-bottom:0}
    td:nth-child(2),td:nth-child(3),th:nth-child(2),th:nth-child(3){text-align:center}td:nth-child(3){color:#c6f0d7;font-weight:700}
    footer{color:#8994a9;font-size:14px;margin-top:24px}
  </style></head><body><div class="eyebrow">Sourcepath / retrieval evaluation</div><h1>Semantic → hybrid search</h1><p>Exact excerpt from eval.md · December 28, 2026</p>${tables.map(render).join("")}<footer>Two evaluation cases · test file still ranks first</footer></body></html>`);
  await page.screenshot({ path: destination });
} finally {
  await browser.close();
}
console.log(destination);
