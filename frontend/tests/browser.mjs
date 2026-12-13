import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
  for (const [width, height] of [
    [1366, 920],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => console.log('Browser error', e.message));
    await page.goto(base);
    const btn = (name) => page.getByRole('button', { name, exact: true }).first();
    const link = (name) => page.getByRole('link', { name, exact: true }).first();
    const check = async () =>
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await btn('Join ride').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await check();
    const verifySummary = async () => {
      const seats = await page.locator('.seats span').allTextContents();
      const total = seats.reduce((sum, label) => sum + parseInt(label, 10), 0);
      const summary = page.locator('.departureStats');
      assert.equal(await summary.isVisible(), width > 890);
      assert.equal(await summary.locator('strong').last().textContent(), String(total));
      assert.equal(await summary.locator('strong').first().textContent(),
        await page.locator('.time strong').first().textContent());
    };
    await verifySummary();
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE + width + '.png' });
    await btn('Airport').click();
    assert.equal(await page.locator('.ride').count(), 4);
    await verifySummary();
    await btn('All rides').click();
    await btn('Filters').click();
    await page.getByLabel('Women only').check();
    await btn('Apply filters').click();
    await page.waitForFunction(() => document.querySelectorAll('.ride').length === 2);
    await btn('Join ride').click();
    await btn('Confirm seat').click();
    await page.locator('.trip summary').first().click();
    await check();
    await btn('Report user').click();
    await page.getByRole('textbox').fill('Test only');
    await btn('Save sample report').click();
    await page.getByText(/Sample report saved/).waitFor();
    await btn('Done').click();
    await link('Find Group').click();
    await page.getByLabel('Pickup point').selectOption('C6');
    await page.locator('.map').waitFor();
    await page.locator('.mapStop').first().waitFor();
    await page.waitForTimeout(2500);
    await check();
    if (process.env.CAPTURE)
      await page.screenshot({ path: process.env.CAPTURE + 'plan' + width + '.png', fullPage: true });
    await btn('Find Group').click();
    await page.waitForURL('**/my-trips');
    await link('Departure Board').click();
    await link('Create Ride').click();
    await btn('Create ride').click();
    await page.waitForFunction(() => document.querySelectorAll('.trip').length === 3);
    await page.goto(base + '/sign-up');
    await link('Explore sample rides').waitFor();
    await page.getByLabel('KIIT email').fill('test@gmail.com');
    await btn('Send verification code').click();
    await page.getByText(/Personal email addresses are blocked/).waitFor();
    console.log(width, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
}
