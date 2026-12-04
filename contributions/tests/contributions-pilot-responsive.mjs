import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3246';
const name = process.env.VESPI_BROWSER ?? 'webkit';
const browser = await { chromium, webkit }[name].launch(
  name === 'chromium' ? { executablePath: process.env.VESPI_CHROMIUM } : {},
);
const { defaultBrowserType, ...phone } = devices[name === 'webkit' ? 'iPhone 13' : 'Pixel 7'];
const root = 'ab'.repeat(32);

try {
  for (const width of [320, 360, 375, 390]) {
    for (const lang of ['es', 'en']) {
      const page = await browser.newPage({
        ...phone,
        viewport: { width, height: 629 },
        locale: lang === 'es' ? 'es-CL' : 'en-US',
        colorScheme: lang === 'es' ? 'light' : 'dark',
      });
      // No read or write to production. The header needs only a valid-looking shared route.
      await page.route('**/api/contributions/**', route => route.fulfill({ status: 404, json: { ok: false } }));
      await page.goto(origin + `/app?continue=${root}&network=mainnet&lang=${lang}`);
      const header = page.locator('header.mobile-top');
      const brand = header.getByRole('link', { name: 'Vespi Contributions' });
      const network = header.locator('.mobile-network-chip');
      const settings = header.locator('.v-acceso-ajustes > summary');
      await settings.waitFor();
      const label = lang === 'es'
        ? 'Ajustes de apariencia e idioma' : 'Appearance and language settings';
      assert.equal(await settings.getAttribute('aria-label'), label);
      const rects = await Promise.all([brand, network, settings].map(control => control.boundingBox()));
      assert.ok(rects.every(Boolean), `${name} ${width}px ${lang}: header controls visible`);
      const center = box => box.y + box.height / 2;
      assert.ok(rects.every(box => Math.abs(center(box) - center(rects[0])) < 2),
        `${name} ${width}px ${lang}: header remains one row`);
      assert.ok(rects.every(box => box.x >= 0 && box.x + box.width <= width),
        `${name} ${width}px ${lang}: controls fit the viewport`);
      assert.ok(rects[2].width >= 44 && rects[2].height >= 44, 'settings trigger keeps a 44px target');
      await settings.tap();
      const languages = header.getByRole('group', { name: lang === 'es' ? 'Idioma del sitio' : 'Site language' });
      for (const option of ['EN', 'ES']) await languages.getByRole('button', { name: option, exact: true }).waitFor();
      await header.getByRole('button', { name: lang === 'es' ? /Cambiar al tema/ : /Switch to .* theme/ }).waitFor();
      assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth),
        `${name} ${width}px ${lang}: open settings does not add horizontal scrolling`);
      await page.close();
    }
  }
  for (const mobile of [true, false]) {
    const composer = await browser.newPage(mobile ? {
      ...phone, viewport: { width: 390, height: 629 }, locale: 'es-CL', colorScheme: 'light',
    } : { viewport: { width: 1366, height: 900 }, locale: "es-CL", colorScheme: "dark" });
    await composer.route('**/api/contributions/**', route => route.fulfill({ status: 404, json: { ok: false } }));
    // A remembered identity is enough to open the form. No signer or private key is used.
    await composer.addInitScript(() => {
      localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify({
        account: 'G' + 'A'.repeat(55), displayName: 'Piloto',
      }));
    });
    await composer.goto(origin + '/app/pedir?lang=es&accion=pedir');
    const field = composer.locator('.mobile-composer-field > textarea');
    await field.waitFor();
    const method = composer.locator('.v-metodo-firma > summary');
    await method.getByText('Passkey', { exact: true }).waitFor();
    const options = composer.locator('.v-metodo-opciones');
    assert.equal(await options.isVisible(), false, 'method options start collapsed');
    await method.focus();
    await method.press('Enter');
    await options.waitFor();
    if (!mobile) await options.locator('.mobile-wallet-entry button').first().waitFor();
    assert.equal(await method.locator('..').getAttribute('open'), '', 'keyboard opens the method options');
    await method.press('Space');
    assert.equal(await options.isVisible(), false, 'keyboard closes the method options');
    // Only Chromium exposes clipboard permission overrides to Playwright.
    if (name === 'chromium') {
      await composer.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
      await composer.evaluate(() => navigator.clipboard.writeText('Borrador pegado.'));
      await field.focus();
      await composer.keyboard.press('Control+v');
      assert.equal(await field.inputValue(), 'Borrador pegado.', 'native paste works in the editor');
      await field.clear();
      await composer.evaluate(() => document.activeElement.blur());
    }
    const focusStyle = () => field.evaluate(textarea => {
      const input = getComputedStyle(textarea);
      const frame = getComputedStyle(textarea.parentElement);
      return {
        focused: document.activeElement === textarea,
        inputOutline: input.outlineStyle,
        inputBorder: input.borderWidth,
        frameOutline: frame.outlineStyle,
        frameWidth: frame.outlineStyle === 'none' ? '0px' : frame.outlineWidth,
      };
    });
    const point = element => mobile ? element.tap() : element.click();
    await point(field);
    assert.deepEqual(await focusStyle(), {
      focused: true, inputOutline: 'none', inputBorder: '0px',
      frameOutline: 'none', frameWidth: '0px',
    }, 'tap focuses the textarea without drawing a box');
    await composer.keyboard.press('Tab');
    await composer.keyboard.press('Shift+Tab');
    assert.deepEqual(await focusStyle(), {
      focused: true, inputOutline: 'none', inputBorder: '0px',
      frameOutline: 'solid', frameWidth: '2px',
    }, 'keyboard navigation draws exactly one visible outline on the wrapper');
    const writing = composer.locator('.mobile-composer-writing');
    const details = composer.locator('.mobile-composer-disclosure');
    const arrow = () => details.evaluate(element => new DOMMatrix(getComputedStyle(element, '::after').transform).a);
    const before = await writing.boundingBox();
    if (mobile) {
      assert.ok(await arrow() > 0, 'closed disclosure points down');
      await point(details);
      const note = composer.locator('#comment');
      await note.waitFor();
      const [after, detailsBox, noteBox] = await Promise.all([writing, details, note].map(node => node.boundingBox()));
      assert.ok(await arrow() < 0, 'open disclosure points up');
      assert.ok(Math.abs(before.x - after.x) < 1 && Math.abs(before.width - after.width) < 1 &&
        Math.abs(before.height - after.height) < 1, 'opening details keeps the composer geometry stable');
      assert.ok(detailsBox.y >= after.y + after.height && noteBox.y >= detailsBox.y + detailsBox.height &&
        Math.abs(noteBox.x - after.x) < 2, 'optional fields open below the writing area');

    } else {
      const sidebar = composer.locator('.mobile-composer-details');
      await sidebar.getByRole('heading', { name: 'Detalles del aporte' }).waitFor();
      await sidebar.locator('#comment').waitFor();
      assert.equal(await details.isVisible(), false);
      const box = await sidebar.boundingBox();
      assert.ok(box.x > before.x + before.width && Math.abs(box.y - before.y) < 2, 'desktop keeps details in a steady right column');
    }
    const note = composer.locator('#comment');
    const recipient = composer.locator('#counterparty');
    assert.ok(await composer.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
    for (const input of [note, recipient]) {
      const styles = () => input.evaluate(element => {
        const style = getComputedStyle(element);
        return { focused: document.activeElement === element, outline: style.outlineStyle, shadow: style.boxShadow };
      });
      await point(input);
      assert.deepEqual(await styles(), { focused: true, outline: 'none', shadow: 'none' },
        'optional text fields do not draw a ring after a pointer interaction');
      await composer.keyboard.press(input === note ? 'Tab' : 'Shift+Tab');
      await composer.keyboard.press(input === note ? 'Shift+Tab' : 'Tab');
      assert.ok((await styles()).focused && (await styles()).outline === 'solid',
        'optional text fields keep a keyboard focus ring');
    }
    const review = composer.getByRole('button', { name: 'Revisar solicitud', exact: true });
    assert.equal(await review.isEnabled(), false);
    await field.fill('Revisa las notas del encuentro.');
    await note.fill('Solo el primer apartado.');
    await recipient.fill('G');
    assert.equal(await review.isEnabled(), false, 'an unconfirmed recipient still blocks review');
    await recipient.clear();
    if (process.env.VESPI_COMPOSER_SHOTS) {
      await composer.screenshot({ path: process.env.VESPI_COMPOSER_SHOTS + (mobile ? '-mobile.png' : '-desktop.png') });
    }
    await review.click();
    await composer.getByRole('heading', { name: 'Revisa tu solicitud' }).waitFor();
    await composer.locator('.mobile-review-edit').click();
    await field.waitFor();
    assert.equal(await field.inputValue(), 'Revisa las notas del encuentro.');
    assert.equal(await note.inputValue(), 'Solo el primer apartado.');
    await composer.close();
  }
  console.log(`${name}: shared invitation header and accessible preferences fit at 320–390px in ES/EN; composer focus follows input modality.`);
} finally {
  await browser.close();
}