import { test, expect } from '@playwright/test';

test('room, furniture, wall finish and floor finish workflows persist', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Room' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input').nth(0).fill('QA Living Room');
  await dialog.locator('input').nth(1).fill('4200');
  await dialog.locator('input').nth(2).fill('3600');
  await dialog.getByRole('button', { name: /Create room/ }).click();
  await expect(page.getByRole('heading', { name: 'QA Living Room' })).toBeVisible();

  await page.getByRole('button', { name: 'Furniture' }).first().click();
  await page.locator('.catalog-card').filter({ hasText: '3-seat sofa' }).click();
  await expect(page.getByText('3-seat sofa placed and saved')).toBeVisible();

  await page.locator('.rail-item').filter({ hasText: 'Materials' }).click();
  const materialsPanel = page.getByRole('heading', { name: 'Walls & materials' });
  await expect(materialsPanel).toBeVisible();
  const floorCard = page.locator('.finish-card').filter({ hasText: 'FLOOR FINISH' });
  await floorCard.getByLabel('Surface material').selectOption('ceramic-tile');
  await floorCard.getByRole('button', { name: 'Apply floor finish' }).click();
  await expect(page.locator('.bottom-status')).toContainText(/Floor finish assigned/);

  await page.locator('.wall-hit').first().click();
  await page.getByLabel('Finish').selectOption('wall-tile');
  await page.getByRole('button', { name: 'Apply to selected wall' }).click();
  await expect(page.getByText(/Wall 1 finish and height saved/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'QA Living Room' })).toBeVisible();
  await expect(page.locator('.inspector').getByRole('button', { name: /3-seat sofa/ })).toBeVisible();
});
