// Writes to the database it points at (the local practice DB only): updates 2 inventory rows, adds supplier ALT-S99
// and one part price. Test files: see make-bulk-files.mjs.
// MT-EXISTING-01 after the fix: the real Excel bulk-import windows against the local practice DB.
// usage: node probe-bulk.mjs <base> <xlsxDir> <outDir>
import { chromium } from 'playwright-core';
const [, , BASE, XL, OUT] = process.argv;
const API = 'http://127.0.0.1:44721/rest/v1';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const rest = async (q) => (await fetch(`${API}/${q}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })).json();
const ALT = (await rest('factories?factory_code=eq.ALT&select=factory_id'))[0].factory_id;
const partId = async (code) => (await rest(`parts?part_code=eq.${code}&select=part_id`))[0].part_id;
const db = {
  inv: async (code) => (await rest(`inventory?part_id=eq.${await partId(code)}&factory_id=eq.${ALT}&select=current_quantity,location,updated_by`))[0],
  sup: async (code) => rest(`suppliers?supplier_code=eq.${code}&select=supplier_code,supplier_name,contact_person,status,factory_id`),
  price: async (code) => rest(`part_prices?part_id=eq.${await partId(code)}&factory_id=eq.${ALT}&unit_price=eq.123456&select=unit_price,currency,effective_from,supplier_id,created_by`),
};

const b = await chromium.launch({ executablePath: `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1228/chrome-win64/chrome.exe` });
const out = [];
const log = (s) => { out.push(s); console.log(s); };

async function session(email, scheme, lang) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  p.on('console', (m) => { if (m.type() === 'error' && !/useForm|calling notice in render/.test(m.text())) errs.push(m.text().slice(0, 120)); });
  await p.goto(`${BASE}/login`);
  await p.fill('input[autocomplete="email"]', email);
  await p.fill('input[autocomplete="current-password"]', 'restyle-local-1');
  await p.click('button[type="submit"]');
  await p.waitForURL(`${BASE}/`);
  await p.locator('.app-sidefoot .ant-segmented-item').nth(scheme === 'dark' ? 1 : 0).click();
  if (lang === 'vi') await p.locator('.app-top .ant-segmented-item', { hasText: 'VI' }).first().click();
  await p.waitForTimeout(300);
  return { ctx, p, errs };
}
const go = async (p, path) => {
  await p.evaluate((x) => { window.history.pushState({}, '', x); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
};
const openBulk = async (p, where) => {
  await p.locator(`${where} button`).filter({ has: p.locator('.anticon-upload') }).first().click();
  await p.waitForSelector('.ant-modal input[type="file"]', { state: 'attached', timeout: 8000 });
  await p.waitForTimeout(400);
};
const toast = async (p) => {
  await p.waitForSelector('.ant-message-notice-content', { timeout: 10000 });
  await p.waitForTimeout(300);
  return p.evaluate(() => [...document.querySelectorAll('.ant-message-notice-content')].map((el) => {
    const c = getComputedStyle(el);
    return `"${el.textContent.trim()}" (text ${c.color} on ${c.backgroundColor})`;
  }).join(' + '));
};
const clearToasts = (p) => p.waitForFunction(() => !document.querySelector('.ant-message-notice'), null, { timeout: 15000 }).catch(() => {});
const pick = (p, file) => p.locator('.ant-modal input[type="file"]').setInputFiles(typeof file === 'string' ? `${XL}/${file}` : file);

async function errorCase(p, label, file) {
  await pick(p, file);
  log(`  ${label}: toast ${await toast(p)}; preview tables=${await p.locator('.ant-modal .ant-table').count()}`);
  await clearToasts(p);
}

async function successCase(p, label, file, check) {
  const before = await check();
  await pick(p, file);
  await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  const rows = await p.locator('.ant-modal .ant-table-tbody tr.ant-table-row').count();
  const summary = (await p.locator('.import-summary').innerText()).replace(/\s+/g, ' ');
  const tags = (await p.locator('.ant-modal .ant-table-tbody .ant-tag').allInnerTexts()).join(',');
  await p.screenshot({ path: `${OUT}/${label.replace(/[^a-z0-9]+/gi, '-')}-preview.png` });
  const btn = p.locator('.ant-modal-footer button.ant-btn-primary');
  const btnText = (await btn.innerText()).trim();
  await btn.click();
  const t = await toast(p);
  await p.waitForTimeout(800);
  const after = await check();
  log(`  ${label}: preview rows=${rows} [${tags}] summary "${summary}" button "${btnText}" -> toast ${t}`);
  log(`    DB before ${JSON.stringify(before)}\n    DB after  ${JSON.stringify(after)}`);
  await clearToasts(p);
}

// 1) light / ko : inventory (update 2 rows), wrong type, too large, empty
{
  const { ctx, p, errs } = await session('admin@example.com', 'light', 'ko');
  log('light ko — /inventory (system_admin, ALT)');
  await go(p, '/inventory');
  await openBulk(p, '.app-page .toolbar');
  await errorCase(p, 'wrong type .txt', 'wrong.txt');
  await errorCase(p, 'too large 6MB .xlsx', 'big.xlsx');
  await errorCase(p, 'header-only template', 'empty.xlsx');
  await successCase(p, 'light ko inventory template', 'inv-ko.xlsx', async () => [await db.inv('MT001'), await db.inv('MT002')]);
  log(`  modal open after import: ${await p.locator('.ant-modal-title:visible').count() > 0}; table MT001 row: "${(await p.locator('.ant-table-tbody tr', { hasText: 'MT001' }).first().innerText()).replace(/\s+/g, ' ')}"`);
  log(`  page errors: ${errs.length ? JSON.stringify(errs) : 0}`);
  await ctx.close();
}
// 2) dark / vi : suppliers (insert 1, vi template), wrong type
{
  const { ctx, p, errs } = await session('admin@example.com', 'dark', 'vi');
  log('dark vi — /suppliers');
  await go(p, '/suppliers');
  await openBulk(p, '.app-page .toolbar');
  await errorCase(p, 'wrong type .txt', 'wrong.txt');
  await errorCase(p, 'too large 6MB .xlsx', 'big.xlsx');
  await successCase(p, 'dark vi suppliers template', 'sup-vi.xlsx', () => db.sup('ALT-S99'));
  log(`  page errors: ${errs.length ? JSON.stringify(errs) : 0}`);
  await ctx.close();
}
// 3) dark / ko : part prices (insert 1)
{
  const { ctx, p, errs } = await session('admin@example.com', 'dark', 'ko');
  log('dark ko — /parts (part prices)');
  await go(p, '/parts');
  await openBulk(p, '.app-page .page-h');
  await successCase(p, 'dark ko part prices template', 'price-ko.xlsx', () => db.price('MT003'));
  log(`  page errors: ${errs.length ? JSON.stringify(errs) : 0}`);
  await ctx.close();
}
// 4) light / vi : wrong type + empty on inventory
{
  const { ctx, p, errs } = await session('admin@example.com', 'light', 'vi');
  log('light vi — /inventory');
  await go(p, '/inventory');
  await openBulk(p, '.app-page .toolbar');
  await errorCase(p, 'wrong type .txt', 'wrong.txt');
  await errorCase(p, 'header-only template', 'empty.xlsx');
  log(`  page errors: ${errs.length ? JSON.stringify(errs) : 0}`);
  await ctx.close();
}
// 5) observer mode: user.alv (ALV) views ALT -> the three bulk buttons are disabled
{
  const { ctx, p } = await session('user.alv@example.com', 'light', 'ko');
  await p.locator('.app-top .ant-segmented-item', { hasText: 'ALT' }).first().click();
  const res = [];
  for (const [path, where] of [['/inventory', '.app-page .toolbar'], ['/suppliers', '.app-page .toolbar'], ['/parts', '.app-page .page-h']]) {
    await go(p, path);
    res.push(`${path} disabled=${await p.locator(`${where} button`).filter({ has: p.locator('.anticon-upload') }).first().isDisabled()}`);
  }
  log(`observer (user.alv viewing ALT): ${res.join(', ')}; banner=${await p.locator('.ant-alert').first().isVisible()}`);
  await p.locator('.app-top .ant-segmented-item', { hasText: 'ALV' }).first().click();
  await go(p, '/inventory');
  log(`own factory ALV: /inventory bulk button disabled=${await p.locator('.app-page .toolbar button').filter({ has: p.locator('.anticon-upload') }).first().isDisabled()}`);
  await ctx.close();
}
await b.close();
