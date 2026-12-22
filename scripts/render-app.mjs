// Every picture in the README, taken from the built app in headless Chromium: node scripts/render-app.mjs [name...]
// Needs Playwright, which is not a dependency: npm i --no-save playwright && npx playwright install chromium
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Install Playwright first: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}
const OUT = 'docs/snapshots',
  DESK = { width: 1440, height: 900 },
  PHONE = { width: 412, height: 915 },
  SQUARE = { width: 1400, height: 940 }; // for the model alone
const TRIPOD = { mountMode: 1, mountBase: 2, elevation: 35 };
// name: {size, start: a preset, set: settings, then: what to click, only: 'model' for the 3D view without the page}
const SHOTS = {
  hero: { size: SQUARE, start: 'specter', only: 'model' },
  app: { size: DESK, start: 'specter', then: ['#tab-feed'] },
  mount: { size: DESK, start: 'specter', then: ['#tab-mount', '[data-look=side]'] },
  plates: { size: DESK, start: 'specter', then: ['#tab-printing'] },
  phone: { size: PHONE, start: 'specter', then: ['#tab-mount'], touch: true },
  exploded: { size: SQUARE, start: 'specter', then: ['[data-view=exploded]'], only: 'model' },
  rear: { size: SQUARE, start: 'specter', then: ['[data-look=rear]'], only: 'model' },
  collector: { size: SQUARE, start: 'dish', set: { feedMode: 3, seamJoint: 1, ...TRIPOD }, only: 'model' },
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
    file = path.join('dist', name);
  if (!file.startsWith('dist') || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch();
fs.mkdirSync(OUT, { recursive: true });
const asked = process.argv.slice(2);
try {
  for (const [name, shot] of Object.entries(SHOTS)) {
    if (asked.length && !asked.includes(name)) continue;
    const context = await browser.newContext({
        viewport: shot.size,
        deviceScaleFactor: 2,
        hasTouch: Boolean(shot.touch),
        isMobile: Boolean(shot.touch),
      }),
      page = await context.newPage();
    const settle = async () => {
      await page.waitForTimeout(700);
      await page.waitForFunction(
        () =>
          document.body.dataset.ready &&
          !document.querySelector('.stage').hasAttribute('aria-busy') &&
          !document.getElementById('export-all').disabled,
        null,
        { timeout: 120000 },
      );
    };
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await settle();
    await page.selectOption('#start', 'preset/' + shot.start);
    await settle();
    for (const [id, value] of Object.entries(shot.set ?? {})) {
      await page.evaluate(
        ([id, value]) => {
          const node = document.getElementById(id);
          node.value = String(value);
          node.dispatchEvent(new Event('input', { bubbles: true }));
        },
        [id, value],
      );
      await settle();
    }
    for (const selector of shot.then ?? []) await page.click(selector);
    if (shot.only) {
      // the model alone: the 3D view over the whole window, without its labels
      await page.addStyleTag({
        content:
          'body>*:not(.stage),.stage>*:not(.view),.view>*:not(canvas){display:none!important}body{grid-template:"stage" 1fr/1fr!important}.stage{padding:0!important}',
      });
      await page.waitForTimeout(300);
      await page.evaluate(() => document.getElementById('home').click());
      for (const selector of (shot.then ?? []).filter((s) => s.startsWith('[data-look')))
        await page.evaluate((s) => document.querySelector(s).click(), selector);
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    await context.close();
    console.log(`${OUT}/${name}.png`);
  }
} finally {
  await browser.close();
  server.close();
}
