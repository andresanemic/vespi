import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';

const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await page.goto((process.env.VESPI_STUDIO_URL ?? 'http://localhost:3442') + '/app/aportes?lang=es');
  const trail = page.locator('.v-jardin-interactivo canvas');
  await expect(trail).toBeVisible();
  await page.mouse.move(12, 250);
  await page.mouse.move(35, 380, { steps: 16 });
  const painted = () => trail.evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return pixels.some((value, index) => index % 4 === 3 && value > 0);
  });
  await expect.poll(painted).toBe(true);
  const first = page.locator('.v-fila-enlace').first();
  await first.hover();
  await expect.poll(painted, { timeout: 10000 }).toBe(false);
  await first.click();
  await expect(page).toHaveURL(/\/app\/aportes\/[a-f0-9]{64}/);
  await page.goBack();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(trail).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(trail).toHaveCount(0);
  assert.equal(await page.locator('.v-fila-enlace').first().isVisible(), true);
  console.log('Jardín de escritorio, navegación, móvil y movimiento reducido verificados.');
} finally {
  await browser.close();
}
