import { expect, test } from '@playwright/test';

test('landing explains the game and links to the guide', async ({ page }) => {
  await page.goto('/es');
  await expect(page.locator('h1')).toContainText('La desinformación');
  await expect(page.getByText('a medida de cada edad, ciudad e interés')).toBeVisible();
  await page.goto('/es/guide');
  await expect(page.locator('#fabricated_data .guide-text h2')).toHaveText('Cifras inventadas');
});

test('a new player can onboard and finish the daily edition', async ({ page }) => {
  await page.goto('/es/play/daily');
  await expect(page).toHaveURL(/\/es\/start/);

  await page.getByRole('button', { name: /25 a 34/ }).click();
  await page.getByRole('button', { name: /Continuar/ }).click();
  await page.selectOption('#country', 'ES');
  await page.getByRole('button', { name: /Continuar/ }).click();
  for (const topic of ['Vivienda', 'Política', 'Salud']) {
    await page.getByRole('button', { name: topic, exact: true }).click();
  }
  await page.getByRole('button', { name: /Continuar/ }).click();
  await page.getByRole('button', { name: /Jugar/ }).click();

  await page.goto('/es/play/daily');
  for (let i = 0; i < 5; i++) {
    const card = page.locator('.card-wrap').last();
    await expect(card).toBeVisible();
    await page.waitForTimeout(500);
    const box = await card.boundingBox();
    const width = page.viewportSize()!.width;
    // The card must sit on screen, not slid off to a side.
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    await page.getByRole('button', { name: i % 2 ? 'Real' : 'Bulo', exact: true }).click();
    await expect(page.locator('.sheet')).toBeVisible();
    await page.locator('.sheet .btn').click();
  }
  await expect(page.getByText('Tus resultados')).toBeVisible();
  await expect(page.locator('.big-score')).toContainText('/ 5');
});

test('the team dashboard requires the password', async ({ page }) => {
  await page.goto('/es/admin');
  await page.fill('#pw', 'wrong');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Contraseña incorrecta.')).toBeVisible();
  await page.fill('#pw', 'e2e-password');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible();
});

test('privacy page states the minimum age', async ({ page }) => {
  await page.goto('/es/privacy');
  await expect(page.getByText('mayores de 14 años')).toBeVisible();
});

test('large text mode enlarges the interface and is remembered', async ({ page }) => {
  await page.goto('/es');
  const html = page.locator('html');
  await expect(html).not.toHaveAttribute('data-simple');
  await page.getByRole('button', { name: 'Letra grande' }).click();
  await expect(html).toHaveAttribute('data-simple', '');
  await expect(page.locator('.tabbar')).toContainText('Mis resultados');
  await page.reload();
  await expect(html).toHaveAttribute('data-simple', '');
  await page.getByRole('button', { name: 'Letra grande' }).click();
  await expect(html).not.toHaveAttribute('data-simple');
});
