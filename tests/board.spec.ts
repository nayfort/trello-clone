import { expect, test, type Page } from '@playwright/test';

async function createProject(page: Page) {
  await page.getByPlaceholder('Enter project name').fill('Test project');
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
}

test('project changes and an empty project list survive reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByPlaceholder('Enter project name').fill('  Release  ');
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
  const row = page.getByRole('listitem').last();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await row.getByRole('textbox').fill('Release plan');
  await row.getByRole('textbox').press('Enter');
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'Release plan', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Remove', exact: true })
    .first()
    .click();
  await page
    .getByRole('dialog', { name: 'Delete project?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await page.reload();
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('task validation, editing, drag and drop, and large data persistence', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await createProject(page);
  await page.getByRole('link', { name: 'Test project', exact: true }).click();
  await page
    .getByRole('button', { name: 'Add task', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder('Name*', { exact: true }).fill('Review');
  await dialog
    .getByLabel('Description', { exact: true })
    .fill('Long description '.repeat(500));
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const card = page.locator('li[data-id]');
  await expect(card).toHaveText('Review');
  await page.reload();
  await expect(card).toHaveText('Review');
  await card.click();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByRole('textbox').first().fill('Unsaved');
  await page.keyboard.press('Escape');
  await card.click();
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByText('Review', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByRole('textbox').first().fill('Reviewed');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Close', exact: true })
    .first()
    .click();
  const target = page.locator('section').nth(1).locator('ul');
  const from = await card.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('Missing drag target');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 20,
  });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect(target.locator('li')).toHaveText('Reviewed');
  await page.reload();
  await expect(target.locator('li')).toHaveText('Reviewed');
  await card.click();
  await expect(dialog.getByText('In progress', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete task?' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('existing cookie projects migrate without data loss', async ({
  page,
  context,
}) => {
  const data = {
    projects: [
      {
        id: 'legacy',
        name: 'Existing board',
        dashboard: [
          { status: 'TODO', tasks: [] },
          { status: 'In progress', tasks: [] },
          { status: 'Done', tasks: [] },
        ],
      },
    ],
  };
  await context.addCookies([
    {
      name: 'projects-store',
      value: encodeURIComponent(JSON.stringify(data)),
      url: 'http://127.0.0.1:3000',
    },
  ]);
  await page.goto('/');
  await expect(
    page.getByRole('link', { name: 'Existing board' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'Existing board' }),
  ).toBeVisible();
  expect(
    (await context.cookies()).some(
      (cookie) => cookie.name === 'projects-store',
    ),
  ).toBe(false);
});

test('language, theme and missing project route work', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await page.getByRole('button', { name: 'UK', exact: true }).click();
  await expect(page).toHaveURL(/\/uk$/);
  await expect(page.getByRole('heading', { name: 'Проекти' })).toBeVisible();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  const before = await page.locator('html').getAttribute('class');
  await page.getByRole('button', { name: 'Theme', exact: true }).click();
  await expect(page.locator('html')).not.toHaveAttribute('class', before || '');
  const after = await page.locator('html').getAttribute('class');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('class', after || '');
  await page.goto('/dashboard/missing');
  await expect(
    page.getByText('Project not found', { exact: true }),
  ).toBeVisible();
});

test('cancel keeps projects and tasks; keyboard editing can change task status', async ({
  page,
}) => {
  await page.goto('/');
  await createProject(page);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete project?' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await page.getByRole('link', { name: 'Test project', exact: true }).click();
  await page
    .getByRole('button', { name: 'Add task', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: false }).fill('Keyboard task');
  await dialog
    .getByLabel('Description', { exact: false })
    .fill('Accessible task editing');
  await dialog.getByLabel('Performer', { exact: true }).fill('  Alex Morgan  ');
  await dialog.getByLabel('Priority', { exact: true }).selectOption('high');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await page
    .getByRole('button', { name: 'Keyboard task', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete task?' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByLabel('Status', { exact: true }).selectOption('Done');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page
      .locator('section')
      .nth(2)
      .getByRole('button', { name: 'Keyboard task', exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole('button', { name: 'Keyboard task', exact: true })
    .click();
  await expect(dialog.getByText('Alex Morgan', { exact: true })).toBeVisible();
  await expect(dialog.getByText('High', { exact: true })).toBeVisible();
});

test('unreadable stored data is preserved rather than overwritten', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('projects-store', '{broken');
  });
  await page.goto('/');
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'saved projects could not be loaded' }),
  ).toBeVisible();
  await page.getByPlaceholder('Enter project name').fill('Temporary');
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
  expect(
    await page.evaluate(() => localStorage.getItem('projects-store')),
  ).toBe('{broken');
});

test('storage write failures are reported without losing the current session', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'projects-store')
        throw new DOMException('Full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await page.getByPlaceholder('Enter project name').fill('Kept in memory');
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Kept in memory' }),
  ).toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: 'changes could not be saved' }),
  ).toBeVisible();
});

test('mobile navigation, localized form and focus work without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await createProject(page);
  await page.getByRole('button', { name: 'UK', exact: true }).click();
  await page.getByRole('link', { name: 'Test project', exact: true }).click();
  await page
    .getByRole('button', { name: 'Додати завдання', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Додати', exact: true }).click();
  await expect(dialog.getByLabel('Назва', { exact: false })).toBeFocused();
  await expect(
    dialog.getByText('Введіть назву завдання.', { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Додати завдання', exact: true }).first(),
  ).toBeFocused();
  await page.getByRole('link', { name: 'До проектів', exact: true }).click();
  await expect(page).toHaveURL('/uk');
  await expect(
    page.getByRole('link', { name: 'Test project', exact: true }),
  ).toBeVisible();
});

test('migration preserves an empty workspace', async ({ page, context }) => {
  await context.addCookies([
    {
      name: 'projects-store',
      value: encodeURIComponent(JSON.stringify({ projects: [] })),
      url: 'http://127.0.0.1:3000',
    },
  ]);
  await page.goto('/');
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await page.reload();
  await expect(page.getByPlaceholder('Enter project name')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('fresh workspace has no demo content and tasks only require a name', async ({
  page,
}) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(
    page.getByText('Create a project to start organizing your tasks.'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Dashboard', exact: true }),
  ).toHaveCount(0);
  await createProject(page);
  await page.getByRole('link', { name: 'Test project', exact: true }).click();
  await page
    .getByRole('button', { name: 'Add task', exact: true })
    .first()
    .click();
  await page.getByLabel('Name', { exact: false }).fill('Quick task');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Quick task', exact: true }).click();
  await expect(page.getByText('No description added.')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/uk/dashboard');
  await expect(page).toHaveURL('/uk');
  await expect(
    page.getByRole('link', { name: 'Test project', exact: true }),
  ).toBeVisible();
});

test('demo is opt-in and persists like a regular board', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo' }).click();
  await expect(page.getByText('Check mobile checkout').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Design the homepage').first()).toBeVisible();
});
