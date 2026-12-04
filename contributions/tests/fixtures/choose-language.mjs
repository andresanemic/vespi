/** Exercise the language switch exposed by the current page. */
export async function chooseLanguage(page, language) {
  const select = page.locator('select[data-language]:visible, select[aria-label="Idioma"]:visible, select[aria-label="Language"]:visible').first();
  if (await select.isVisible()) {
    await select.selectOption(language);
    return;
  }
  const preferences = page.locator('.v-preferencias:visible, .v-acceso-ajustes:visible').first();
  const open = await preferences.isVisible() && !await preferences.evaluate(node => node.open);
  if (open) await preferences.locator('summary').click();
  await page.getByRole('group', { name: /Idioma del sitio|Site language/ })
    .getByRole('button', { name: language.toUpperCase(), exact: true }).click();
  if (open && await preferences.evaluate(node => node.open)) await preferences.locator('summary').click();
}
