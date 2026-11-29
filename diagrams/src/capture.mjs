// Usage: node capture.mjs [name ...]
// Screenshots of the live demo for the UI proposals (MD-0009 to MD-0012).
// Build the demo first (`cd ../../demo && pnpm build`); this serves demo/build and drives Chrome.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..");
const BUILD = join(HERE, "..", "..", "demo", "build");
const BASE = "/mini-dice-evol/";
const only = process.argv.slice(2);

if (!existsSync(join(BUILD, "index.html"))) {
  console.error("demo/build is missing: run `pnpm build` in demo/ first.");
  process.exit(1);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
  let file = join(BUILD, path.startsWith(BASE) ? path.slice(BASE.length) : path);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(BUILD, "index.html");
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const origin = `http://127.0.0.1:${server.address().port}${BASE}`;

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu"] });

/** Opens a page with per-device settings preset, as a returning player would have them. */
async function open(route, { width = 1280, height = 820, settings = {}, lang = "en", currency = null, mobile = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === "ko" ? "ko-KR" : "en-US",
  });
  await ctx.addInitScript(
    ([s, l, c]) => {
      localStorage.setItem("md-settings", JSON.stringify(s));
      localStorage.setItem("md-lang", l);
      if (c) localStorage.setItem("md-currency", c);
      else localStorage.removeItem("md-currency");
    },
    [{ effect: "quickDrop", latency: 60, faces: null, debug: false, reducedMotion: false, tier: 2, ...settings }, lang, currency],
  );
  const page = await ctx.newPage();
  await page.goto(origin + "#" + route);
  await page.waitForTimeout(900);
  return { page, ctx };
}

async function throwDice(page, wait = 2600) {
  await page.locator('[role="button"][tabindex="0"]').first().focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(wait);
}

const shots = {
  // MD-0009: the game screen at three sizes, after a few throws.
  async "screen-phone"() {
    const { page, ctx } = await open("/game", { width: 390, height: 844, mobile: true, settings: { faces: [6, 4] } });
    await throwDice(page);
    await page.screenshot({ path: join(OUT, "screen-phone.png") });
    await ctx.close();
  },
  async "screen-tablet"() {
    const { page, ctx } = await open("/game", { width: 834, height: 1112, settings: { faces: [3, 4] } });
    await throwDice(page);
    await throwDice(page);
    await page.screenshot({ path: join(OUT, "screen-tablet.png") });
    await ctx.close();
  },
  async "screen-desktop"() {
    const { page, ctx } = await open("/game", { width: 1280, height: 820, settings: { faces: [5, 5] } });
    await throwDice(page);
    await page.screenshot({ path: join(OUT, "screen-desktop.png") });
    await ctx.close();
  },
  async "screen-settings"() {
    const { page, ctx } = await open("/game", { width: 390, height: 844, mobile: true });
    await page.getByRole("button", { name: "Settings" }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, "screen-settings.png") });
    await ctx.close();
  },
  // MD-0010: frozen frames of each effect, the slow-reply loop, Under the Feed on the real screen.
  async "throw-frames"() {
    const sets = {
      cupSlam: "0,150,300,700,1060,1260,1560",
      spoonCatapult: "0,120,250,360,640,1200,1700",
      runeCircle: "0,200,450,760,1000,1300",
      // Under the Feed and Dice Council are captured on the real screen instead (below).
      quickDrop: "0,150,400,700,950,1200",
    };
    for (const [effect, ts] of Object.entries(sets)) {
      const { page, ctx } = await open(`/frames?effect=${effect}&ts=${ts}&faces=4,5&reply=60`, { width: 1640, height: 340 });
      await page.waitForTimeout(1500);
      const name = "throw-" + effect.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
      await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });
      await ctx.close();
    }
  },
  async "throw-slow-reply"() {
    const { page, ctx } = await open("/frames?effect=cupSlam&ts=300,1000,1800,4300,8100,9000&faces=2,6&reply=8000", { width: 1460, height: 340 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, "throw-slow-reply.png"), fullPage: true });
    await ctx.close();
  },
  async "throw-under-the-feed"() {
    const { page, ctx } = await open("/game", { width: 1280, height: 820, settings: { effect: "quickDrop", faces: [2, 2] } });
    await throwDice(page);
    await throwDice(page);
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("md-settings"));
      localStorage.setItem("md-settings", JSON.stringify({ ...s, effect: "underTheFeed", latency: 4000 }));
    });
    await page.reload();
    await page.waitForTimeout(900);
    await throwDice(page, 1700);
    await page.screenshot({ path: join(OUT, "throw-under-the-feed.png") });
    await ctx.close();
  },
  async "throw-council"() {
    const { page, ctx } = await open("/dice", { width: 1280, height: 900, settings: { effect: "diceCouncil", latency: 1500, faces: [3, 3] } });
    await throwDice(page, 1300);
    await page.locator('[role="button"][tabindex="0"]').first().screenshot({ path: join(OUT, "throw-council.png") });
    await ctx.close();
  },
  async "throw-picker"() {
    const { page, ctx } = await open("/dice", { width: 1280, height: 1000 });
    await page.locator("aside").first().screenshot({ path: join(OUT, "throw-picker.png") });
    await ctx.close();
  },
  async "throw-t0"() {
    const { page, ctx } = await open("/dice", { width: 900, height: 700, settings: { tier: 0, latency: 1500 } });
    await throwDice(page, 700);
    await page.locator('[role="button"][tabindex="0"]').first().screenshot({ path: join(OUT, "throw-t0.png") });
    await ctx.close();
  },
  // MD-0011
  async "states"() {
    const { page, ctx } = await open("/states", { width: 1100, height: 900 });
    await page.waitForTimeout(3200);
    await page.screenshot({ path: join(OUT, "states.png"), fullPage: true });
    await ctx.close();
  },
  async "states-bubble"() {
    const { page, ctx } = await open("/states", { width: 1100, height: 520 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(OUT, "states-bubble.png") });
    await ctx.close();
  },
  // MD-0012
  async "i18n-en"() {
    const { page, ctx } = await open("/i18n", { width: 1200, height: 1200, lang: "en", currency: "USD" });
    await page.screenshot({ path: join(OUT, "i18n-en.png") });
    await ctx.close();
  },
  async "i18n-ko"() {
    const { page, ctx } = await open("/i18n", { width: 1200, height: 1200, lang: "ko", currency: "KRW" });
    await page.screenshot({ path: join(OUT, "i18n-ko.png") });
    await ctx.close();
  },
};

for (const [name, fn] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  await fn();
  console.log(`✓ ${name}`);
}
await browser.close();
server.close();
