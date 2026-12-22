import { test, expect } from '@playwright/test';

test('room, furniture, wall finish and floor finish workflows persist', async ({ page }) => {
  test.setTimeout(90000);
  const browserErrors = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });

  await test.step('create and select a measured room', async () => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Room' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input').nth(0).fill('QA Living Room');
    await dialog.locator('input').nth(1).fill('4200');
    await dialog.locator('input').nth(2).fill('3600');
    await dialog.getByRole('button', { name: /Create room/ }).click();
    await expect(page.getByRole('heading', { name: 'QA Living Room' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.bottom-status')).toContainText('Room saved on this device', { timeout: 10000 });
  });

  await test.step('place and persist furniture', async () => {
    await page.getByRole('button', { name: 'Furniture' }).first().click();
    await page.locator('.catalog-card').filter({ hasText: '3-seat sofa' }).click();
    await expect(page.locator('.bottom-status')).toContainText('3-seat sofa placed and saved', { timeout: 10000 });
    await expect(page.locator('.inspector')).toContainText('3-seat sofa');
  });

  await test.step('assign and persist a floor finish', async () => {
    await page.locator('.rail-item').filter({ hasText: 'Materials' }).click();
    await expect(page.getByRole('heading', { name: 'Walls & materials' })).toBeVisible({ timeout: 10000 });
    const floorCard = page.locator('.finish-card').filter({ hasText: 'FLOOR FINISH' });
    await floorCard.getByLabel('Surface material').selectOption('ceramic-tile');
    await floorCard.getByRole('button', { name: 'Apply floor finish' }).click();
    await expect(page.locator('.bottom-status')).toContainText(/Floor finish assigned/, { timeout: 10000 });
  });

  await test.step('assign and persist a wall finish using the accessible wall selector', async () => {
    const wallCard = page.locator('.finish-card').filter({ hasText: 'WALL FINISH' });
    await wallCard.getByLabel('Wall segment').selectOption('0');
    await wallCard.getByLabel('Finish').selectOption('wall-tile');
    await wallCard.getByRole('button', { name: 'Apply to selected wall' }).click();
    await expect(page.locator('.bottom-status')).toContainText(/Wall 1 finish and height saved/, { timeout: 10000 });
  });

  await test.step('reload and verify saved project state', async () => {
    await page.reload();
    await expect(page.locator('.room-row').filter({ hasText: 'QA Living Room' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.inspector-section').filter({ hasText: 'FURNITURE INVENTORY' })).toContainText('3-seat sofa', { timeout: 10000 });
  });

  expect(browserErrors, 'browser console/page errors').toEqual([]);
});
