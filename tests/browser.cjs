/* Optional full browser suite: see README. Uses a loopback-only static server. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'test-results');
const canonical = 'https://tm550120.github.io/mofuru-gym/index.html';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (error, bytes) => { if (error) { res.writeHead(404); return res.end(); } res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(bytes); });
});
(async () => {
  let browser;
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    fs.mkdirSync(output, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(base); await page.locator('.game').last().waitFor();
    assert.equal(await page.locator('.game:visible').count(), 8);
    assert.equal(await page.locator('[data-game="mofuru-gym"]').getAttribute('href'), canonical);
    await page.screenshot({ path: path.join(output, 'desktop.png'), fullPage: true });
    await page.getByRole('button', { name: 'パズル', exact: true }).click();
    assert.equal(await page.locator('.game:visible').count(), 2);
    await page.getByLabel('ゲームを検索', { exact: true }).fill('CPU');
    assert.equal(await page.locator('.game:visible').count(), 1);
    await page.locator('[data-game="kadotori"]').click();
    await page.waitForURL('**/games/kadotori/'); await page.goBack();
    assert.equal(await page.locator('.game:visible').count(), 1);
    assert.equal(await page.getByLabel('ゲームを検索', { exact: true }).inputValue(), 'CPU');
    await page.getByLabel('ゲームを検索', { exact: true }).fill('no match');
    assert.equal(await page.locator('#empty-state').isVisible(), true);
    assert.equal(await page.locator('#surprise').isDisabled(), true);
    await page.getByRole('button', { name: '絞り込みをリセット' }).click();
    assert.equal(await page.locator('.game:visible').count(), 8);
    await page.getByRole('button', { name: /おまかせで選ぶ/ }).click();
    assert.equal(await page.locator('.game.picked').count(), 1);
    assert.equal(await page.locator('.game.picked').evaluate(el => el === document.activeElement), true);
    // Poster cards: art leads (3:2) and is at least as tall as half the card.
    const poster = await page.locator('[data-game="hakobune"]').evaluate(el => { const c = el.querySelector('.cover').getBoundingClientRect(); return { ratio: c.width / c.height, share: c.height / el.getBoundingClientRect().height }; });
    assert.ok(Math.abs(poster.ratio - 1.5) < 0.02, `cover ratio ${poster.ratio}`); assert.ok(poster.share > 0.5, `cover share ${poster.share}`);
    // Shared game header on dice-dungeon: thin, in flow, and leads back to the shelf.
    await page.goto(base + '/games/dice-dungeon/');
    const bar = page.locator('.gs-bar'); assert.equal(await bar.count(), 1);
    assert.ok((await bar.boundingBox()).height <= 40);
    assert.equal(await page.locator('#app > header h1').evaluate(el => getComputedStyle(el).fontFamily.includes('DotGothic16')), true);
    await page.getByRole('link', { name: 'ゲーム棚へ戻る' }).click();
    await page.waitForURL(base + '/');
    // Every other in-flow game: one thin bar at the very top, nothing on top of it, back to the shelf.
    for (const id of ['hakobune', 'himitsu-no-hana', 'kadotori', 'ponpon-rhythm', 'trigger-tactics']) {
      await page.goto(base + `/games/${id}/`);
      const box = await page.locator('.gs-bar').boundingBox();
      assert.equal(box.y, 0, id); assert.equal(box.height, 36, id);
      assert.equal(await page.evaluate(() => [...Array(24)].every((_, i) => document.elementFromPoint(innerWidth * (i + .5) / 24, 18).closest('.gs-bar'))), true, `${id}: bar covered`);
      await page.getByRole('link', { name: 'ゲーム棚へ戻る' }).click(); await page.waitForURL(base + '/');
    }
    // ponpon-rhythm is a fixed-height stage: it must give up 36px instead of being pushed off screen.
    await page.goto(base + '/games/ponpon-rhythm/');
    assert.deepEqual(await page.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(), o = document.getElementById('startOv').getBoundingClientRect(); return [r.top, r.bottom === innerHeight, o.top, document.documentElement.scrollHeight === innerHeight]; }), [36, true, 36, true]);
    // gold-wing (full-screen 3D): the bar floats on title/menu only and is gone on other screens.
    // The game's own CDN module is stubbed out, so this drives the page's `hidden` flag directly.
    await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    await page.goto(base + '/games/gold-wing/', { waitUntil: 'domcontentloaded' });
    const float = page.locator('.gs-bar.gs-bar--float'); assert.equal(await float.count(), 1);
    assert.equal(await float.evaluate(el => getComputedStyle(el).position), 'fixed');
    assert.equal(await page.locator('#backlink').isVisible(), false);
    await page.evaluate(() => { document.getElementById('backlink').hidden = true; });
    assert.equal(await float.isVisible(), false);
    await page.evaluate(() => { document.getElementById('backlink').hidden = false; });
    // Still on the loading screen (the 3D engine never arrived): the bar sits above it.
    await float.getByRole('link', { name: 'ゲーム棚へ戻る' }).click(); await page.waitForURL(base + '/');
    await page.unroute('https://cdn.jsdelivr.net/**');
    await page.goto(base + '/?q=%EF%BC%A4%EF%BC%A9%EF%BC%A3%EF%BC%A5');
    assert.equal(await page.locator('.game:visible').count(), 1);
    await page.goto(base + '/');
    for (const width of [320, 375, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow at ${width}`);
      if (width === 390) await page.screenshot({ path: path.join(output, 'mobile.png'), fullPage: true });
    }
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.screenshot({ path: path.join(output, 'dark.png'), fullPage: true });
    assert.equal(await page.locator('.game').first().evaluate(el => getComputedStyle(el).transitionDuration), '0s');
    // Intercept canonical navigation: prove redirect behavior without relying on
    // external availability or joining a real game room during CI.
    await page.route('https://tm550120.github.io/mofuru-gym/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Canonical target</h1>' }));
    await page.goto(base + '/');
    await page.goto(base + '/games/mofuru-gym/?room=smoke#title');
    await page.waitForURL(canonical + '?room=smoke#title');
    await page.goBack(); assert.equal(page.url(), base + '/');
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const fallback = await noJs.newPage(); await fallback.goto(base + '/');
    assert.equal(await fallback.locator('noscript a').count(), 8);
    await fallback.goto(base + '/games/mofuru-gym/');
    assert.equal(await fallback.locator('#canonical-game').getAttribute('href'), canonical);
    assert.deepEqual(errors, []);
    console.log('Browser checks passed: search, filters, reset, keyboard focus, history, responsive widths, dark/reduced-motion, legacy redirect, no-JS fallback. Screenshots in test-results/.');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
