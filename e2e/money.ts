/**
 * Insurance and salaries, followed through every person who touches them, on a phone and on a computer.
 * Start a fresh demo server first, then: BASE=http://localhost:4000 npm run test:money
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { button, enter, fill, finish, menu, sees, snap, step, tab } from './kit.js';

const small = [390, 844] as const, big = [1360, 850] as const;
const more = async (p: Page, name: string) => { if (await menu(p, name).count()) await tab(p, name); else { await button(p, 'More').click(); await button(p, name).click(); } };
const dialog = (p: Page) => p.getByRole('dialog');
/** The desk on a phone and the companies on a computer. The other walk has them the other way round. */
const [neha, farida, mohit, imran] = await Promise.all([enter('Neha', ...small), enter('Farida', ...big), enter('Mohit', ...big), enter('Imran', ...small)]);

await step('the desk sends a new claim, the company asks a question and approves less, and nobody types an answer in', async () => {
  await snap(neha, 'm-claims'); await sees(neha, 'Money to collect'); await button(neha, /^Harish Patil/).click(); await fill(neha, 'Amount asked for', '60000'); await snap(neha, 'm-claim-send'); await button(neha, 'Send claim').click(); await sees(neha, 'Waiting for the company’s answer');
  await button(mohit, /^Harish Patil/).click(); await mohit.getByRole('radio', { name: 'Ask a question' }).click(); await fill(mohit, 'Your question', 'How large is the stone?'); await snap(mohit, 'm-company-ask'); await button(mohit, 'Send question').click();
  await sees(neha, 'How large is the stone?'); await fill(neha, 'Reply', '9 mm, seen on the ultrasound'); await button(neha, 'Send reply').click();
  await sees(mohit, '9 mm, seen on the ultrasound'); await mohit.getByRole('radio', { name: 'Approve' }).click(); await fill(mohit, 'Approved amount', '45000'); await fill(mohit, 'Why is it lower?', 'Package rate for this operation'); await snap(mohit, 'm-company-claim'); await button(mohit, 'Approve ₹45,000').click();
  await sees(neha, 'First approval received, ₹45,000');
});
await step('the treatment costs more, so the desk asks again before the patient goes home', async () => {
  await button(neha, 'Treatment costs more').click(); await fill(neha, 'New total', '70000'); await fill(neha, 'Why it costs more', 'A stent is needed'); await snap(neha, 'm-more'); await button(neha, 'Ask for more').click(); await sees(neha, 'More asked for, ₹70,000');
  await sees(mohit, 'A stent is needed'); await button(mohit, 'Approve ₹70,000').click(); await sees(neha, 'First approval received, ₹70,000'); await button(neha, 'Back').click();
});
await step('the company says no: the family reads why and what they can do, in their own language too', async () => {
  await button(farida, /^Suresh Kumar/).click(); await farida.getByRole('radio', { name: 'Refuse' }).click(); await fill(farida, 'Reason', 'Practice only: this illness is not in the policy'); await button(farida, 'Refuse this claim').click(); await snap(farida, 'm-refuse'); await button(farida, 'Press again to refuse').click(); await sees(farida, 'Not approved'); await button(farida, 'Back').click();
  const divya = await enter('Divya', ...small); await tab(divya, 'Bill'); await sees(divya, 'The insurer said no. What you can do'); await sees(divya, /grievance officer/); assert.equal(await button(divya, '155255').getAttribute('href'), 'tel:155255'); await snap(divya, 'm-refused'); await divya.context().close();
  await button(neha, /^Suresh Kumar/).click(); await sees(neha, /Practice only/); await button(neha, 'Back').click();
});
await step('the company pays many claims with one reference, and less for one of them', async () => {
  await tab(farida, 'Payments'); await sees(farida, 'To pay'); await snap(farida, 'm-payouts'); await button(farida, 'Pay less: Latha Rao').click(); await fill(farida, 'Amount you allow', '5000'); await fill(farida, 'Why is it lower?', 'Nursing charge above the agreed rate'); await snap(farida, 'm-pay-less'); await dialog(farida).getByRole('button', { name: 'Pay ₹4,500', exact: true }).click(); await sees(farida, 'Paid less than approved');
  await button(neha, /^Latha Rao/).click(); await sees(neha, /is still missing/); await button(neha, 'Remind the insurer').click(); await sees(neha, 'Reminder about the money'); await snap(neha, 'm-short');
  await button(farida, 'Pay the rest: Latha Rao').click(); await sees(neha, 'Insurer paid the rest'); await button(neha, 'Back').click();
  if (await button(farida, /^Pay \d+ claims? together$/).count()) { await button(farida, /^Pay \d+ claims? together$/).click(); await button(farida, /^Yes, pay ₹/).click(); await sees(farida, 'Nothing to pay. Approved claims appear here'); } await snap(farida, 'm-paid');
});
await step('a company that is not connected is recorded by hand, with tax and a short payment', async () => {
  const hand = neha.getByRole('link').filter({ hasText: /ICICI|Niva|Care Health|New India/ }).filter({ hasText: 'Waiting for money' }).first(); if (!await hand.count()) return console.log('     none is waiting for money today');
  await hand.click(); await sees(neha, 'Money from the insurer'); const box = neha.getByRole('textbox', { name: 'Reached the bank', exact: true }), all = Number(await box.inputValue()); await box.fill(String(all - 1500)); await fill(neha, 'Tax taken at source (TDS), optional', '1000'); await sees(neha, '₹500 is missing'); await fill(neha, 'Why did they pay less?', 'Gloves'); await fill(neha, 'Bank reference', 'UTR-100'); await snap(neha, 'm-by-hand'); await button(neha, 'Record payment').click(); await sees(neha, '₹500 is still missing');
  await fill(neha, 'Bank reference, or why you give it up', 'Too small to argue'); await button(neha, 'Give it up').click(); await button(neha, 'Yes, give up ₹500').click(); await sees(neha, 'Missing amount given up'); await button(neha, 'Back').click();
});
await step('the insurers list says which ones are connected in the sample', async () => { await more(neha, 'Insurers'); await sees(neha, 'Connected, sample'); await snap(neha, 'm-insurers'); });
await step('salary rules, live figures, and PF, ESI and tax after the chairman agrees', async () => {
  await more(imran, 'Salaries'); await sees(imran, 'To pay on top of salaries'); await snap(imran, 'm-salaries'); await button(imran, 'Salary rules').click(); await sees(imran, /accountant to confirm/); await snap(imran, 'm-rules'); await dialog(imran).getByRole('button', { name: 'Save', exact: true }).click(); await dialog(imran).waitFor({ state: 'detached' });
  await button(imran, /^Dr Arjun Rao/).click(); await sees(imran, 'Income tax (TDS)'); await fill(imran, 'Unpaid days', '1'); await dialog(imran).getByText('Unpaid days').nth(1).waitFor(); await fill(imran, 'Income tax for the month (optional)', '9000'); await dialog(imran).getByText('−₹9,000').waitFor(); await snap(imran, 'm-salary'); await dialog(imran).getByRole('button', { name: 'Save', exact: true }).click(); await dialog(imran).waitFor({ state: 'detached' });
  await button(imran, 'Send to the chairman').click(); await button(imran, /^Yes, ₹/).click(); await sees(imran, 'Waiting for the chairman');
  const chair = await enter('Raghunath', ...big); await tab(chair, 'Approvals'); await sees(chair, /PF, ESI and tax to pay as well/); await snap(chair, 'm-approve'); await button(chair, /^Approve ₹\d{1,2},\d\d,\d{3}$/).last().click(); await sees(chair, 'Approved'); await chair.context().close();
  await button(imran, 'Mark all as paid').click(); await button(imran, 'Yes, everyone is paid').click(); await button(imran, 'Mark PF, ESI and tax as paid').click(); await button(imran, /^Yes, ₹.* is paid$/).click(); await sees(imran, /Marked as paid and added to Spending/); await snap(imran, 'm-dues');
  const doctor = await enter('Dr Arjun', ...small); await more(doctor, 'My work'); await button(doctor, new RegExp('^' + new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }))).click(); const slip = doctor.frameLocator('iframe'); await slip.getByText('Provident fund (PF)').first().waitFor(); await slip.getByText('Income tax (TDS)').waitFor(); await snap(doctor, 'm-payslip'); await doctor.context().close();
});
await finish('Insurance and salaries');
