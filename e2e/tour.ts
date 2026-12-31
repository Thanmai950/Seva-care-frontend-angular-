/** Opens every tab as every sample person and saves a picture of each, to look at. Also reports sideways scrolling and small touch targets. */
import { chromium } from 'playwright-core';
const base = process.env.BASE ?? 'http://localhost:4000', shots = process.env.SHOTS ?? 'tour';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
if (process.env.OUTSIDE !== '0') for (const kind of ['phone', 'desk']) { const [width, height] = kind === 'phone' ? [390, 844] : [1360, 850], p = await (await browser.newContext({ viewport: { width, height } })).newPage(); for (const at of ['', 'signin', 'record']) { await p.goto(`${base}/${at}`); await p.waitForTimeout(900); await p.screenshot({ path: `${shots}/0-${kind}-${at || 'welcome'}.png`, fullPage: true }); } await p.context().close(); }
const people: [string, 'phone' | 'tablet' | 'desk'][] = [['Divya', 'phone'], ['Asha', 'phone'], ['Lakshmi', 'phone'], ['Manju', 'phone'], ['Dr Meera', 'tablet'], ['Dr Arjun', 'phone'], ['Kavya', 'desk'], ['Joseph', 'desk'], ['Neha', 'desk'], ['Ravi', 'desk'], ['Anita', 'desk'], ['Salim', 'phone'], ['Salim', 'desk'], ['Dr Kiran', 'desk'], ['Dr Leela', 'tablet'], ['Suresh', 'phone'], ['Imran', 'desk'], ['Imran', 'phone'], ['Raghunath', 'phone'], ['Sudha', 'desk']];
const size = { phone: { width: 390, height: 844 }, tablet: { width: 1024, height: 768 }, desk: { width: 1360, height: 850 } };
for (const [name, kind] of people) {
  const page = await (await browser.newContext({ viewport: size[kind], timezoneId: 'Asia/Kolkata' })).newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => console.log(name, 'ERROR', e.message));
  await page.goto(base + '/signin'); await page.getByRole('button', { name: 'Choose a sample login' }).click(); await page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await page.getByRole('textbox', { name: /OTP sent to/ }).waitFor(); await page.getByRole('button', { name: 'Verify & Enter', exact: true }).click(); await page.waitForTimeout(700);
  const seen = async (label: string) => {
    await page.waitForTimeout(600); const more = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight; }); if (more > 0) await page.setViewportSize({ width: size[kind].width, height: Math.min(2400, size[kind].height + more) }); await page.waitForTimeout(150); await page.screenshot({ path: `${shots}/${name.replace(/\W/g, '')}-${kind}-${label.replace(/\W/g, '')}.png` });
    const bad = await page.evaluate(() => { const w = innerWidth, out: string[] = []; if (document.documentElement.scrollWidth > w + 1) out.push('page scrolls sideways');
      for (const e of document.querySelectorAll('button,a,[role=radio],[role=checkbox],[role=switch],input,textarea')) { const r = e.getBoundingClientRect(); if (r.width && r.height && (r.height < 40 || r.width < 40)) out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${(e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 30)}`); if (r.width && r.right > w + 1) out.push('cut off: ' + (e.textContent ?? '').slice(0, 30)); }
      return [...new Set(out)].slice(0, 6); });
    await page.setViewportSize(size[kind]); if (bad.length) console.log(name, kind, label, bad.join(' | '));
  };
  await page.screenshot({ path: `${shots}/${name.replace(/\W/g, '')}-${kind}-first.png` });
  await page.getByRole('button', { name: 'Got it', exact: true }).click(); await page.waitForTimeout(200);
  const tabs = await page.getByRole('navigation').getByRole('link').allInnerTexts();
  await seen(tabs[0]?.trim() || 'home');
  for (const t of tabs.slice(1)) { if (t.trim() === 'More') continue; await page.getByRole('navigation').getByRole('link', { name: t.trim(), exact: true }).click(); await seen(t.trim()); }
  if (await page.getByRole('button', { name: 'More', exact: true }).count()) { await page.getByRole('button', { name: 'More', exact: true }).click(); await page.waitForTimeout(400); const rest = (await page.getByRole('dialog').getByRole('link').allInnerTexts()).map(x => x.trim()).filter(Boolean); await page.getByRole('button', { name: 'Close', exact: true }).click(); await page.waitForTimeout(300);
    for (const t of rest) { await page.getByRole('button', { name: 'More', exact: true }).click(); await page.getByRole('dialog').getByRole('link', { name: t, exact: true }).click(); await seen(t); } }
  await page.context().close();
}
await browser.close();
