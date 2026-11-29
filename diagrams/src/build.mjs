// Usage: node build.mjs [name ...]
// Writes ../<name>.svg and ../<name>.png for every spec in ./specs (or only the named ones),
// then checks each rendered diagram for overlapping or clipped text.
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..');
const only = process.argv.slice(2);

const specs = readdirSync(join(HERE, 'specs'))
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => f.replace(/\.mjs$/, ''))
  .filter((name) => only.length === 0 || only.includes(name));

const browser = await chromium.launch({ channel: 'chrome' });
let problems = 0;

for (const name of specs) {
  const mod = await import(pathToFileURL(join(HERE, 'specs', `${name}.mjs`)).href);
  const d = mod.default();
  const svgPath = join(OUT, `${name}.svg`);
  writeFileSync(svgPath, d.toString());

  const page = await browser.newPage({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(svgPath).href);
  // Embedded artwork must be decoded before the screenshot, or the PNG varies between runs.
  await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map((i) => (i.decode ? i.decode().catch(() => {}) : null))));
  const issues = await page.evaluate(() => {
    const out = [];
    const W = document.documentElement.viewBox.baseVal.width;
    const H = document.documentElement.viewBox.baseVal.height;
    const texts = [...document.querySelectorAll('text')]
      .map((t) => ({ t, s: t.textContent, b: t.getBBox(), cls: t.getAttribute('class') }))
      .filter((x) => x.s.trim());
    const hit = (a, b, pad = 0) =>
      a.x < b.x + b.width - pad && a.x + a.width - pad > b.x && a.y < b.y + b.height - pad && a.y + a.height - pad > b.y;
    for (const a of texts) {
      if (a.b.x < 4 || a.b.y < 2 || a.b.x + a.b.width > W - 4 || a.b.y + a.b.height > H - 2) out.push(`off canvas: "${a.s}"`);
    }
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++)
        if (hit(texts[i].b, texts[j].b, 1.5)) out.push(`text overlap: "${texts[i].s}" × "${texts[j].s}"`);
    // Text must not straddle a group border.
    for (const r of document.querySelectorAll('rect[data-box]')) {
      const b = r.getBBox();
      for (const a of texts) {
        const inside = a.b.x >= b.x && a.b.x + a.b.width <= b.x + b.width && a.b.y >= b.y && a.b.y + a.b.height <= b.y + b.height;
        const outside = !hit(a.b, b);
        if (!inside && !outside) out.push(`crosses a border: "${a.s}"`);
      }
    }
    // Arrows must not run through text (their own caption sits beside them, not on them).
    for (const p of document.querySelectorAll('polyline[data-arrow]')) {
      const pts = [...p.points].map((q) => [q.x, q.y]);
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const seg = { x: Math.min(x1, x2) - 0.5, y: Math.min(y1, y2) - 0.5, width: Math.abs(x2 - x1) + 1, height: Math.abs(y2 - y1) + 1 };
        const straight = x1 === x2 || y1 === y2;
        for (const a of texts) {
          if (a.cls === 'step') continue;
          if (straight && hit(seg, a.b, 1)) out.push(`arrow through text: "${a.s}"`);
        }
      }
    }
    // Text on a phone screen must stay inside the screen and clear of stop artwork.
    const screens = [...document.querySelectorAll('rect[data-phone]')].map((r) => r.getBBox());
    const images = [...document.querySelectorAll('image')].map((i) => i.getBBox());
    for (const a of texts.filter((x) => x.cls === 'ui')) {
      const scr = screens.find((b) => a.b.x >= b.x - 10 && a.b.x <= b.x + b.width && a.b.y >= b.y && a.b.y <= b.y + b.height);
      if (scr && a.b.x + a.b.width > scr.x + scr.width + 1) out.push(`runs off the phone: "${a.s}"`);
      for (const im of images) if (hit(a.b, im, 1)) out.push(`text under artwork: "${a.s}"`);
    }
    return [...new Set(out)];
  });
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  await page.close();
  problems += issues.length;
  console.log(`${issues.length ? '✗' : '✓'} ${name}  ${d.width}×${d.height}`);
  for (const i of issues) console.log(`    ${i}`);
}

await browser.close();
if (problems) {
  console.log(`\n${problems} layout problem(s).`);
  process.exitCode = 1;
}
