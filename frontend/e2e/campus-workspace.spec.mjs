import { test, expect } from '@playwright/test';
import { campusAreas } from '../../shared/campus-workspace.mjs';
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
function context(id, permission = 'teacher') {
  const value = {
    accountId: 'staff', organization: { id, name: id === first ? 'First institution' : 'Second institution' },
    campus: { status: 'ACTIVE', displayName: id === first ? 'First Campus' : 'Second Campus', enabledEngines: ['GRADE_SCHOOL', 'TVET'], engineConfigurations: [], version: 1 },
    permissions: permission === 'finance' ? ['organization.campus.billing.manage'] : [],
    enginePermissions: permission === 'teacher' ? { GRADE_SCHOOL: ['organization.campus.teach'], TVET: [] } : {},
    organizationPermissions: [], counts: {},
  };
  return { ...value, areas: campusAreas(value) };
}
async function fixture(page, permission = 'teacher') {
  const state = { revoked: false, calls: [], unexpected: [], errors: [] };
  page.on('pageerror', e => state.errors.push(e.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith('/api/')) return route.continue();
    const reply = (data, status = 200) => route.fulfill({ status, json: status < 400 ? { success: true, data } : { success: false, message: data } });
    if (path === '/api/v1/auth/me') return reply({ account: { id: 'staff', username: 'teacher', person: { firstName: 'Test', lastName: 'Staff' } } });
    const match = path.match(/^\/api\/v1\/organization-workspace\/([^/]+)\/campus\/workspace\/([^/]+)$/);
    if (match) {
      state.calls.push(path);
      if (state.revoked) return reply('Campus membership withdrawn', 403);
      const data = context(match[1], permission);
      if (![first, second].includes(match[1]) || !data.areas.some(a => a.key === match[2])) return reply('This Campus area is not authorized', 403);
      return reply(data);
    }
    state.unexpected.push(path); return reply('Unexpected test request', 500);
  });
  return state;
}
async function openNavigation(page, isMobile) {
  if (isMobile) {
    const menu = page.getByRole('button', { name: 'Campus menu' });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
  }
  return page.getByRole('navigation', { name: 'Campus management', exact: true });
}
for (const permission of ['teacher', 'finance']) {
  test(`${permission} sees only authorized responsibility areas on desktop and mobile`, async ({ page, isMobile }) => {
    const state = await fixture(page, permission);
    await page.goto(`/campus/${first}`);
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    const nav = await openNavigation(page, isMobile);
    await expect(nav.getByRole('link', { name: permission === 'teacher' ? 'Grade School' : 'Finance & billing', exact: true })).toBeVisible();
    for (const name of ['TVET', 'Staff & administration', 'Admissions & enrollment', permission === 'teacher' ? 'Finance & billing' : 'Grade School']) {
      await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(state.errors).toEqual([]); expect(state.unexpected).toEqual([]);
  });
}
test('a copied finance URL is denied before financial data is requested', async ({ page }) => {
  const state = await fixture(page);
  await page.goto(`/campus/${first}/billing`);
  await expect(page.getByRole('alert')).toContainText('not authorized');
  await expect(page.getByRole('navigation', { name: 'Campus management' })).toHaveCount(0);
  expect(state.calls.length).toBeGreaterThan(0);
  expect(state.unexpected).toEqual([]); expect(state.errors).toEqual([]);
});
test('refresh withdraws the entire workspace after access is revoked', async ({ page }) => {
  const state = await fixture(page);
  await page.goto(`/campus/${first}`);
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  state.revoked = true;
  await page.getByRole('button', { name: 'Refresh access' }).click();
  await expect(page.getByRole('alert')).toContainText('membership withdrawn');
  await expect(page.getByRole('navigation', { name: 'Campus management' })).toHaveCount(0);
  await expect(page.getByText('First Campus', { exact: true })).toHaveCount(0);
  expect(state.unexpected).toEqual([]); expect(state.errors).toEqual([]);
});
test('browser history switches institutions without retaining the previous campus', async ({ page }) => {
  const state = await fixture(page);
  await page.goto(`/campus/${first}`);
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  // Trigger the same client routing event as a context switch, preserving the React root.
  await page.evaluate(id => { history.pushState({}, '', `/campus/${id}`); dispatchEvent(new PopStateEvent('popstate')); }, second);
  await expect(page.locator('.bw-cm-title')).toContainText('Second Campus');
  await expect(page.getByText('First Campus', { exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.bw-cm-title')).toContainText('First Campus');
  await expect(page.getByText('Second Campus', { exact: true })).toHaveCount(0);
  expect(state.unexpected).toEqual([]); expect(state.errors).toEqual([]);
});

test('keyboard users can bypass navigation and reach the dashboard', async ({ page }) => {
  await fixture(page);
  await page.goto(`/campus/${first}`);
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  const skip = page.getByRole('link', { name: 'Skip to Campus content' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});
