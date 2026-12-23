import type { DemoAccount } from '../src/lib/api/types';
import { expect, test } from '@playwright/test';
import { loginAs, logout } from '../scripts/demo-recording/helpers';

test('server redirects, role checks and URL search survive refresh', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/students');
  await expect(page).toHaveURL(/\/login$/);
  await loginAs(page, 'LIBRARIAN');
  await page.goto('/courses');
  await expect(page.getByText('Not available for your role')).toBeVisible();
  await page.goto('/books');
  const search = page.getByPlaceholder('Search books…');
  await search.fill('RSC lookup');
  await expect(page).toHaveURL(/query=RSC\+lookup/);
  await page.reload();
  await expect(search).toHaveValue('RSC lookup');
  expect(await page.evaluate(() => sessionStorage.getItem('management.session'))).toBeNull();
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === 'JSESSIONID')?.httpOnly,
  ).toBe(true);
  await page.goto('/account');
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test('registration, forced password change, student isolation and revocation', async ({
  page,
  browser,
  baseURL,
}) => {
  const code = 'S' + Date.now().toString().slice(-7);
  const username = code.toLowerCase() + '@example.edu';
  await loginAs(page, 'REGISTRAR');
  await page.goto('/students');
  await page.getByRole('button', { name: 'Register student' }).first().click();
  for (const [name, value] of Object.entries({
    studentCode: code,
    firstName: 'Alex',
    lastName: 'Test',
    email: username,
    dateOfBirth: '2001-04-12',
  })) {
    await page.locator('input[name="' + name + '"]').fill(value);
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Register' }).click();
  const password = await page
    .getByText('Initial password:', { exact: false })
    .locator('code')
    .innerText();
  await page.getByRole('button', { name: 'Done' }).click();
  await logout(page);
  const student = await browser.newPage({ baseURL });
  try {
    await student.goto('/login');
    await student.locator('[name=username]').fill(username);
    await student.locator('[name=password]').fill(password);
    await student.getByRole('button', { name: 'Sign in' }).click();
    await expect(student).toHaveURL(/change-password$/);
    await student.goto('/home');
    await expect(student).toHaveURL(/change-password$/);
    await student.locator('[name=currentPassword]').fill(password);
    await student.locator('[name=newPassword]').fill('ChosenSecret123!');
    const repeat = student.locator('[name=retypeNewPassword]');
    await repeat.fill('Mismatched123!');
    await student.getByRole('button', { name: 'Change password' }).click();
    await expect(student.getByText('must match newPassword')).toBeVisible();
    await repeat.fill('ChosenSecret123!');
    await student.getByRole('button', { name: 'Change password' }).click();
    await expect(student).toHaveURL(/home$/);
    await student.goto('/students');
    await expect(student.getByText(code, { exact: true })).toBeVisible();
    await loginAs(page, 'SYSTEM_ADMINISTRATOR');
    await page.goto('/sessions');
    await page
      .getByRole('row')
      .filter({ hasText: username })
      .getByRole('button', { name: 'End' })
      .click();
    await page.getByRole('button', { name: 'End session' }).click();
    await expect(page.getByRole('row').filter({ hasText: username })).toHaveCount(0);
    await student.reload();
    await expect(student).toHaveURL(/login$/);
    await logout(page);
  } finally {
    await student.close();
  }
});

test('course administrator gets server-rendered catalogue and no books', async ({ page }) => {
  await loginAs(page, 'COURSE_ADMINISTRATOR');
  const response = await page.goto('/courses');
  expect(await response!.text()).toContain('Search courses');
  const code = 'RSC' + Date.now().toString().slice(-6);
  await page.getByRole('button', { name: 'Create course' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name=courseCode]').fill(code);
  await dialog.locator('[name=name]').fill('Course creation');
  await dialog.locator('[name=description]').fill('Original description');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByPlaceholder('Search courses…').fill(code);
  await expect(page).toHaveURL(new RegExp('query=' + code));
  const row = page.getByRole('row').filter({ hasText: code });
  await row.getByRole('button', { name: 'Edit' }).click();
  await expect(dialog.locator('[name=description]')).toHaveValue('Original description');
  await dialog.locator('[name=name]').fill('Updated course');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('Updated course');
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
  await page.goto('/books');
  await expect(page.getByText('Not available for your role')).toBeVisible();
  await logout(page);
});

test('cursor navigation, browser history and search resets', async ({ page, request }) => {
  // Seed across a page boundary in the disposable demo API.
  const api = (process.env.BACKEND_ORIGIN ?? 'http://localhost:8080') + '/api/v1';
  const accounts: DemoAccount[] = await (await request.get(api + '/auth/demo-accounts')).json();
  const admin = accounts.find((account) => account.role === 'COURSE_ADMINISTRATOR')!;
  expect(
    (
      await request.post(api + '/auth/login', {
        data: { username: admin.username, password: admin.password },
      })
    ).ok(),
  ).toBeTruthy();
  const prefix = 'PG' + Date.now().toString().slice(-6);
  const created: string[] = [];
  try {
    for (let i = 0; i < 21; i++) {
      const courseCode = prefix + String(i).padStart(2, '0');
      const create = await request.post(api + '/courses', {
        data: { courseCode, name: 'Pagination ' + i, credits: 3 },
      });
      expect(create.status()).toBe(201);
      created.push(courseCode);
    }
    await loginAs(page, 'REGISTRAR');
    await page.goto('/courses?query=' + prefix);
    const next = page.getByRole('button', { name: 'Next page' });
    await next.click();
    await expect(page).toHaveURL(/cursor=/);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.getByRole('button', { name: 'Previous page' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(20);
    await page.goBack();
    await expect(page).toHaveURL(/cursor=/);
    await page.getByPlaceholder('Search courses…').fill(created[0]);
    await expect(page).toHaveURL(new RegExp('query=' + created[0] + '$'));
    await expect(page.getByRole('row').filter({ hasText: created[0] })).toBeVisible();
    await logout(page);
  } finally {
    for (const code of created) await request.delete(api + '/courses/' + code);
    await request.post(new URL('/logout', api).href, { maxRedirects: 0 });
  }
});
