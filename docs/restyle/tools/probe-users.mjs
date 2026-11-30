// Users page texts after moving them to i18n (practice DB). Confirms are cancelled; the status toggle is run twice
// on lee.mt (inactive) so the data ends as it started.
import { chromium } from 'playwright-core';
const [, , BASE, OUT] = process.argv;
const b = await chromium.launch({ executablePath: `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1228/chrome-win64/chrome.exe` });
for (const [scheme, lang] of [['light', 'vi'], ['dark', 'vi'], ['dark', 'ko']]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 100)));
  await p.goto(`${BASE}/login`);
  await p.fill('input[autocomplete="email"]', 'admin@example.com');
  await p.fill('input[autocomplete="current-password"]', 'restyle-local-1');
  await p.click('button[type="submit"]');
  await p.waitForURL(`${BASE}/`);
  if (lang === 'vi') await p.locator('.app-top .ant-segmented-item', { hasText: 'VI' }).first().click();
  await p.evaluate(() => { window.history.pushState({}, '', '/users'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await p.waitForSelector('.ant-table-tbody tr.ant-table-row', { timeout: 15000 });
  await p.waitForTimeout(600);
  const heads = (await p.locator('.ant-table-thead th').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
  const headerBtns = await p.locator('.page-h button').allInnerTexts();
  const row = p.locator('.ant-table-tbody tr.ant-table-row', { hasText: 'lee.mt' });
  const rowBtns = await row.locator('button').allInnerTexts();
  const aria = await p.locator('.react-resizable-handle').first().getAttribute('aria-label');
  // header cuts in this table
  const cuts = await p.evaluate(() => [...document.querySelectorAll('.ant-table-thead th, .page-h button, .ant-table-tbody button')]
    .filter((el) => el.scrollWidth > el.clientWidth + 8).map((el) => el.textContent.trim()));
  console.log(`\n${scheme} ${lang}: headers=${JSON.stringify(heads)}\n  header buttons=${JSON.stringify(headerBtns)} lee.mt buttons=${JSON.stringify(rowBtns)} resize aria="${aria}" cut=${JSON.stringify(cuts)}`);
  await p.screenshot({ path: `${OUT}/users-${scheme}-${lang}.png` });

  // activate-all question (cancelled)
  await p.locator('.page-h button').first().click();
  await p.waitForSelector('.ant-modal-confirm-title', { state: 'visible' });
  const q = await p.evaluate(() => [document.querySelector('.ant-modal-confirm-title').textContent, document.querySelector('.ant-modal-confirm-content').textContent, getComputedStyle(document.querySelector('.ant-modal-confirm .ant-modal-content')).backgroundColor]);
  await p.screenshot({ path: `${OUT}/users-${scheme}-${lang}-activate-all.png` });
  await p.locator('.ant-modal-confirm-btns button').first().click(); // "no"
  await p.waitForSelector('.ant-modal-confirm', { state: 'hidden' });
  // delete question for lee.mt (cancelled)
  await row.locator('button.ant-btn-dangerous').click();
  await p.waitForSelector('.ant-modal-confirm-title', { state: 'visible' });
  const dq = await p.evaluate(() => [document.querySelector('.ant-modal-confirm-title').textContent, document.querySelector('.ant-modal-confirm-content').textContent]);
  await p.locator('.ant-modal-confirm-btns button').first().click();
  await p.waitForSelector('.ant-modal-confirm', { state: 'hidden' });
  console.log(`  activate-all question=${JSON.stringify(q)}\n  delete question=${JSON.stringify(dq)}`);

  // add-user form labels (cancelled)
  await p.locator('.page-h button.ant-btn-primary').click();
  await p.waitForSelector('.ant-modal-title', { state: 'visible' });
  await p.waitForTimeout(400);
  const labels = (await p.locator('.ant-modal .ant-form-item-label label').allInnerTexts()).map((s) => s.trim());
  const placeholders = await p.locator('.ant-modal input[placeholder], .ant-modal .ant-select-selection-placeholder').evaluateAll((els) => els.map((e) => e.getAttribute('placeholder') ?? e.textContent));
  await p.screenshot({ path: `${OUT}/users-${scheme}-${lang}-form.png` });
  await p.locator('.ant-modal-footer button').first().click();
  await p.waitForTimeout(400);
  console.log(`  form labels=${JSON.stringify(labels)}\n  placeholders=${JSON.stringify(placeholders)}`);

  // status toggle on lee.mt: activate then deactivate again (data ends unchanged)
  if (scheme === 'light') {
    const msgs = [];
    for (let i = 0; i < 2; i++) {
      await row.locator('button').nth(1).click();
      await p.waitForSelector('.ant-message-notice-content', { timeout: 8000 });
      msgs.push(await p.locator('.ant-message-notice-content').last().innerText());
      await p.waitForFunction(() => !document.querySelector('.ant-message-notice'), null, { timeout: 10000 });
      await p.waitForTimeout(500);
    }
    console.log(`  status toggle messages=${JSON.stringify(msgs)} lee.mt status now="${(await row.locator('td').nth(5).innerText()).trim()}"`);
  }
  console.log(`  page errors=${errs.length}`);
  await ctx.close();
}
await b.close();
