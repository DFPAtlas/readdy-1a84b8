import { expect, test } from '@playwright/test';

test('public invitation preview keeps responses local and preserves a guest session', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/functions/v1/**', async route => {
    requests.push(new URL(route.request().url()).pathname);
    await route.fulfill({ json: { valid: false } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Reject all', exact: true }).click();
  await page.evaluate(() => sessionStorage.setItem('vowora_guest_session', 'existing-guest'));
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'View Demo' }).click();
  await expect(page.getByText(/Sample invitation ·/)).toBeVisible();
  await page.getByText('View invitation details', { exact: true }).click();
  await expect(page.locator('details').getByText('Wedding Ceremony')).toBeVisible();
  for (const choice of ['Joyfully accept', 'Decline with thanks']) {
    await page.getByRole('button', { name: choice }).click();
    await expect(page.getByText(/Nothing was sent or saved/)).toContainText(choice);
  }
  await page.getByRole('button', { name: 'Reset response' }).click();
  await expect(page.getByText(/Nothing was sent or saved/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Sample invitation ·/)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('vowora_guest_session'))).toBe('existing-guest');
  expect(requests.filter(path => /invitation|guest|rsvp/.test(path))).toEqual([]);
});

test('a similar invitation still requires server validation', async ({ page }) => {
  await page.route('**/functions/v1/validate-invitation', route =>
    route.fulfill({ json: { valid: false, reason: 'invalid_link' } }));
  const validation = page.waitForRequest('**/functions/v1/validate-invitation');
  await page.goto('/invite/DEMO-VOWORA-2026-extra');
  expect((await validation).postDataJSON().rawToken).toBe('DEMO-VOWORA-2026-extra');
  await expect(page.getByRole('heading', { name: 'Invitation Unavailable' })).toBeVisible();
  await expect(page.getByText(/Sample invitation ·/)).toHaveCount(0);
});
