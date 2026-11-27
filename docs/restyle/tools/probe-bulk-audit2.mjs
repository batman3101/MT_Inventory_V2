// Reproduces / re-checks the Excel bulk-import findings of audit 2 (docs/audits/restyle-adversarial-audit-2-2026-11-27.md)
// against the local practice DB only. Calls the app's real modules inside the signed-in page (parser, validators,
// importers) and drives the real UI for the window-state findings. Every DB change it makes is undone at the end
// (inventory rows restored field by field, test suppliers/prices deleted by their ids or test prefix).
// usage: node probe-bulk-audit2.mjs <before|after> [baseUrl]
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
const INV_FIELDS = 'inventory_id,part_id,factory_id,current_quantity,location,last_count_date,updated_at,updated_by';
const snapInv = async (codes) => {
  const ids = await Promise.all(codes.map(partId));
  return rest(`inventory?part_id=in.(${ids.join(',')})&select=${INV_FIELDS}&order=inventory_id`);
};
const restoreInv = async (snap) => {
  for (const row of snap) {
    const { inventory_id, ...rest_ } = row;
    await rest(`inventory?inventory_id=eq.${inventory_id}`, { method: 'PATCH', body: JSON.stringify(rest_) });
  }
  const now = await rest(`inventory?inventory_id=in.(${snap.map((r) => r.inventory_id).join(',')})&select=${INV_FIELDS}&order=inventory_id`);
  return JSON.stringify(now) === JSON.stringify(snap);
};
const show = (rows) => rows.map((r) => `${r.part_id.slice(0, 4)}…/${Object.entries(fac).find(([, v]) => v === r.factory_id)[0]} ${r.current_quantity}/${r.location}`).join(', ');
const log = (s) => console.log(s);

// ---- workbooks (built here, handed to the page as bytes) ----
const book = (sheetName, rows, opts = {}) => {
  const ws = XLSX.utils.aoa_to_sheet(rows, opts);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return [...XLSX.write(wb, { type: 'buffer', bookType: opts.bookType ?? 'xlsx' })];
};
const dateCell = (y, m, d) => ({ t: 'n', v: (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000, z: 'yyyy-mm-dd' });
const files = {
  invNumbers: book('데이터입력', [['부품코드', '수량', '위치'], ['MT004', '1,000', 'A'], ['MT006', 'abc', 'A'], ['MT008', '12xyz', 'A'], ['MT010', '', 'A'], ['MT012', 1.5, 'A'], ['MT014', 2147483648, 'A'], ['MT016', ' 25 ', 'A'], ['MT018', 40, 'A'], ['MT020', '1.000', 'A']]),
  invNumbersXls: book('데이터입력', [['부품코드', '수량', '위치'], ['MT004', '1,000', 'A'], ['MT006', 'abc', 'A'], ['MT008', '12xyz', 'A']], { bookType: 'biff8' }),
  priceNumbers: book('데이터입력', [['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT020', '50,000', 'VND', '2001-01-01', ''], ['MT021', '12abc', 'VND', '2001-01-02', ''], ['MT022', '', 'VND', '2001-01-03', ''], ['MT023', 1234.567, 'VND', '2001-01-04', ''], ['MT024', '99.5', 'USD', '2001-01-05', ''], ['MT025', '1.000', 'VND', '2001-01-06', ''], ['MT026', '1.50', 'VND', '2001-01-07', '']]),
  supNumericPhone: book('데이터입력', [['공급업체코드', '이름', '담당자', '전화번호', '이메일', '국가', '상태'], ['AUD2-NUMPHONE', 'Audit', 'Person', 901234567, '', '', 'ACTIVE'], [12345, 'Numeric code', 'Person', '0900', '', '', '']]),
  priceDates: (() => {
    const ws = XLSX.utils.aoa_to_sheet([['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT030', 1000, 'VND', '2026-02-31', ''], ['MT030', 1001, 'VND', '2024-02-29', ''], ['MT030', 1002, 'VND', '2023-02-29', ''], ['MT030', 1003, 'VND', null, ''], ['MT030', 1004, 'VND', 20261127, '']]);
    ws.D5 = dateCell(2001, 3, 15);
    ws.D6 = { t: 'n', v: 20261127 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '데이터입력');
    return [...XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })];
  })(),
  priceDup: book('데이터입력', [['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT032', 531001, 'VND', '2001-11-27', ''], ['MT032', 531002, 'VND', '2001-11-27', ''], ['MT031', 5000, 'VND', '2001-11-28', 'ALT-S01'], ['MT031', 5001, 'VND', '2001-11-28', 'ALT-S02']]),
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
const userId = await p.evaluate(() => JSON.parse(localStorage.getItem('auth-storage')).state.user.user_id);

// runs parse + validate with the app's real modules; returns [{row, valid, errors}] or the thrown error
const check = (bytes, type, name = 'f.xlsx') => p.evaluate(async ({ bytes, type, name, alt }) => {
  const ex = await import('/src/utils/excelImport.ts');
  const svc = await import('/src/services/bulkImport.service.ts');
  const file = new File([new Uint8Array(bytes)], name, { type: name.endsWith('.xls') ? 'application/vnd.ms-excel' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  try {
    const { rows } = await ex.parseExcelFile(file, type);
    const fn = { inventory: svc.validateInventoryRows, partPrices: svc.validatePartPriceRows, suppliers: svc.validateSupplierRows }[type];
    const res = await fn(rows, alt);
    return res.map((r) => ({ data: r.data, valid: r.valid, errors: r.errors.map((e) => `${e.field}:${e.message.split('.').pop()}`) }));
  } catch (e) { return { thrown: String(e) }; }
}, { bytes, type, name, alt: fac.ALT });
const fmt = (res, f) => (res.thrown ? `THROWN ${res.thrown}` : res.map((r) => `${f(r.data)} -> ${r.valid ? 'valid' : 'INVALID ' + r.errors.join(',')}`).join(' | '));

log(`=== mode ${MODE}, ${BASE}`);
log('\n[01] numbers (inventory xlsx): ' + fmt(await check(files.invNumbers, 'inventory'), (d) => `${d.part_code}=${String(d.quantity)}`));
log('[01] numbers (inventory xls):  ' + fmt(await check(files.invNumbersXls, 'inventory', 'f.xls'), (d) => `${d.part_code}=${String(d.quantity)}`));
log('[01] numbers (prices):         ' + fmt(await check(files.priceNumbers, 'partPrices'), (d) => `${d.part_code}=${String(d.unit_price)}`));
log('\n[04] numeric cells (suppliers): ' + fmt(await check(files.supNumericPhone, 'suppliers'), (d) => `${JSON.stringify(d.supplier_code)} phone=${JSON.stringify(d.phone)}`));
log('\n[05] dates (prices): ' + fmt(await check(files.priceDates, 'partPrices'), (d) => `${d.unit_price}:${JSON.stringify(d.effective_from)}`));
log('\n[06] duplicate prices: ' + fmt(await check(files.priceDup, 'partPrices'), (d) => `${d.part_code}/${d.effective_from}/${d.supplier_code || '-'}`));

// ---- 03: atomicity, straight through the importers (validation skipped on purpose to force a DB failure) ----
{
  const snap = await snapInv(['MT006', 'MT008']);
  const altRows = snap.filter((r) => r.factory_id === fac.ALT);
  const rowFor = (code, qty, loc, inv) => ({ part_code: code, quantity: qty, location: loc, part_id: inv.part_id, isUpdate: true, existing_inventory_id: inv.inventory_id });
  const id6 = await partId('MT006'); const id8 = await partId('MT008');
  const r6 = altRows.find((r) => r.part_id === id6); const r8 = altRows.find((r) => r.part_id === id8);
  const rows = [rowFor('MT006', 333333, 'AUDIT2-PARTIAL', r6), rowFor('MT008', 2147483648, 'AUDIT2-PARTIAL', r8)];
  const result = await p.evaluate(async ({ rows, userId, alt, mode }) => {
    const svc = await import('/src/services/bulkImport.service.ts');
    return mode === 'before' ? svc.bulkImportInventory(rows, userId) : svc.bulkImportInventory(rows, userId, alt);
  }, { rows, userId, alt: fac.ALT, mode: MODE });
  const after = await snapInv(['MT006', 'MT008']);
  log(`\n[03a] inventory: MT006 333333 + MT008 2147483648 (int overflow) -> result ${JSON.stringify(result)}`);
  log(`      before: ${show(snap)}\n      after:  ${show(after)}  (unchanged=${JSON.stringify(after) === JSON.stringify(snap)})`);
  log(`      restored=${await restoreInv(snap)}`);
}
{
  const prefix = 'AUD2R-';
  const pre = await rest(`suppliers?supplier_code=like.${prefix}*&select=supplier_id`);
  const rows = Array.from({ length: 50 }, (_, i) => ({ supplier_code: `${prefix}${String(i + 1).padStart(3, '0')}`, supplier_name: `Rollback ${i + 1}`, contact_person: 'P', phone: '1' }));
  rows.push({ supplier_code: `${prefix}OVERLONG-CODE-0000051`, supplier_name: 'Too long', contact_person: 'P', phone: '1' });
  const result = await p.evaluate(async ({ rows, userId, alt, mode }) => {
    const svc = await import('/src/services/bulkImport.service.ts');
    return mode === 'before' ? svc.bulkImportSuppliers(rows, userId) : svc.bulkImportSuppliers(rows, userId, alt);
  }, { rows, userId, alt: fac.ALT, mode: MODE });
  const left = await rest(`suppliers?supplier_code=like.${prefix}*&select=supplier_id`);
  log(`\n[03b] suppliers: 50 good + 1 code longer than varchar(20) -> result ${JSON.stringify(result)}; rows with the test prefix before=${pre.length} left in DB=${left.length}`);
  if (left.length) await rest(`suppliers?supplier_code=like.${prefix}*`, { method: 'DELETE' });
  log(`      cleaned: ${(await rest(`suppliers?supplier_code=like.${prefix}*&select=supplier_id`)).length} left`);
}

// ---- UI: 08 (failure message), 07 (reopen after success), 02 (cancel + factory switch race) ----
const openBulkInventory = async () => {
  await p.locator('.app-page .toolbar button').filter({ has: p.locator('.anticon-upload') }).first().click();
  await p.waitForSelector('.ant-modal input[type="file"]', { state: 'attached', timeout: 8000 });
  await p.waitForTimeout(300);
};
const go = async (path) => {
  await p.evaluate((x) => { window.history.pushState({}, '', x); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
};
const pickBytes = (bytes, name = 'f.xlsx') => p.locator('.ant-modal input[type="file"]').setInputFiles({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes) });

// 08: a failure that reaches the importer. Before the fix the out-of-range number passes validation and the DB refuses it;
// after the fix validation catches it, so the failure is forced by blocking the write request (injected 500).
{
  const snap = await snapInv(['MT006', 'MT008']);
  await go('/inventory');
  let injected = false;
  if (MODE === 'after') {
    await p.route('**/rest/v1/inventory?on_conflict=*', (route) => { injected = true; return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'XX000', message: 'audit injected write failure', details: null, hint: null }) }); });
  }
  await openBulkInventory();
  await pickBytes(book('데이터입력', [['부품코드', '수량', '위치'], ['MT006', 333333, 'AUDIT2-UI'], ['MT008', MODE === 'before' ? 2147483648 : 9, 'AUDIT2-UI']]));
  await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  await p.locator('.ant-modal-footer button.ant-btn-primary').click();
  await p.waitForSelector('.ant-modal .ant-alert-error', { timeout: 15000 });
  const alert = await p.locator('.ant-modal .ant-alert-error').innerText();
  const after = await snapInv(['MT006', 'MT008']);
  log(`\n[08] failure message shown: "${alert.replace(/\s+/g, ' ')}"${MODE === 'after' ? ` (write failure injected=${injected})` : ''}`);
  log(`[03a-UI] DB after the failed import unchanged=${JSON.stringify(after) === JSON.stringify(snap)}: ${show(after)}`);
  await p.unrouteAll({ behavior: 'ignoreErrors' });
  await p.locator('.ant-modal-close').click();
  await p.waitForTimeout(500);
  log(`         restored=${await restoreInv(snap)}`);
}
// 07: a successful import, then the window opened again
{
  const snap = await snapInv(['MT010']);
  await openBulkInventory();
  await pickBytes(book('데이터입력', [['부품코드', '수량', '위치'], ['MT010', 31, 'AUDIT2-OK']]));
  await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  await p.locator('.ant-modal-footer button.ant-btn-primary').click();
  await p.waitForSelector('.ant-message-notice-content', { timeout: 15000 });
  await p.waitForTimeout(800);
  const mid = await snapInv(['MT010']);
  await p.locator('.app-page .toolbar button').filter({ has: p.locator('.anticon-upload') }).first().click();
  await p.waitForTimeout(800);
  const reopened = await p.evaluate(() => ({ fileInput: document.querySelectorAll('.ant-modal-wrap:not([style*="display: none"]) input[type="file"]').length, body: (document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-body')?.textContent ?? '').slice(0, 80) }));
  log(`\n[07] after a successful import (${show(mid.filter((r) => r.factory_id === fac.ALT))}) the reopened window has file inputs=${reopened.fileInput} body="${reopened.body}"`);
  await p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-close').click();
  await p.waitForTimeout(500);
  log(`     restored=${await restoreInv(snap)}`);
}
// 02: hold the validation lookup, cancel, switch the factory to ALV, reopen, release, import
{
  const snap = await snapInv(['MT004']);
  await go('/inventory');
  let release;
  const held = new Promise((r) => { release = r; });
  let holding = 0;
  await p.route('**/rest/v1/inventory?select=inventory_id*', async (route) => { holding += 1; await held; await route.continue(); });
  await openBulkInventory();
  await pickBytes(book('데이터입력', [['부품코드', '수량', '위치'], ['MT004', 424242, 'AUDIT2-RACE']]));
  for (let i = 0; i < 50 && holding === 0; i++) await p.waitForTimeout(100);
  await p.locator('.ant-modal-close').click();
  await p.waitForTimeout(400);
  await p.locator('.app-top .ant-segmented-item', { hasText: 'ALV' }).first().click();
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  await p.waitForTimeout(800);
  await openBulkInventory();
  release();
  await p.waitForTimeout(2500);
  const state = await p.evaluate(() => ({
    rows: document.querySelectorAll('.ant-modal-wrap:not([style*="display: none"]) .ant-table-tbody tr.ant-table-row').length,
    fileInput: document.querySelectorAll('.ant-modal-wrap:not([style*="display: none"]) input[type="file"]').length,
  }));
  let clicked = false;
  const btn = p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-footer button.ant-btn-primary');
  if (state.rows > 0 && (await btn.count()) && !(await btn.isDisabled())) { await btn.click(); clicked = true; await p.waitForTimeout(2000); }
  const after = await snapInv(['MT004']);
  log(`\n[02] held lookup=${holding}, cancelled, switched to ALV, reopened, released: stale preview rows=${state.rows}, upload box=${state.fileInput}, import clicked=${clicked}`);
  log(`     MT004 before: ${show(snap)}\n     MT004 after:  ${show(after)} (unchanged=${JSON.stringify(after) === JSON.stringify(snap)})`);
  await p.unrouteAll({ behavior: 'ignoreErrors' });
  log(`     restored=${await restoreInv(snap)}`);
  const openWrap = p.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-close');
  if (await openWrap.count()) { await openWrap.first().click(); await p.waitForTimeout(500); }
  await p.locator('.app-top .ant-segmented-item', { hasText: 'ALT' }).first().click();
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
}

if (MODE === 'after') {
  // 06 (database side): a price saved earlier for the same part / no supplier / date is refused
  {
    const pid = await partId('MT029');
    const pre = await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-01&select=price_id`);
    const saved = await p.evaluate(async ({ pid, userId, alt }) => {
      const svc = await import('/src/services/bulkImport.service.ts');
      return svc.bulkImportPartPrices([{ part_code: 'MT029', unit_price: 7000, currency: 'VND', effective_from: '2001-12-01', part_id: pid }], userId, alt);
    }, { pid, userId, alt: fac.ALT });
    const again = await check(book('데이터입력', [['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT029', 7001, 'VND', '2001-12-01', ''], ['MT029', 7002, 'VND', '2001-12-01', 'ALT-S01']]), 'partPrices');
    log(`
[06-DB] existing MT029/2001-12-01 rows before=${pre.length}, first import ${JSON.stringify(saved)}; same part+date again: ${fmt(again, (d) => `${d.part_code}/${d.effective_from}/${d.supplier_code || '-'}`)}`);
    await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-01`, { method: 'DELETE' });
    log(`        cleaned: ${(await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-01&select=price_id`)).length} left`);
  }
  // 03 with a new row: ALT's MT030 row is taken out first so the file has 1 new + 1 update (+ 1 failing row)
  {
    const id30 = await partId('MT030'); const id31 = await partId('MT031'); const id32 = await partId('MT032');
    const all = await rest(`inventory?part_id=in.(${id30},${id31},${id32})&select=*&order=inventory_id`);
    const keep30 = all.find((r) => r.part_id === id30 && r.factory_id === fac.ALT);
    await rest(`inventory?inventory_id=eq.${keep30.inventory_id}`, { method: 'DELETE' });
    const rows = (extra) => [
      { part_code: 'MT030', quantity: 5, location: 'AUDIT2-NEW', part_id: id30, isUpdate: false },
      { part_code: 'MT031', quantity: 7, location: 'AUDIT2-UPD', part_id: id31, isUpdate: true },
      ...extra,
    ];
    const run = (r) => p.evaluate(async ({ r, userId, alt }) => (await import('/src/services/bulkImport.service.ts')).bulkImportInventory(r, userId, alt), { r, userId, alt: fac.ALT });
    const failed = await run(rows([{ part_code: 'MT032', quantity: 2147483648, location: 'X', part_id: id32, isUpdate: true }]));
    const afterFail = await rest(`inventory?part_id=in.(${id30},${id31},${id32})&factory_id=eq.${fac.ALT}&select=part_id,current_quantity,location&order=part_id`);
    const ok = await run(rows([]));
    const afterOk = await rest(`inventory?part_id=in.(${id30},${id31})&factory_id=eq.${fac.ALT}&select=part_id,current_quantity,location&order=part_id`);
    const nm = (x) => x.map((r) => `${{ [id30]: 'MT030', [id31]: 'MT031', [id32]: 'MT032' }[r.part_id]} ${r.current_quantity}/${r.location}`).join(', ');
    log(`
[03c] new+update+failing row -> ${JSON.stringify(failed)}; ALT rows after: ${nm(afterFail)} (MT030 must be absent, MT031/MT032 unchanged)`);
    log(`      new+update only -> ${JSON.stringify(ok)}; ALT rows after: ${nm(afterOk)}`);
    // restore: drop the new MT030 row, put the original back with its own id, MT031 field by field
    await rest(`inventory?part_id=eq.${id30}&factory_id=eq.${fac.ALT}`, { method: 'DELETE' });
    await rest('inventory', { method: 'POST', body: JSON.stringify(keep30) });
    await restoreInv(all.filter((r) => r.inventory_id !== keep30.inventory_id));
    const final = await rest(`inventory?part_id=in.(${id30},${id31},${id32})&select=*&order=inventory_id`);
    log(`      restored (all columns of the 6 rows equal to before)=${JSON.stringify(final) === JSON.stringify(all)}`);
  }
  // real UI: suppliers with a numeric phone cell (04) and a price file with a real Excel date cell (05) are saved
  {
    await go('/suppliers');
    await p.locator('.app-page .toolbar button').filter({ has: p.locator('.anticon-upload') }).first().click();
    await p.waitForSelector('.ant-modal input[type="file"]', { state: 'attached', timeout: 8000 });
    await pickBytes(book('데이터입력', [['공급업체코드', '이름', '담당자', '전화번호', '이메일', '국가', '상태'], ['AUD2-OK-01', 'Audit OK', 'Person', 901234567, '', 'Vietnam', 'ACTIVE']]));
    await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
    let posts = 0;
    p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/suppliers')) posts += 1; });
    await p.locator('.ant-modal-footer button.ant-btn-primary').dblclick(); // a double click must still save once
    const t1 = await p.locator('.ant-message-notice-content').first().innerText({ timeout: 15000 });
    await p.waitForTimeout(800);
    const sup = await rest('suppliers?supplier_code=eq.AUD2-OK-01&select=supplier_code,phone,factory_id');
    log(`
[04-UI] supplier with numeric phone cell (import button double-clicked, write requests=${posts}): toast "${t1}", DB ${JSON.stringify(sup.map((x) => ({ ...x, factory_id: x.factory_id === fac.ALT ? 'ALT' : x.factory_id })))}`);
    await rest('suppliers?supplier_code=eq.AUD2-OK-01', { method: 'DELETE' });
    log(`        cleaned: ${(await rest('suppliers?supplier_code=eq.AUD2-OK-01&select=supplier_id')).length} left`);
  }
  {
    await go('/parts');
    await p.locator('.app-page .page-h button').filter({ has: p.locator('.anticon-upload') }).first().click();
    await p.waitForSelector('.ant-modal input[type="file"]', { state: 'attached', timeout: 8000 });
    const ws = XLSX.utils.aoa_to_sheet([['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT028', 8800.5, 'USD', null, '']]);
    ws.D2 = dateCell(2001, 12, 2);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '데이터입력');
    await pickBytes([...XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]);
    await p.waitForSelector('.ant-modal .ant-table-tbody tr.ant-table-row', { timeout: 15000 });
    const shown = (await p.locator('.ant-modal .ant-table-tbody tr.ant-table-row').first().innerText()).replace(/\s+/g, ' ');
    await p.locator('.ant-modal-footer button.ant-btn-primary').click();
    const t2 = await p.locator('.ant-message-notice-content').first().innerText({ timeout: 15000 });
    await p.waitForTimeout(800);
    const pid = await partId('MT028');
    const pr = await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-02&select=unit_price,currency,effective_from,supplier_id,factory_id`);
    log(`[05-UI] price with a real Excel date cell: preview "${shown}", toast "${t2}", DB ${JSON.stringify(pr.map((x) => ({ ...x, factory_id: x.factory_id === fac.ALT ? 'ALT' : x.factory_id })))}`);
    await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-02`, { method: 'DELETE' });
    log(`        cleaned: ${(await rest(`part_prices?part_id=eq.${pid}&effective_from=eq.2001-12-02&select=price_id`)).length} left`);
  }
}
await b.close();
