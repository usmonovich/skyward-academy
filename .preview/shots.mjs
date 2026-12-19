// Preview only: flies a few missions in Chrome (software WebGL) and saves screenshots.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const seed = JSON.parse(readFileSync('.preview/seed.json', 'utf8').trim().split('\n').pop());
const BASE = 'http://localhost:4173/';
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = [];
async function fly(id, w, h, waits, graphics = 'realistic', skip = false, pvOff = '') {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`${id} ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => log.push(`${id} pageerror: ${e.message}`));
  await page.goto(BASE + '#/');
  await page.waitForTimeout(1500);
  await page.evaluate(({ seed, graphics, skip, pvOff }) => {
    const r = JSON.parse(localStorage.getItem('skyward.v1') || 'null') || { active: 'pv', profiles: { pv: { id: 'pv', name: 'Preview', guest: true, created: Date.now(), xp: 0, lessons: {}, english: {}, settings: {} } } };
    const p = r.profiles[r.active]; p.english = p.english || {}; p.settings = p.settings || {};
    for (const l of seed.lessons) p.lessons[l] = { passed: true, best: 100, attempts: 1 };
    for (const e of seed.english) p.english[e] = { done: true, best: 100 };
    p.seenTutorial = true; p.settings.quality = 'high'; p.settings.graphics = graphics; p.settings.assisted = !!skip;
    if (skip) localStorage.setItem('pvSkip', skip); else localStorage.removeItem('pvSkip');
    if (pvOff) localStorage.setItem('pvOff', pvOff); else localStorage.removeItem('pvOff');
    localStorage.setItem('skyward.v1', JSON.stringify(r));
  }, { seed, graphics, skip, pvOff });
  await page.goto(BASE + '#/fly/' + id);
  await page.reload();
  await page.waitForTimeout(1500);
  await page.waitForSelector('.splash', { state: 'detached', timeout: 15000 }).catch(() => {});
  const dismiss = async () => { for (let k = 0; k < 3; k++) { const g = page.getByRole('button', { name: /Continue as guest/ }); if (await g.count()) { await g.first().click().catch(() => {}); await page.waitForTimeout(600); } } };
  await dismiss();
  await page.getByRole('button', { name: /Start mission/ }).first().click({ timeout: 15000 });
  await page.waitForTimeout(500); await dismiss();
  await page.waitForTimeout(3000);
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); let worst = 0; let lt = t0; function f() { const now = performance.now(); worst = Math.max(worst, now - lt); lt = now; n++; if (now - t0 < 4000) requestAnimationFrame(f); else r({ fps: +(n / ((now - t0) / 1000)).toFixed(2), worst: Math.round(worst) }); } requestAnimationFrame(f); }));
  log.push(`${id} ${graphics}${skip ? ' land' : ''} off=${pvOff} fps ${JSON.stringify(fps)}`);
  let i = 0;
  for (const ms of waits) { await page.waitForTimeout(ms); await page.screenshot({ timeout: 90000, path: `shots/${id}-${w}x${h}-${graphics}${skip ? '-' + skip : ''}-${i++}.png` }); }
  const glc = await page.evaluate(() => document.querySelectorAll('canvas').length);
  log.push(`${id} ${w}x${h}: ${glc} canvases`);
  await page.close();
}
const list = process.argv.slice(2).filter((a) => !a.startsWith('land:'));
const lands = process.argv.slice(2).filter((a) => a.startsWith('land:')).map((a) => a.slice(5));
async function hangar(n) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => log.push(`hangar pageerror: ${e.message}`));
  await page.goto(BASE + '#/'); await page.waitForTimeout(1500);
  await page.evaluate(({ seed }) => {
    const r = JSON.parse(localStorage.getItem('skyward.v1') || 'null') || { active: 'pv', profiles: { pv: { id: 'pv', name: 'Preview', guest: true, created: Date.now(), xp: 0, lessons: {}, english: {}, settings: {} } } };
    const p = r.profiles[r.active]; p.settings = p.settings || {}; p.seenTutorial = true; p.settings.quality = 'high';
    for (const l of seed.lessons) p.lessons[l] = { passed: true, best: 100, attempts: 1 };
    localStorage.setItem('skyward.v1', JSON.stringify(r));
  }, { seed });
  await page.goto(BASE + '#/fly'); await page.reload(); await page.waitForTimeout(2500);
  for (let k = 0; k < 3; k++) { const g = page.getByRole('button', { name: /Continue as guest/ }); if (await g.count()) { await g.first().click().catch(() => {}); await page.waitForTimeout(600); } }
  for (const i of [0, 2, 5]) {
    const b = page.getByRole('button', { name: /View in 3D/ }).nth(i);
    await b.scrollIntoViewIfNeeded().catch(() => {});
    await b.click({ timeout: 10000 }).catch((e) => log.push(`hangar click ${i}: ${e.message.slice(0, 80)}`));
    await page.waitForTimeout(2500);
    const cv = page.locator('canvas').first(); await cv.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(5000);
    await page.screenshot({ timeout: 90000, path: `shots/hangar-${i}.png` });
    const close = page.getByRole('button', { name: /Close 3D view/ }); if (await close.count()) { await close.first().click().catch(() => {}); await page.waitForTimeout(800); }
  }
  await page.close();
}
try { await hangar(3); } catch (e) { log.push(`hangar failed: ${e.message}`); }
for (const id of []) {
  try { await fly(id, 1280, 720, [2000]); } catch (e) { log.push(`${id} failed: ${e.message}`); }
}
try { }  catch (e) { log.push(`land failed: ${e.message}`); }
writeFileSync('shots/log.txt', log.join('\n'));
await browser.close();
