// Contrast scan (axe-core "color-contrast") of every page and the windows, light and dark, Korean and Vietnamese.
// Also checks behaviour that moved with the new frame: the theme switch (and that the choice is kept after reload),
// the menu toggle, the language switch, the factory switch, observer mode for a non-admin, and log-out.
// usage: SHOT_EMAIL=… SHOT_PASSWORD=… [OBSERVER_EMAIL=…] node contrast-scan.mjs
// needs playwright-core and axe-core (see ../README.md). Adapted from mro_inventory's docs/restyle/tools.
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const BASE = process.env.BASE_URL ?? 'http://localhost:5188';
// the test logins of the local throwaway database (never real accounts)
const EMAIL = process.env.SHOT_EMAIL;
const PASSWORD = process.env.SHOT_PASSWORD;
const OBSERVER_EMAIL = process.env.OBSERVER_EMAIL ?? 'user.alv@example.com'; // a non-admin of factory ALV (seed.sql)
if (!EMAIL || !PASSWORD) throw new Error('set SHOT_EMAIL and SHOT_PASSWORD (the local test login)');
const EXE = process.env.CHROME_EXE ?? `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1228/chrome-win64/chrome.exe`;
const PAGES = ['/', '/inventory', '/parts', '/inbound', '/outbound', '/suppliers', '/users', '/analytics'];

const settle = async (page) => {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.ant-spin-spinning, .ant-skeleton'), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
};
const spaGo = async (page, path) => {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await settle(page);
};
const signIn = async (page, email) => {
  await page.fill('input[autocomplete="email"]', email);
  await page.fill('input[autocomplete="current-password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`);
  await settle(page);
};
const windowOpen = (page) => page.locator('.ant-modal-title:visible, .ant-modal-confirm-title:visible').first().waitFor({ state: 'visible', timeout: 8000 });
const closeWindow = async (page) => {
  await page.keyboard.press('Escape');
  await page.locator('.ant-modal-title:visible, .ant-modal-confirm-title:visible').first().waitFor({ state: 'hidden', timeout: 8000 });
};

const lines = [];
let violations = 0;
let states = 0;
let passTotal = 0;
let incompleteTotal = 0;
async function scan(page, label) {
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['color-contrast'] });
    return {
      passes: r.passes.reduce((n, p) => n + p.nodes.length, 0),
      incomplete: r.incomplete.reduce((n, p) => n + p.nodes.length, 0),
      bad: r.violations.flatMap((v) => v.nodes.map((n) => ({
        target: n.target.join(' '),
        html: n.html.slice(0, 110),
        d: n.any[0]?.data,
      }))),
    };
  });
  states += 1;
  passTotal += res.passes;
  incompleteTotal += res.incomplete;
  violations += res.bad.length;
  lines.push(`${res.bad.length ? 'FAIL' : 'PASS'} ${label}: ${res.passes} text nodes pass, ${res.bad.length} fail, ${res.incomplete} could not be measured`);
  for (const b of res.bad) lines.push(`     ${b.d?.contrastRatio} (${b.d?.fgColor} on ${b.d?.bgColor}, need ${b.d?.expectedContrastRatio}) ${b.target} :: ${b.html}`);
}

const browser = await chromium.launch({ executablePath: EXE });
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme, locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await settle(page);
  await scan(page, `${scheme} /login`);
  await signIn(page, EMAIL);
  for (const lang of ['ko', 'vi']) {
    if (lang === 'vi') {
      await page.locator('.app-top .ant-segmented-item', { hasText: 'VI' }).first().click();
      await page.waitForTimeout(400);
    }
    for (const path of PAGES) {
      await spaGo(page, path);
      await scan(page, `${scheme} ${lang} ${path}`);
    }
  }
  // windows (looking only; each is closed with Escape, nothing is saved)
  const firstRow = page.locator('.app-page .ant-table-tbody tr.ant-table-row').first();
  await spaGo(page, '/parts');
  await page.locator('.page-h button.ant-btn-primary').first().click();
  await windowOpen(page);
  await settle(page);
  await scan(page, `${scheme} vi new part window`);
  await closeWindow(page);
  await firstRow.locator('button').first().click(); // "view"
  await windowOpen(page);
  await settle(page);
  await scan(page, `${scheme} vi part detail window`);
  await closeWindow(page);
  await spaGo(page, '/inbound');
  await page.locator('.page-h button.ant-btn-primary').first().click();
  await windowOpen(page);
  await settle(page);
  await scan(page, `${scheme} vi new inbound window`);
  await closeWindow(page);
  await firstRow.locator('button.ant-btn-dangerous').first().click(); // "delete" -> the question only
  await windowOpen(page);
  await page.waitForTimeout(500);
  await scan(page, `${scheme} vi delete question (static Modal.confirm)`);
  await closeWindow(page);
  await page.locator('.app-top .tbtn').last().click();
  await page.waitForTimeout(500);
  await scan(page, `${scheme} vi account pop-up`);
  await page.keyboard.press('Escape');
  await ctx.close();

  // observer mode: a non-admin of ALV looks at ALT (read only)
  const octx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme, locale: 'ko-KR' });
  const op = await octx.newPage();
  await op.goto(`${BASE}/login`);
  await settle(op);
  await signIn(op, OBSERVER_EMAIL);
  await op.locator('.app-top .ant-segmented-item', { hasText: 'ALT' }).first().click();
  await settle(op);
  await spaGo(op, '/inbound');
  const banner = await op.locator('.ant-alert').first().isVisible().catch(() => false);
  const addDisabled = await op.locator('.page-h button.ant-btn-primary').first().isDisabled();
  await scan(op, `${scheme} ko observer mode on /inbound`);
  lines.push(`observer (${scheme}): ${OBSERVER_EMAIL} chose ALT -> banner shown=${banner}, "new inbound" disabled=${addDisabled}, marked factory segment=${await op.locator('.app-top .seg-observe .observe-dot').count()}`);
  await op.locator('.app-top .ant-segmented-item', { hasText: 'ALV' }).first().click();
  await settle(op);
  lines.push(`observer (${scheme}): back to own ALV -> banner shown=${await op.locator('.ant-alert').first().isVisible().catch(() => false)}, "new inbound" disabled=${await op.locator('.page-h button.ant-btn-primary').first().isDisabled()}`);
  await octx.close();
}

// ---- behaviour: theme switch, kept after reload; menu toggle; language; factory; log-out
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await settle(page);
  const theme = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  lines.push(`theme: PC setting light -> data-theme=${await theme()} body=${await ground()}`);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(300);
  lines.push(`theme: PC setting changed to dark while open -> data-theme=${await theme()} body=${await ground()}`);
  await signIn(page, EMAIL);
  const seg = (i) => page.locator('.app-sidefoot .ant-segmented-item').nth(i);
  await seg(0).click();
  await page.waitForTimeout(300);
  lines.push(`theme: chose "light" on a dark PC -> data-theme=${await theme()} stored=${await page.evaluate(() => localStorage.getItem('mt-theme-storage'))}`);
  await page.reload();
  await settle(page);
  lines.push(`theme: after reload -> data-theme=${await theme()} body=${await ground()}`);
  await seg(1).click();
  await page.waitForTimeout(300);
  lines.push(`theme: chose "dark" -> data-theme=${await theme()} antd card bg=${await page.evaluate(() => getComputedStyle(document.querySelector('.ant-card')).backgroundColor)}`);
  await seg(2).click();
  await page.waitForTimeout(300);
  lines.push(`theme: chose "system" (PC is dark) -> data-theme=${await theme()}`);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(300);
  lines.push(`theme: "system", PC back to light -> data-theme=${await theme()}`);

  const side = () => page.evaluate(() => {
    const el = document.querySelector('.app-side');
    const r = el.getBoundingClientRect();
    return `left=${Math.round(r.left)} visible=${getComputedStyle(el).visibility}`;
  });
  lines.push(`menu: open ${await side()}`);
  await page.locator('.app-top .tbtn').first().click();
  await page.waitForTimeout(500);
  lines.push(`menu: after toggle ${await side()}`);
  await page.locator('.app-top .tbtn').first().click();
  await page.waitForTimeout(500);
  lines.push(`menu: toggled back ${await side()}`);
  lines.push(`menu items (system_admin): ${(await page.locator('.app-side .ant-menu-item').allInnerTexts()).join(' | ')}`);

  await page.locator('.app-top .ant-segmented-item', { hasText: 'VI' }).first().click();
  await page.waitForTimeout(400);
  lines.push(`language: VI -> title "${await page.locator('.page-h h1').innerText()}", stored language=${await page.evaluate(() => localStorage.getItem('language'))}, menu "${(await page.locator('.app-side .ant-menu-item').allInnerTexts()).join(' | ')}"`);
  await page.locator('.app-top .ant-segmented-item', { hasText: 'KO' }).first().click();
  await page.waitForTimeout(400);
  // factory switch (system_admin switches the active factory; reading only)
  const before = (await page.locator('.stat .v').first().innerText()).replace(/\s+/g, ' ');
  await page.locator('.app-top .ant-segmented-item', { hasText: 'ALV' }).first().click();
  await settle(page);
  lines.push(`factory: ALV chosen -> stored active=${await page.evaluate(() => JSON.parse(localStorage.getItem('factory-storage')).state.activeFactory.factory_code)}, total stock card "${before}" -> "${(await page.locator('.stat .v').first().innerText()).replace(/\s+/g, ' ')}"`);
  await page.locator('.app-top .ant-segmented-item', { hasText: 'ALT' }).first().click();
  await settle(page);
  // log out from the account pop-up
  await page.locator('.app-top .tbtn').last().click();
  await page.waitForTimeout(400);
  await page.locator('.user-pop button').click();
  await page.waitForURL(`${BASE}/login`);
  lines.push(`logout: landed on ${new URL(page.url()).pathname}, auth stored=${await page.evaluate(() => JSON.parse(localStorage.getItem('auth-storage')).state.isAuthenticated)}`);
  await ctx.close();
}
await browser.close();
console.log(lines.join('\n'));
console.log(`\n${states} screen states, ${passTotal} text nodes pass, ${incompleteTotal} could not be measured, contrast violations: ${violations}`);
