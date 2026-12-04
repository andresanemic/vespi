import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3246';
const name = process.env.VESPI_BROWSER ?? 'webkit';
const browser = await { chromium, webkit }[name].launch(
  name === 'chromium' ? { executablePath: process.env.VESPI_CHROMIUM } : {},
);
const { defaultBrowserType, ...phone } = devices[name === 'webkit' ? 'iPhone 13' : 'Pixel 7'];

try {
  for (const options of [
    { viewport: { width: 1366, height: 900 } },
    { ...phone, viewport: { width: 390, height: 629 } },
    { viewport: { width: 1100, height: 600 } },
  ]) {
    const page = await browser.newPage({ ...options, locale: 'es-CL' });
    for (const path of ['/app/pedir?lang=es&accion=pedir', '/app?lang=es', '/app/pedir?lang=es&network=mainnet']) {
      await page.goto(origin + path);
      assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, path, 'auth must not redirect away');
      const landing = page.locator('main.v-acceso');
      const heading = landing.getByRole('heading', { level: 1 });
      const signIn = landing.getByRole('button', { name: 'Entrar con passkey', exact: true });
      await signIn.waitFor();
      await heading.waitFor();
      await landing.getByRole('button', { name: 'Crear cuenta con passkey', exact: true }).waitFor();
      if(path.includes('network=mainnet') && !options.isMobile) await landing.getByRole('button', { name: 'Conectar mi billetera', exact: true }).waitFor();
      assert.equal(await landing.getByText('Ayuda para entrar', { exact: true }).count(), 0);
      assert.equal(await landing.getByRole('button', { name: 'Entrar con clave de este dispositivo', exact: true }).count(), 0);
      assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
    }
    await page.close();
  }
  console.log(`${name}: same auth shell on /app and exact /app/pedir deep link; passkey and wallet stay available without the redundant help section.`);
} finally {
  await browser.close();
}