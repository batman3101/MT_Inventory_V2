// Reproduces / re-checks audit 3 (docs/audits/restyle-adversarial-audit-3-2026-11-27.md) on the local practice DB only.
//   01  a workbook saved with the 1904 date system: the date cell must give the same calendar date as in a 1900 workbook
//   02  the database saves the import but the browser never gets the answer (response dropped by the tool): the same
//       preview must not be imported a second time (prices without a supplier; inventory too)
// Every DB change is undone at the end. usage: node probe-bulk-audit3.mjs <before|after> [baseUrl]
import { chromium } from 'playwright-core';
import * as XLSX from 'xlsx';

const [, , MODE = 'after', BASE = 'http://localhost:5188'] = process.argv;
const API = 'http://127.0.0.1:44721/rest/v1';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const rest = async (q, init = {}) => {
  const r = await fetch(`${API}/${q}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
};
const fac = Object.fromEntries((await rest('factories?select=factory_id,factory_code')).map((f) => [f.factory_code, f.factory_id]));
const partId = async (code) => (await rest(`parts?part_code=eq.${code}&select=part_id`))[0].part_id;
const log = (s) => console.log(s);
const serial1900 = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;

const priceBook = (dateCell, date1904) => {
  const ws = XLSX.utils.aoa_to_sheet([['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT027', 12345, 'VND', null, '']]);
  ws.D2 = dateCell;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '데이터입력');
  if (date1904) wb.Workbook = { ...(wb.Workbook ?? {}), WBProps: { date1904: true } };
  return [...XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })];
};

const b = await chromium.launch({ executablePath: `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1228/chrome-win64/chrome.exe` });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto(`${BASE}/login`);
await p.fill('input[autocomplete="email"]', 'admin@example.com');
await p.fill('input[autocomplete="current-password"]', 'restyle-local-1');
await p.click('button[type="submit"]');
await p.waitForURL(`${BASE}/`);
await p.waitForTimeout(800);

log(`=== mode ${MODE}, ${BASE}`);
// ---- 01: 1904 date system ----
{
  const check = (bytes) => p.evaluate(async ({ bytes, alt }) => {
    const ex = await import('/src/utils/excelImport.ts');
    const svc = await import('/src/services/bulkImport.service.ts');
    const { rows } = await ex.parseExcelFile(new File([new Uint8Array(bytes)], 'f.xlsx'), 'partPrices');
    const res = await svc.validatePartPriceRows(rows, alt);
    return { date: rows[0].effective_from, valid: res[0].valid, errors: res[0].errors.map((e) => e.message.split('.').pop()) };
  }, { bytes, alt: fac.ALT });
  const want = '2003-12-03';
  const s1900 = serial1900(2003, 12, 3);
  const r1900 = await check(priceBook({ t: 'n', v: s1900, z: 'yyyy-mm-dd' }, false));
  const r1904 = await check(priceBook({ t: 'n', v: s1900 - 1462, z: 'yyyy-mm-dd' }, true));
  const back = XLSX.read(Buffer.from(priceBook({ t: 'n', v: s1900 - 1462, z: 'yyyy-mm-dd' }, true)), { type: 'buffer' }).Workbook?.WBProps?.date1904;
  log(`\n[01] ${want} saved as a date cell: 1900 workbook (serial ${s1900}) -> ${JSON.stringify(r1900)}`);
  log(`     1904 workbook (serial ${s1900 - 1462}, file says date1904=${back}) -> ${JSON.stringify(r1904)}  same date=${r1904.date === want && r1900.date === want}`);
}

// ---- 02: answer lost after the database saved the rows ----
const go = async (path) => {
  await p.evaluate((x) => { window.history.pushState({}, '', x); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
};
const openBulk = async (where) => {
  await p.locator(`${where} button`).filter({ has: p.locator('.anticon-upload') }).first().click();
  await p.waitForSelector('.ant-modal-wrap:not([style*="display: none"]) input[type="file"]', { state: 'attached', timeout: 8000 });
  await p.waitForTimeout(300);
};
const pick = (bytes) => p.locator('.ant-modal-wrap:not([style*="display: none"]) input[type="file"]').setInputFiles({ name: 'f.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes) });
const modalState = () => p.evaluate(() => {
  const wrap = document.querySelector('.ant-modal-wrap:not([style*="display: none"])');
  const btn = wrap?.querySelector('.ant-modal-footer button.ant-btn-primary');
  return {
    open: !!wrap,
    alert: wrap?.querySelector('.ant-alert-error')?.textContent?.trim() ?? null,
    importButton: btn ? { text: btn.textContent.trim(), disabled: btn.disabled } : null,
    toasts: [...document.querySelectorAll('.ant-message-notice-content')].map((n) => n.textContent.trim()),
    tags: wrap ? [...wrap.querySelectorAll('.ant-table-tbody .ant-tag')].map((t) => t.textContent.trim()) : [],
  };
});
// the first write request reaches the database (route.fetch), then its answer is dropped before the page gets it
const dropFirstAnswer = async (pattern) => {
  let dropped = 0;
  await p.route(pattern, async (route) => {
    if (route.request().method() !== 'POST' || dropped > 0) return route.continue();
    dropped += 1;
    const res = await route.fetch();
    dropped = res.status();
    await route.abort('failed');
  });
  return () => dropped;
};

{
  const pid = await partId('MT027');
  const q = `part_prices?part_id=eq.${pid}&factory_id=eq.${fac.ALT}&effective_from=eq.2003-12-03&supplier_id=is.null&select=price_id,unit_price`;
  const pre = await rest(q);
  await go('/parts');
  await openBulk('.app-page .page-h');
  const file = priceBook({ t: 'n', v: serial1900(2003, 12, 3), z: 'yyyy-mm-dd' }, false);
  await pick(file);
  await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  const status = await dropFirstAnswer('**/rest/v1/part_prices*');
  await p.locator('.ant-modal-footer button.ant-btn-primary').click();
  await p.waitForTimeout(2500);
  const s1 = await modalState();
  const rows1 = await rest(q);
  log(`\n[02] price MT027 / no supplier / 2003-12-03: rows before=${pre.length}; first import reached the DB (status ${status()}), answer dropped`);
  log(`     screen after: ${JSON.stringify(s1)}; DB rows=${rows1.length}`);
  let retried = false;
  if (s1.open && s1.importButton && !s1.importButton.disabled) {
    await p.locator('.ant-modal-footer button.ant-btn-primary').click(); // the same preview again (old behaviour allowed it)
    await p.waitForTimeout(2000);
    retried = true;
  }
  await p.unrouteAll({ behavior: 'ignoreErrors' });
  let reopen = null;
  if (!retried) {
    // the user picks the same file again: validation runs again and must refuse the row that is already there
    await p.waitForTimeout(500);
    const closeBtn = p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-close');
    if (await closeBtn.count()) { await closeBtn.first().click(); await p.waitForTimeout(400); }
    await openBulk('.app-page .page-h');
    await pick(file);
    await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
    await p.locator('.ant-modal .ant-table-tbody .ant-tag').first().hover();
    await p.waitForTimeout(700);
    reopen = await modalState();
    reopen.tooltip = await p.evaluate(() => [...document.querySelectorAll('.ant-tooltip:not(.ant-tooltip-hidden) .ant-tooltip-inner')].map((e) => e.textContent).pop() ?? null);
  }
  const rows2 = await rest(q);
  log(`     same preview imported again=${retried}${reopen ? `; file picked again -> ${JSON.stringify(reopen)}` : ''}`);
  log(`     DB rows for this price now=${rows2.length} (must be 1)`);
  for (const r of rows2) if (!pre.some((x) => x.price_id === r.price_id)) await rest(`part_prices?price_id=eq.${r.price_id}`, { method: 'DELETE' });
  log(`     cleaned: ${(await rest(q)).length} left (before the test: ${pre.length})`);
  const close = p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-close');
  if (await close.count()) { await close.first().click(); await p.waitForTimeout(400); }
}
{
  // inventory: same lost answer; the same preview must not be sent again (it would overwrite later changes)
  const pid = await partId('MT027');
  const FIELDS = 'inventory_id,part_id,factory_id,current_quantity,location,last_count_date,updated_at,updated_by';
  const snap = await rest(`inventory?part_id=eq.${pid}&select=${FIELDS}&order=inventory_id`);
  await go('/inventory');
  await openBulk('.app-page .toolbar');
  const ws = XLSX.utils.aoa_to_sheet([['부품코드', '수량', '위치'], ['MT027', 7, 'AUD3-LOST']]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '데이터입력');
  await pick([...XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]);
  await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  const status = await dropFirstAnswer('**/rest/v1/inventory?on_conflict=*');
  await p.locator('.ant-modal-footer button.ant-btn-primary').click();
  await p.waitForTimeout(2500);
  const s1 = await modalState();
  const now = await rest(`inventory?part_id=eq.${pid}&factory_id=eq.${fac.ALT}&select=current_quantity,location`);
  log(`\n[02-inv] MT027 inventory 7/AUD3-LOST: first import reached the DB (status ${status()}), answer dropped -> screen ${JSON.stringify(s1)}; DB ALT row ${JSON.stringify(now)}`);
  await p.unrouteAll({ behavior: 'ignoreErrors' });
  for (const row of snap) { const { inventory_id, ...rest_ } = row; await rest(`inventory?inventory_id=eq.${inventory_id}`, { method: 'PATCH', body: JSON.stringify(rest_) }); }
  const after = await rest(`inventory?part_id=eq.${pid}&select=${FIELDS}&order=inventory_id`);
  log(`     restored (all columns of both factories' rows equal to before)=${JSON.stringify(after) === JSON.stringify(snap)}`);
  const close = p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-close');
  if (await close.count()) { await close.first().click(); await p.waitForTimeout(400); }
}
await b.close();
