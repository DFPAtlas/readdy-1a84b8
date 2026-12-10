import { test, expect } from '@playwright/test';
import { mockBackend, seedBrowserState, SUPABASE_ORIGIN } from './helpers/smokeHarness';

test('owner FAQ list shows a newly saved draft without reloading', async ({ page }) => {
  await seedBrowserState(page, { authenticated: true });
  await mockBackend(page);

  const rows: unknown[] = [];
  await page.route(`${SUPABASE_ORIGIN}/rest/v1/wedding_faqs**`, async (route) => {
    const request = route.request();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (request.method() === 'POST') {
      const faq = request.postDataJSON();
      if (faq.status !== 'draft' || faq.is_published) {
        return route.fulfill({ status: 400, headers, json: { message: 'Expected a draft FAQ' } });
      }
      rows.push({ id: 'faq-smoke', ...faq });
      return route.fulfill({ status: 201, headers });
    }
    return route.fulfill({ headers, json: rows });
  });

  await page.goto('/app/questions?tab=faqs');
  await expect(page.getByText('No FAQs yet', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add FAQ' }).click();
  const question = 'What time does the reception start?';
  await page.getByPlaceholder('What should guests wear?').fill(question);
  await page.getByPlaceholder('Write a helpful answer...').fill('The reception starts at 6 pm.');
  await page.getByRole('button', { name: 'Create FAQ' }).click();
  await expect(page.getByText(question, { exact: true })).toBeVisible();
  expect(rows).toHaveLength(1);
});
