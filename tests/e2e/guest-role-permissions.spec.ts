/**
 * Guest tools follow wedding roles in the browser: collaborators see no access,
 * planners can manage guests but cannot export CSV, and viewers stay on the
 * read-only dashboard.
 */
import { test, expect, type Page } from '@playwright/test';
import { IDS, mockBackend, seedBrowserState } from './helpers/smokeHarness';

const MEMBER = {
  id: IDS.member,
  wedding_id: IDS.wedding,
  user_id: IDS.user,
  status: 'active',
  invited_by: null,
  invited_email: null,
  accepted_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  weddings: {
    id: IDS.wedding,
    title: 'Alex & Sam',
    partner_one_name: 'Alex',
    partner_two_name: 'Sam',
    wedding_date: '2027-06-20',
    slug: 'alex-and-sam',
    status: 'active',
    timezone: 'Europe/London',
    location: 'Kent, United Kingdom',
  },
};

async function openAs(page: Page, role: string, path: string) {
  await seedBrowserState(page, { authenticated: true });
  await mockBackend(page);
  await page.route('**/rest/v1/wedding_members**', async (route) => {
    const accept = route.request().headers()['accept'] ?? '';
    const row = { ...MEMBER, role };
    const body = accept.includes('application/vnd.pgrst.object+json') ? row : [row];
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json',
        'access-control-allow-origin': '*',
        'content-range': '0-0/1',
      },
      body: JSON.stringify(body),
    });
  });
  await page.goto(path);
}

test('owner can open guest tools and sees Guests, Import and Export', async ({ page }) => {
  await openAs(page, 'owner', '/app/guests');
  await expect(page.getByRole('heading', { name: 'Guests' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('link', { name: 'Import' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Export' })).toBeVisible();
});

test('planner can open guests but cannot export CSV', async ({ page }) => {
  await openAs(page, 'planner', '/app/guests');
  await expect(page.getByRole('heading', { name: 'Guests' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Export' })).toHaveCount(0);
  await page.goto('/app/guests/export');
  await expect(page.getByRole('heading', { name: 'No access' })).toBeVisible();
  await expect(page.getByText('Your wedding role does not allow private data exports.')).toBeVisible();
});

test('collaborator sees no access on guest pages and no guest nav items', async ({ page }) => {
  await openAs(page, 'collaborator', '/app/dashboard');
  await page.getByRole('button', { name: 'Guests' }).click();
  await expect(page.getByRole('link', { name: 'Guests' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Import' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Export' })).toHaveCount(0);

  for (const path of ['/app/guests', '/app/guests/import', '/app/guests/export', '/app/guests/households', '/app/guests/tags']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'No access' })).toBeVisible();
  }
});

test('viewer cannot open the guest list', async ({ page }) => {
  await openAs(page, 'viewer', '/app/guests');
  await expect(page).toHaveURL(/\/app\/dashboard/);
  await expect(page.getByText('Viewer · Read only')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Guests' })).toHaveCount(0);
});
