/** One browser, several people signed in at once, and an accessibility check on every picture. Used by each walk through the app. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, type Page } from 'playwright-core';

export const base = process.env.BASE ?? 'http://localhost:4000'; const shots = process.env.SHOTS;
export const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
export const problems: string[] = [];
export async function enter(name: string, width: number, height: number) {
  const page = await (await browser.newContext({ viewport: { width, height }, timezoneId: 'Asia/Kolkata' })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d|ERR_(INTERNET_DISCONNECTED|FAILED)/.test(m.text())) problems.push(`${name}: ${m.text().slice(0, 200)}`); });
  await page.goto(base + '/signin'); await signIn(page, name);
  return page;
}
/** Pressing a sample person fills in their number and the code, then Verify & Enter is the same as for anyone. */
export const signIn = async (p: Page, name: string) => { await button(p, 'Choose a sample login').click(); await p.getByRole('dialog').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await p.getByRole('textbox', { name: /OTP sent to/ }).waitFor(); await button(p, 'Verify & Enter').click(); await p.getByRole('navigation').first().waitFor(); };
export const button = (p: Page, name: string | RegExp) => { const how = { name, exact: typeof name === 'string' }; return p.getByRole('button', how).or(p.getByRole('link', how)); };
export const menu = (p: Page, name: string) => p.getByRole('navigation').getByRole('link', { name, exact: true });
/** On a phone a family finds Bill, Help and Family on Home and in Profile, not in the bar at the bottom. */
export const tab = async (p: Page, name: string) => { if (!await menu(p, name).count()) await menu(p, 'Home').click(); await menu(p, name).first().click(); };
export const fill = (p: Page, label: string, v: string) => p.getByRole('textbox', { name: label, exact: true }).fill(v);
export const sees = (p: Page, text: string | RegExp) => p.getByText(text).first().waitFor();
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** Checks the screen against WCAG 2.1 A and AA rules that a machine can test. */
const access = async (p: Page, n: string) => {
  await p.evaluate(axe);
  const found = await p.evaluate(() => (globalThis as any).axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then((r: any) => r.violations.map((v: any) => `${v.id}: ${v.nodes.slice(0, 2).map((x: any) => x.html.slice(0, 160) + ' ' + (x.any[0]?.message ?? '')).join(' | ')} (${v.nodes.length})`)));
  for (const f of found as string[]) problems.push(`accessibility, ${n}: ${f}`);
};
export const snap = async (p: Page, n: string) => { await p.waitForTimeout(500); await access(p, n); if (shots) { await p.screenshot({ path: `${shots}/${n}.png` }); } };
export const step = async (name: string, f: () => Promise<void>) => { const t = Date.now(); try { await f(); console.log(`ok   ${name} (${Date.now() - t} ms)`); } catch (e) { console.log(`FAIL ${name}`); if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }); throw e; } };

/** The end of a walk: anything the browser or the accessibility check complained about fails it. */
export const finish = async (name: string) => { assert.deepEqual([...new Set(problems)], []); await browser.close(); console.log(`${name} passed`); };
