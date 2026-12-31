// Design-system checks: no raw hex outside :root, only approved sizes/weights/radii,
// computed contrast, 44px tap floor, and no sideways scroll at 360px in EN and KM.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { startDev } from "./dev.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const files = [
  "source/app/globals.css",
  "source/pilot/app/buyer/buyer.css",
  "source/pilot/app/pilot/pilot.css",
];
const allowedSizes = new Set([
  "var(--text-xs)",
  "var(--text-sm)",
  "var(--text-md)",
  "var(--text-lg)",
  "var(--text-xl)",
  "var(--text-2xl)",
  "inherit",
]);
const allowedWeights = new Set([
  "var(--weight-regular)",
  "var(--weight-medium)",
  "var(--weight-semibold)",
]);
const allowedRadii = new Set(["var(--radius-sm)", "var(--radius-md)", "50%", "0"]);

const errs = [];
for (const rel of files) {
  const raw = fs.readFileSync(path.join(root, rel), "utf8");
  const css = raw
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/:root\s*\{[\s\S]*?\}/g, "")
    .replace(/@font-face\s*\{[\s\S]*?\}/g, "");
  for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g))
    errs.push(`${rel}: raw hex ${m[0]}`);
  for (const m of css.matchAll(/font-size\s*:\s*([^;}\n]+)/g)) {
    const v = m[1].trim();
    if (!allowedSizes.has(v)) errs.push(`${rel}: unapproved font-size ${v}`);
  }
  for (const m of css.matchAll(/font-weight\s*:\s*([^;}\n]+)/g)) {
    const v = m[1].trim();
    if (!allowedWeights.has(v)) errs.push(`${rel}: unapproved font-weight ${v}`);
  }
  for (const m of css.matchAll(/border-radius\s*:\s*([^;}\n]+)/g)) {
    const v = m[1].trim();
    if (!allowedRadii.has(v)) errs.push(`${rel}: unapproved border-radius ${v}`);
  }
}

const executablePath = [
  process.env.CHROME_PATH,
  "/opt/pw-browsers/chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && fs.existsSync(p));
if (!executablePath) throw Error("Install Chrome or set CHROME_PATH.");

const parseRgb = (str) => {
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
};
const lum = ({ r, g, b }) =>
  [r, g, b]
    .map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    })
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const { origin, close } = await startDev();
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  for (const route of ["/?lang=en", "/?lang=km", "/pilot"]) {
    await page.goto(origin + route, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const out = await page.evaluate(() => {
      const effectiveBg = (el) => {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          const bg = getComputedStyle(cur).backgroundColor;
          if (bg && !bg.endsWith(", 0)") && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent")
            return bg;
          cur = cur.parentElement;
        }
        return "rgb(255, 255, 255)";
      };
      const vis = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
      };
      const overflow = document.documentElement.scrollWidth > innerWidth;
      const small = [...document.querySelectorAll("button, a")]
        .filter((el) => vis(el) && !el.closest("p, li, .contact-links, footer") && !el.classList.contains("skip"))
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.tagName}:${el.textContent?.trim().slice(0, 24) || ""}(${Math.round(el.getBoundingClientRect().height)}px)`);
      const samples = [...document.querySelectorAll("body, h1, h2, p, button, summary, .registration, em")]
        .filter(vis)
        .slice(0, 60)
        .map((el) => {
          const s = getComputedStyle(el);
          return {
            tag: el.tagName,
            txt: el.textContent?.trim().slice(0, 24) || "",
            fg: s.color,
            bg: effectiveBg(el),
            large: parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700),
          };
        });
      const controls = [...document.querySelectorAll("input:not([type=hidden]):not([type=file]), textarea, select, .option")]
        .filter(vis)
        .map((el) => ({
          tag: el.tagName,
          br: getComputedStyle(el).borderTopColor,
          bg: effectiveBg(el),
        }));
      return { overflow, small, samples, controls };
    });
    if (out.overflow) errs.push(`${route}: horizontal overflow at 360px`);
    if (out.small.length) errs.push(`${route}: tap targets <44px: ${out.small.join(", ")}`);
    for (const s of out.samples) {
      const fg = parseRgb(s.fg);
      const bg = parseRgb(s.bg);
      if (!fg || !bg || fg.a < 1) continue;
      const min = s.large ? 3.0 : 4.5;
      const r = ratio(fg, bg);
      if (r < min) errs.push(`${route}: contrast ${r.toFixed(2)}:1 < ${min}:1 on ${s.tag} "${s.txt}"`);
    }
    for (const c of out.controls) {
      const br = parseRgb(c.br);
      const bg = parseRgb(c.bg);
      if (!br || !bg || br.a < 1) continue;
      const r = ratio(br, bg);
      if (r < 3.0) errs.push(`${route}: border contrast ${r.toFixed(2)}:1 < 3:1 on ${c.tag}`);
    }
  }
} finally {
  await browser.close();
  await close();
}

if (errs.length) {
  console.error(errs.join("\n"));
  process.exit(1);
}
console.log("PASS: tokens, sizes, weights, radii, contrast, 44px tap floor, and 360px EN/KM/desk layout");
