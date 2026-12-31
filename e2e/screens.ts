/**
 * Walks the real app in a browser, against a running demo server, with several people signed in at once.
 * Start the server first: npm run demo. Then: BASE=http://localhost:4000 npm run test:screens
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, type Page } from 'playwright-core';

const base = process.env.BASE ?? 'http://localhost:4000', shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const problems: string[] = [];
async function enter(name: string, width: number, height: number) {
  const page = await (await browser.newContext({ viewport: { width, height }, timezoneId: 'Asia/Kolkata' })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${name}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d|ERR_(INTERNET_DISCONNECTED|FAILED)/.test(m.text())) problems.push(`${name}: ${m.text().slice(0, 200)}`); });
  await page.goto(base + '/signin'); await signIn(page, name);
  return page;
}
/** Pressing a sample person fills in their number and the code, then Verify & Enter is the same as for anyone. */
const signIn = async (p: Page, name: string) => { await button(p, 'Choose a sample login').click(); await p.getByRole('dialog').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await p.getByRole('textbox', { name: /OTP sent to/ }).waitFor(); await button(p, 'Verify & Enter').click(); await p.getByRole('navigation').first().waitFor(); };
const button = (p: Page, name: string | RegExp) => { const how = { name, exact: typeof name === 'string' }; return p.getByRole('button', how).or(p.getByRole('link', how)); };
const menu = (p: Page, name: string) => p.getByRole('navigation').getByRole('link', { name, exact: true });
/** On a phone a family finds Bill, Help and Family on Home and in Profile, not in the bar at the bottom. */
const tab = async (p: Page, name: string) => { if (!await menu(p, name).count()) await menu(p, 'Home').click(); await menu(p, name).first().click(); };
const fill = (p: Page, label: string, v: string) => p.getByRole('textbox', { name: label, exact: true }).fill(v);
const sees = (p: Page, text: string | RegExp) => p.getByText(text).first().waitFor();
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** Checks the screen against WCAG 2.1 A and AA rules that a machine can test. */
const access = async (p: Page, n: string) => {
  await p.evaluate(axe);
  const found = await p.evaluate(() => (globalThis as any).axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then((r: any) => r.violations.map((v: any) => `${v.id}: ${v.nodes.slice(0, 2).map((x: any) => x.html.slice(0, 160) + ' ' + (x.any[0]?.message ?? '')).join(' | ')} (${v.nodes.length})`)));
  for (const f of found as string[]) problems.push(`accessibility, ${n}: ${f}`);
};
const snap = async (p: Page, n: string) => { await p.waitForTimeout(500); await access(p, n); if (shots) { await p.screenshot({ path: `${shots}/${n}.png` }); } };
const step = async (name: string, f: () => Promise<void>) => { const t = Date.now(); try { await f(); console.log(`ok   ${name} (${Date.now() - t} ms)`); } catch (e) { console.log(`FAIL ${name}`); if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }); throw e; } };

const [divya, arun, neha, nurse, support] = await Promise.all([enter('Divya', 390, 844), enter('Arun', 390, 844), enter('Neha', 1360, 850), enter('Lakshmi', 390, 844), enter('Manju', 390, 844)]);

const health = await enter('Suresh', 390, 844);
await step('a patient sees their health since birth, adds an old vaccine and shares it for a day', async () => {
  await snap(health, 'home'); await tab(health, 'Records'); await snap(health, 'health'); await button(health, 'Since birth').click(); await sees(health, 'Records from'); await health.getByRole('radio', { name: 'Vaccines', exact: true }).click(); await snap(health, 'life');
  await button(health, 'Add an old record').click(); await health.getByRole('radio', { name: 'Vaccine', exact: true }).click(); await fill(health, 'Name', 'Flu vaccine'); await health.getByLabel('Date', { exact: true }).fill('2025-10-04'); await fill(health, 'Hospital or clinic', 'Lakeside Clinic'); await snap(health, 'life-add'); await button(health, 'Save').click(); await sees(health, 'Added to the record'); await sees(health, 'Flu vaccine');
  await button(health, 'Bring from a hospital').click(); await health.getByRole('radio', { name: 'City Care Hospital', exact: true }).click(); await fill(health, 'Code from that hospital', '11111-11111'); await snap(health, 'bring'); await button(health, 'Bring my record').click(); await sees(health, '5 records added'); await snap(health, 'brought'); await health.getByRole('dialog').getByRole('button', { name: 'Got it', exact: true }).click(); await sees(health, 'Sent by the hospital');
  await button(health, 'Share with a hospital').click(); await fill(health, 'Which hospital or doctor?', 'City Heart Centre'); await snap(health, 'share'); await button(health, 'Get a code').click(); const code = await health.getByText(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/).innerText(); await snap(health, 'share-code'); await button(health, 'Got it').last().click();
  const other = await (await browser.newContext({ viewport: { width: 1100, height: 850 }, timezoneId: 'Asia/Kolkata' })).newPage(); other.setDefaultTimeout(8000); await other.goto(base + '/record'); await snap(other, 'record-code'); await fill(other, 'Code from the patient', code.toLowerCase()); await fill(other, 'Your name and hospital', 'Dr Nisha Paul, City Heart Centre'); await button(other, 'Open the record').click(); await sees(other, 'Flu vaccine'); await snap(other, 'record-open');
  await health.getByText(/Opened by Dr Nisha Paul/).waitFor({ timeout: 35000 }); await button(health, /^Stop now/).click(); await sees(health, 'Ended'); await snap(health, 'share-stopped'); await button(health, 'Close').click();
  await other.reload(); await fill(other, 'Code from the patient', code); await fill(other, 'Your name and hospital', 'Dr Nisha Paul'); await button(other, 'Open the record').click(); await sees(other, /This code does not work/); await other.context().close();
});
await step('a patient books a doctor and gets a token with what to bring', async () => {
  await tab(health, 'Book'); await snap(health, 'book'); await button(health, /^Dr Vikram Shetty/).or(health.getByRole('radio', { name: /Dr Vikram Shetty/ })).first().click(); await health.getByRole('radiogroup', { name: 'Choose a day' }).getByRole('radio').nth(1).click(); await fill(health, 'What is the problem? (optional)', 'Yearly check'); await snap(health, 'book-day'); await button(health, 'Get a token').click(); await sees(health, 'What to bring'); await snap(health, 'booked');
  await tab(health, 'Profile'); await sees(health, 'Latest readings'); await snap(health, 'profile');
});
await step('an emergency: 108, the nearest ambulance, the desk, the driver, the team at the door', async () => {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata' })).newPage(); p.setDefaultTimeout(8000); await p.goto(base + '/signin'); await button(p, 'Emergency help').click(); assert.equal(await button(p, 'Call 108').getAttribute('href'), 'tel:108'); await sees(p, 'Hospitals near you'); await sees(p, 'City Care Hospital'); await snap(p, 'sos'); await p.context().close();
  await tab(health, 'Home'); await button(health, /^Emergency help/).click(); await health.getByRole('radio', { name: 'Chest pain', exact: true }).click(); await sees(health, /Loosen tight clothes/); await sees(health, 'Your location is added'); await fill(health, 'Address and landmark', '12, Lake Road, near the temple'); await snap(health, 'emergency');
  await button(health, 'Send the nearest ambulance').click(); await button(health, 'Press again to send').click(); await sees(health, 'Rekha Hospital has your request'); await snap(health, 'emergency-asked');
  const front = await enter('Kavya', 1360, 850); await tab(front, 'Ambulance'); await snap(front, 'ambulance'); await button(front, 'Choose an ambulance for Suresh Kumar').first().click(); await snap(front, 'ambulance-send'); await button(front, 'Send the ambulance').click(); await sees(front, 'The driver has the trip');
  await sees(health, 'An ambulance is chosen'); await sees(health, 'KA 05 AB 2204');
  const driver = await enter('Basava', 390, 844); await snap(driver, 'trips'); await button(driver, 'Start the trip').click(); await sees(health, 'The ambulance is coming'); await snap(health, 'emergency-coming'); await button(driver, 'I am with the patient').click();
  await button(driver, /^Tell the hospital/).click(); await driver.getByRole('radio', { name: 'Yes', exact: true }).click(); await driver.getByRole('radio', { name: 'With difficulty', exact: true }).click(); await fill(driver, 'Oxygen % (optional)', '91'); await snap(driver, 'trip-state'); await button(driver, 'Send').click(); await sees(driver, 'The hospital knows'); await button(driver, 'Patient is inside, go').click();
  const ward = await enter('Dr Arjun', 390, 844); await button(ward, 'More').click(); await button(ward, 'Ambulance').click(); await sees(ward, /oxygen 91%/); await snap(ward, 'ambulance-in'); await button(ward, 'Team ready for Suresh Kumar').click(); await ward.getByRole('radio', { name: 'Emergency bed 1', exact: true }).click(); await snap(ward, 'ambulance-ready'); await button(ward, 'Team ready').last().click(); await ward.context().close();
  await sees(driver, 'Come to Emergency bed 1'); await sees(health, 'The team is waiting at Emergency bed 1'); await fill(driver, 'Km with the patient', '6'); await button(driver, 'We have arrived').click(); await sees(driver, /^1 trips finished today/); await driver.context().close();
  await sees(health, 'Fare ₹1,500'); await button(front, 'Collect the fare of Suresh Kumar').first().click(); await front.getByRole('radio', { name: 'UPI', exact: true }).click(); await button(front, 'Mark as paid').click(); await sees(health, 'Fare ₹1,500, paid'); await snap(health, 'emergency-done'); await sees(front, /^Finished today/);
  await button(front, 'Book for a caller').click(); await fill(front, 'Phone of the caller', '9876512345'); await fill(front, 'Address and landmark', 'Bus stand, platform 4'); await front.getByRole('radio', { name: 'Accident or bleeding', exact: true }).click(); await snap(front, 'ambulance-caller'); await button(front, 'Add as an emergency').click(); await sees(front, 'Name not known, accident or bleeding'); await button(front, 'Cancel the trip of Name not known').click(); await fill(front, 'Reason', 'The caller found a taxi'); await button(front, 'Cancel this trip').click(); await sees(front, 'Every request has an ambulance'); await front.context().close();
});
await step('an ambulance is booked for later, and another hospital sends one', async () => {
  await button(health, /^Book an ambulance/).click(); await health.getByRole('radio', { name: 'Home to hospital', exact: true }).click(); await health.getByRole('dialog').getByRole('textbox', { name: 'Address and landmark' }).fill('12, Lake Road'); await snap(health, 'ambulance-later'); await button(health, 'Book the ambulance').click(); await sees(health, 'Request sent');
  await health.getByRole('radio', { name: /^City Care Hospital/ }).click(); await button(health, 'Send from City Care Hospital').click(); await button(health, 'Press again to send').click(); await sees(health, 'City Care Hospital has your request'); await button(health, 'Cancel the ambulance').first().click(); await button(health, 'Press again to cancel').click(); await sees(health, 'Send the nearest ambulance');
});
await step('a phone opens on the sign-in; the hospital is one press away', async () => {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata' })).newPage(); p.setDefaultTimeout(8000); await p.goto(base); await p.getByRole('textbox', { name: 'Mobile number' }).waitFor(); await snap(p, 'phone-signin');
  await button(p, /^About /).click(); await sees(p, 'Enter as'); await snap(p, 'phone-about'); await button(p, 'Continue to Sign In').click(); await fill(p, 'Mobile number', '98765 40001'); await button(p, 'Send OTP').click(); const code = p.getByRole('textbox', { name: /OTP sent to/ }); await code.fill('111111'); await button(p, 'Verify & Enter').click(); await sees(p, /code is not right/); await code.fill('123456'); await button(p, 'Verify & Enter').click(); await p.waitForURL(/register/); await snap(p, 'phone-register');
  await p.reload(); await p.waitForURL(/register/); await p.context().close();
});
await step('signing in with a password, and changing it', async () => {
  const p = await (await browser.newContext({ viewport: { width: 1360, height: 850 }, timezoneId: 'Asia/Kolkata' })).newPage(); p.setDefaultTimeout(8000); await p.goto(base); await snap(p, 'welcome'); await p.goto(base + '/signin'); await p.getByRole('radio', { name: 'Password' }).click(); await button(p, 'Choose a sample login').click(); await snap(p, 'sample-logins'); await button(p, /^Dr Vikram/).click(); await snap(p, 'signin-password');
  await fill(p, 'Password', 'wrong-one'); await button(p, 'Verify & Enter').click(); await sees(p, /password is not right/); await fill(p, 'Password', 'Seva@123'); await button(p, 'Verify & Enter').click(); await p.getByRole('navigation').first().waitFor();
  await button(p, 'Your account, Dr Vikram Shetty').click(); await p.getByRole('dialog').getByRole('button', { name: 'Set a password', exact: true }).click(); await fill(p, 'New password', 'My-heart-7788'); await snap(p, 'password'); await button(p, 'Save password').click(); await sees(p, 'Password saved'); await p.context().close();
});
await step('attender without health access has no Records tab', async () => { assert.equal(await menu(arun, 'Records').count(), 0); });
await step('family sees who they wait for and reminds them', async () => { await sees(divya, 'Waiting for: Insurance company'); await button(divya, 'Remind them').click(); await sees(divya, 'Reminder sent'); });
await step('insurance desk records the final approval', async () => {
  await button(neha, /^Suresh Kumar/).click(); await fill(neha, 'Approved amount', '68000'); await fill(neha, 'Approval number', 'FA-2207'); await snap(neha, 'claim'); await button(neha, 'Record approval').click(); await sees(neha, 'Final approval received, ₹68,000');
});
await step('family’s phone changes by itself, then they split the bill', async () => {
  await sees(divya, 'Your turn: pay the bill'); await snap(divya, 'turn'); await tab(divya, 'Bill'); await sees(divya, 'Confirmed by the insurer'); await button(divya, 'Split with family').click(); await divya.getByRole('checkbox', { name: 'Suresh Kumar' }).click(); await snap(divya, 'split'); await button(divya, 'Send shares').click(); await sees(divya, /Your share is/);
});
for (const [who, name] of [[divya, 'Divya'], [arun, 'Arun']] as const) await step(`${name} pays their share`, async () => {
  if (name === 'Arun') await tab(arun, 'Bill'); await sees(who, /Your share is/); await button(who, /^Pay ₹/).first().click(); await sees(who, 'Pay your share'); await who.getByRole('dialog').getByRole('button', { name: /^Pay ₹/ }).click(); await snap(who, 'pay-' + name); await button(who, 'Complete practice payment').click(); await sees(who, /Receipt R/);
});
await step('gate code appears; nurse uses it; bed goes for cleaning', async () => {
  await tab(divya, 'Home'); await sees(divya, 'Ready to go home'); await snap(divya, 'gate'); const code = await divya.getByText(/^\d{4}$/).first().innerText();
  await button(nurse, /P02 Suresh Kumar/).click(); await button(nurse, 'Patient is leaving').click(); await fill(nurse, 'Gate code', code); await button(nurse, 'Confirm').click(); await sees(nurse, 'Bed sent for cleaning');
  await sees(support, 'Private rooms, P02'); await snap(support, 'tasks');
});
await step('support worker takes and finishes the cleaning', async () => {
  const card = support.locator('article').filter({ hasText: 'Private rooms, P02' }); await card.getByRole('button', { name: 'I will do it' }).click(); await button(support, 'Done').first().click(); await sees(support, '1 done today');
});

const [doctor, pharmacy, lab, asha, desk, billing, admin] = await Promise.all([enter('Dr Arjun', 1024, 768), enter('Ravi', 1360, 850), enter('Anita', 1360, 850), enter('Asha', 390, 844), enter('Kavya', 1360, 850), enter('Joseph', 1360, 850), enter('Imran', 1360, 850)]);
await step('doctor on a tablet: allergy stop, medicine, test, finish', async () => {
  await button(doctor, 'Medicine').click(); await button(doctor, /Metformin/).click(); await button(doctor, 'Place order').click(); await sees(doctor, 'Metformin 500 mg');
  await button(doctor, 'Test').click(); await button(doctor, /Blood sugar/).click(); await button(doctor, 'Place order').click(); await doctor.getByRole('dialog').waitFor({ state: 'detached' });
  await button(doctor, 'Finish visit').click(); await fill(doctor, 'What was found', 'Sugar is a little high'); await snap(doctor, 'finish'); await button(doctor, 'Finish').click(); await button(doctor, 'Prescription').click(); await doctor.frameLocator('iframe').getByText('Sugar is a little high').waitFor(); await snap(doctor, 'prescription'); await button(doctor, 'Close').click(); await sees(asha, /2 ahead of you/); await snap(doctor, 'doctor');
  await button(doctor, /T01 Faisal Khan/).click(); await sees(doctor, 'Allergic to nsaid'); await button(doctor, 'Medicine').click(); await button(doctor, /Ibuprofen/).click(); await button(doctor, 'Place order').click(); await sees(doctor, /patient is allergic to nsaid/); await snap(doctor, 'allergy'); await button(doctor, 'Close').click();
});
await step('pharmacy and lab finish; reception takes the payment', async () => {
  await button(pharmacy, 'Given out: Metformin 500 mg for Prakash Iyer').click(); await button(lab, 'Sample taken: Blood sugar, fasting for Prakash Iyer').click(); await sees(lab, 'Write this on the tube'); await button(lab, 'Done').click(); await button(lab, 'Enter values: Blood sugar, fasting for Prakash Iyer').click(); await fill(lab, 'Fasting sugar, mg/dL', '142'); await sees(lab, 'High'); await button(lab, 'Send report').click(); await sees(lab, /^Sent to the doctor/);
  await button(billing, /^Prakash Iyer/).click(); await button(billing, 'Take payment').click(); await button(billing, 'Payment received').click(); await sees(billing, 'Payment recorded'); await snap(billing, 'bill-desk');
});
await step('patient asks for water; support sees it', async () => { await tab(asha, 'Help'); await button(asha, 'Water').click(); await sees(asha, /Asked/); await sees(support, 'Asha Menon'); });
await step('front desk registers and admits an insured patient', async () => {
  await button(desk, 'New patient').click(); await fill(desk, 'Full name', 'Test Person'); await fill(desk, 'Mobile number', '9876500001'); await desk.getByLabel('Date of birth', { exact: true }).fill('1980-05-05'); await desk.getByRole('radio', { name: 'Male', exact: true }).click(); await fill(desk, 'Allergies', 'Penicillin'); await button(desk, 'Register').click();
  await desk.getByRole('radio', { name: 'Admit to a bed' }).click(); await fill(desk, 'Bed', 'T03'); await desk.getByRole('radio', { name: /^T03/ }).click(); await desk.getByRole('radio', { name: /Meera/ }).click(); await fill(desk, 'Reason for admission', 'Observation'); await desk.getByRole('switch', { name: 'Has health insurance' }).click(); await desk.getByRole('radio', { name: 'Janata Health Insurance' }).click(); await fill(desk, 'Policy number', 'T-1'); await fill(desk, 'Cover left', '200000'); await snap(desk, 'admit'); await button(desk, 'Admit').click(); await sees(desk, /Admitted/); await neha.getByRole('button', { name: 'Back' }).click(); await sees(neha, 'Test Person');
});
await step('front desk: emergency patient, then their name, then a moved booking', async () => {
  await button(desk, 'Emergency').click(); await fill(desk, 'What happened', 'Fell from a ladder'); await desk.getByRole('radio', { name: 'Female' }).click(); await fill(desk, 'Age, about', '40'); await fill(desk, 'Bed', 'I01'); await desk.getByRole('radio', { name: /^I01/ }).click(); await desk.getByRole('radio', { name: /Meera/ }).click(); await snap(desk, 'emergency'); await button(desk, 'Admit now').click(); await sees(desk, 'Admitted. The doctor has been alerted');
  await button(desk, /Unknown woman/).click(); await sees(desk, /admitted without a name/); await snap(desk, 'unknown'); await fill(desk, 'Full name', 'Gita Pillai'); await fill(desk, 'Mobile number', '9876500009'); await desk.getByLabel('Date of birth', { exact: true }).fill('1986-02-03'); await button(desk, 'Save details').click(); await sees(desk, 'Details saved'); await sees(desk, 'Gita Pillai');
  await tab(desk, 'Bookings'); await button(desk, 'Move booking for Imtiaz Ali').click(); await desk.getByRole('dialog').getByRole('radio').last().click(); await snap(desk, 'move-booking'); await button(desk, 'Move the booking').click(); await sees(desk, 'Booking moved'); await snap(desk, 'bookings');
});
await step('blood bank refuses the wrong group and gives the right one', async () => {
  await tab(lab, 'Blood bank'); await sees(lab, 'Requests, 1'); await snap(lab, 'blood'); await button(lab, 'Give blood to Rukmini Bai').click(); await lab.getByRole('dialog').getByRole('radio', { name: 'O-', exact: true }).click(); const boxes = lab.getByRole('dialog').getByRole('checkbox'); assert.ok((await boxes.allInnerTexts()).every(x => x.includes('O-')));
  await lab.getByRole('dialog').getByRole('radio', { name: 'B+', exact: true }).click(); await boxes.nth(0).click(); await boxes.nth(1).click(); await lab.getByRole('switch', { name: /Crossmatch/ }).click(); await snap(lab, 'blood-give'); await button(lab, 'Give these bags').click(); await sees(lab, 'Given and added to the bill');
});
await step('salaries go to the chairman and come back as payslips', async () => {
  await tab(admin, 'Salaries'); await button(admin, /^Lakshmi Prasad/).click(); await fill(admin, 'Unpaid days', '2'); await fill(admin, 'Add', '1500'); await snap(admin, 'salary-edit'); await button(admin, 'Save').click(); await sees(admin, /2 days unpaid/); await button(admin, 'Send to the chairman').click(); await button(admin, /^Yes, ₹/).click(); await sees(admin, 'Waiting for the chairman'); await snap(admin, 'salaries');
});
await step('admin sees the activity and board figures', async () => { await snap(admin, 'overview'); await tab(admin, 'Activity'); await sees(admin, 'Admitted'); await snap(admin, 'activity'); });
const pick = (p: Page, name: string | RegExp) => p.getByRole('radio', { name, exact: typeof name === 'string' }).click();
await step('insurance desk asks the family for papers; the policy is saved at home', async () => {
  await button(neha, /^Harish Patil/).click(); await sees(neha, /Still missing/); await snap(neha, 'claim-papers'); await button(neha, 'Ask the family').click(); await fill(neha, 'Message (optional)', 'Please bring the card'); await snap(neha, 'claim-ask'); await button(neha, 'Send to the family').click(); await sees(neha, 'Sent to the family');
  await tab(neha, 'Insurers'); await sees(neha, 'Suraksha General Insurance'); await snap(neha, 'insurers');
  await tab(asha, 'Bill'); await sees(asha, 'My insurance'); await button(asha, 'Add policy').click(); await pick(asha, 'Suraksha General Insurance'); await fill(asha, 'Policy number', 'SGI-1'); await fill(asha, 'Cover left', '300000'); await snap(asha, 'policy-form'); await button(asha, 'Save policy').click(); await sees(asha, 'Policy saved'); await snap(asha, 'my-insurance');
});
const [chair, board, meera] = await Promise.all([enter('Raghunath', 1360, 850), enter('Zubeda|^Sudha|^Thomas', 390, 844), enter('Dr Meera', 1024, 768)]);
await step('chairman approves, reads reports and closes a vote', async () => {
  await snap(chair, 'chair-today'); await tab(chair, 'Approvals'); await sees(chair, '₹1,85,000'); await snap(chair, 'approvals'); await button(chair, 'Approve ₹1,85,000').click(); await sees(chair, 'Approved'); await chair.getByText('Salaries', { exact: true }).last().waitFor(); await button(chair, 'See each person').click(); await snap(chair, 'chair-salaries'); await tab(chair, 'Approvals'); await button(chair, /^Approve ₹\d\d,\d\d,/).click(); await sees(chair, 'Approved'); await tab(admin, 'Salaries'); await button(admin, 'Mark all as paid').click(); await button(admin, 'Yes, everyone is paid').click(); await sees(admin, /Marked as paid/);
  await tab(chair, 'Reports'); await sees(chair, 'Money received'); await snap(chair, 'reports'); await tab(chair, 'Votes'); await button(chair, /^For: Buy/).click(); await sees(chair, /1 for|2 for/); await button(chair, /^Close voting/).click(); await sees(chair, /More than half|Voting closed/); await snap(chair, 'votes');
  await tab(chair, 'People'); await sees(chair, 'Imran Sheikh'); await snap(chair, 'people'); await tab(chair, 'Spending'); await sees(chair, 'Lift maintenance'); await snap(chair, 'spending');
});
await step('board member sees totals on a phone', async () => { await tab(board, 'Reports'); await sees(board, 'Totals only, with no patient names.'); await snap(board, 'board-reports'); await tab(board, 'Votes'); await snap(board, 'board-votes'); });
await step('operation: checks, start, finish', async () => {
  await tab(meera, 'Theatre'); await sees(meera, 'Kidney stone removal'); await snap(meera, 'theatre');
  for (const c of ['Right place marked', 'Allergies read out', 'Empty stomach']) { const box = meera.getByRole('checkbox', { name: c + ', Kidney stone removal' }); await box.click(); await meera.getByRole('checkbox', { name: c + ', Kidney stone removal', checked: true }).waitFor(); }
  await button(meera, 'Start operation').click(); await sees(meera, 'Started. The family can see it'); await button(meera, 'Operation finished').click(); await sees(meera, 'Finished and added to the bill');
  await tab(meera, 'Patients'); await button(meera, /Rukmini/).click(); await button(meera, 'Operation').click(); await pick(meera, /^Wound/); await pick(meera, 'Theatre 2'); await snap(meera, 'book-theatre'); await button(meera, 'Close').click();
});
await step('duty, leave and the rota', async () => {
  await button(nurse, 'More').click(); await snap(nurse, 'more'); await button(nurse, 'My work').click(); await sees(nurse, 'Next shifts'); await snap(nurse, 'my-work'); await button(nurse, /^December 2026/).click(); await nurse.frameLocator('iframe').getByText('2 unpaid days of 31').waitFor(); await snap(nurse, 'payslip'); await button(nurse, 'Close').click();
  await tab(admin, 'Rota'); await button(admin, /^Lakshmi/).or(admin.getByText('Lakshmi Prasad')).first().click(); await snap(admin, 'rota-edit'); await pick(admin, 'Night'); await button(admin, 'Save').click(); await sees(admin, 'Rota saved'); await snap(admin, 'rota');
  await tab(admin, 'Setup'); await sees(admin, 'Your hospital is open'); await button(admin, /^Ambulances/).click(); await snap(admin, 'setup-ambulances'); await button(admin, 'Add an ambulance').click(); await fill(admin, 'Number on the plate', 'KA 05 MD 4412'); await button(admin, 'Save').click(); await sees(admin, 'KA 05 MD 4412'); await button(admin, 'Save prices and place').click(); await sees(admin, 'Your hospital is open'); await snap(admin, 'setup-done');
});
if (process.env.PREVIEW_URL) await step('a new hospital is set up from nothing', async () => {
  const p = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, timezoneId: 'Asia/Kolkata' })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => problems.push('setup: ' + e.message));
  await p.goto(process.env.PREVIEW_URL!); await snap(p, 'new-signin'); await button(p, 'Choose a sample login').click(); await button(p, 'Set up a new hospital').click(); await sees(p, 'Set up your hospital'); await snap(p, 'new-setup');
  await button(p, /^Hospital details/).click(); await fill(p, 'Hospital name', 'Green Valley Hospital'); await fill(p, 'Departments', 'General medicine\nChildren'); await fill(p, 'Usual consultation fee', '400'); await snap(p, 'new-details'); await button(p, 'Save').click();
  await button(p, /^Wards and beds/).click(); await button(p, 'Add a ward').click(); await fill(p, 'Ward name', 'General ward'); await fill(p, 'Rate for a day', '1500'); await fill(p, 'Letters before', 'G'); await snap(p, 'new-ward'); await button(p, 'Add ward').click(); await sees(p, /6 beds, G01 to G06/); await button(p, 'Back').click();
  await button(p, /^Services and prices/).click(); await button(p, 'Add prices').click(); await fill(p, 'Names and prices', 'Complete blood count, 350\nBlood sugar\t120\nThyroid profile'); await sees(p, /2 ready, 1 still need/); await snap(p, 'new-prices'); await button(p, 'Add 2').click(); await sees(p, 'Blood sugar'); await button(p, 'Back').click();
  await button(p, /^Medicines/).click(); await button(p, 'Add medicines').click(); await button(p, 'Start from common names').click(); await fill(p, 'Names and prices', 'Paracetamol 650 mg, 3'); await button(p, 'Add 1').click(); await sees(p, 'Paracetamol 650 mg'); await button(p, 'Back').click();
  await button(p, /^Staff.*Add at least/).click(); await button(p, 'Paste a list').click(); await fill(p, 'Staff list', 'Dr Anil Rao, 9800000001, Doctor, General medicine\nSunita, 9800000002, Staff nurse'); await sees(p, '2 ready'); await button(p, 'Add 2').click(); await sees(p, 'Dr Anil Rao'); await snap(p, 'new-staff'); await button(p, 'Back').click();
  await button(p, 'Open for patients').click(); await sees(p, 'Your hospital is open'); await snap(p, 'new-open'); await sees(p, 'Green Valley Hospital');
});
await step('a nurse keeps working without internet, and it is sent once afterwards', async () => {
  await tab(nurse, 'Patients'); await button(nurse, /Gopal Hegde/).click(); await sees(nurse, 'Next doses'); const net = nurse.context(); await nurse.reload(); await sees(nurse, 'Next doses'); await nurse.waitForTimeout(800);
  await net.setOffline(true); await button(nurse, 'Readings').click(); await fill(nurse, 'Pulse per minute', '83'); await button(nurse, 'Save readings').click(); await sees(nurse, 'Not sent yet'); await button(nurse, 'Note').click(); await fill(nurse, 'Note', 'Slept well, no pain'); await button(nurse, 'Save for staff').click(); await sees(nurse, '2 saved on this device, to send later'); await snap(nurse, 'offline');
  await nurse.reload(); await sees(nurse, /No internet/); await sees(nurse, 'Next doses'); await sees(nurse, 'Not sent yet'); await snap(nurse, 'offline-reload');
  await net.setOffline(false); await nurse.getByText('Not sent yet').waitFor({ state: 'detached', timeout: 20000 }); await nurse.getByText('Slept well, no pain').first().waitFor(); assert.equal(await nurse.getByText('Slept well, no pain').count(), 1); await sees(nurse, '83');
  await button(nurse, /^Your account/).click(); await nurse.getByRole('switch', { name: 'Larger text' }).click(); await snap(nurse, 'account'); await button(nurse, 'How this works').click(); await snap(nurse, 'guide'); await button(nurse, 'Got it').last().click(); await snap(nurse, 'large-text');
  await button(nurse, /^Your account/).click(); await button(nurse, 'Sign out').click(); await button(nurse, 'Send OTP').waitFor(); assert.equal(await nurse.evaluate(() => Object.keys(localStorage).filter(k => /seen|outbox/.test(k) && !/^\[\]$/.test(localStorage[k])).length), 0);
});
await step('a dangerous blood value is stopped once, and an urgent sample goes to the top', async () => {
  await tab(lab, 'Tests'); await snap(lab, 'tests'); await button(lab, /^Sample taken: Kidney function/).click(); await snap(lab, 'tube'); await button(lab, 'Done').click(); await button(lab, /^Enter values: Kidney function/).click();
  await fill(lab, 'Creatinine, mg/dL', '1.9'); await fill(lab, 'Potassium, mEq/L', '6.6'); await button(lab, 'Send report').click(); await sees(lab, /This is a dangerous value/); await snap(lab, 'danger'); await button(lab, 'It is correct, send it now').click(); await sees(lab, /^Sent to the doctor/);
  await tab(lab, 'Test ranges'); await button(lab, /^Complete blood count/).click(); await snap(lab, 'ranges'); await button(lab, 'Close').click();
});
await step('an X-ray: a time, the picture, the radiologist signs, the doctor reads', async () => {
  const room = await enter('Salim', 390, 844); await snap(room, 'scans'); await button(room, /^Give a time: Chest X-ray/).click(); await snap(room, 'scan-time'); await button(room, 'Save the time').click(); await button(room, /^Start: Chest X-ray for Gopal/).click();
  await room.waitForTimeout(600); if (await room.getByRole('radio', { name: 'No', exact: true }).count()) { await room.getByRole('radio', { name: 'No', exact: true }).click(); await button(room, 'Start').last().click(); }
  await room.locator('input[type=file]').first().setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: await room.screenshot() }); await button(room, /open picture 1/).waitFor(); await snap(room, 'scan-pictures'); await button(room, 'Send to radiologist').click(); await sees(room, 'Sent to the radiologist'); await room.context().close();
  const signs = await enter('Dr Kiran', 1360, 850); await button(signs, /^Read and sign: Chest X-ray for Gopal/).click(); await snap(signs, 'sign'); await fill(signs, 'What the scan shows', 'The right lower zone is clearer.'); await fill(signs, 'Conclusion', 'Pneumonia is getting better'); await button(signs, 'Sign the report').click(); await sees(signs, /^Signed/); await signs.context().close();
  await tab(doctor, 'Reports'); await button(doctor, /^Open report: Chest X-ray for Gopal/).click(); await sees(doctor, 'Pneumonia is getting better'); await snap(doctor, 'report'); await button(doctor, 'I have read it').click(); await sees(doctor, 'Marked as read');
});
await step('a patient opens a blood report and an ultrasound', async () => {
  await tab(health, 'Records'); await button(health, 'Open report, Complete blood count').first().click(); await sees(health, 'White cells'); await snap(health, 'blood-report'); await button(health, 'Close').click();
  await button(health, /^Open report, Ultrasound/).first().click(); await snap(health, 'scan-report'); await button(health, /open picture 1/).click(); await snap(health, 'scan-large'); await button(health, 'Close picture').click(); await button(health, 'Close').click();
});
await step('bad links and reload keep working', async () => { await divya.goto(base + '/bill'); await divya.reload(); await menu(divya, 'Home').waitFor(); });
assert.deepEqual([...new Set(problems)], []);
await browser.close(); console.log('All screens passed');
