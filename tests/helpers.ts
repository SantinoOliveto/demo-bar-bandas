import { expect, type Page } from '@playwright/test';

export const STEPS = ['inicio', 'la-casa', 'agenda', 'carta', 'galeria', 'opiniones', 'faq', 'reservar', 'datos'] as const;
export type StepId = (typeof STEPS)[number];


/** Abre la página y junta errores/warnings de consola y requests fallidos. */
export async function boot(page: Page, path = '/') {
  const issues: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') issues.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => issues.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => { if (!r.url().startsWith('data:')) issues.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) issues.push(`${r.status()}: ${r.url()}`); });
  await page.goto(path, { waitUntil: 'networkidle' });
  await page.waitForSelector('html.is-loaded');
  return issues;
}

/** Espera a que el 3D esté vivo (el loader lo espera: casi siempre ya lo está). false si quedó la imagen de respaldo. */
export async function start3D(page: Page, _touch?: boolean) {
  return page.waitForSelector('html.is-live', { timeout: 30_000 }).then(() => true, () => false);
}

/** Va a un paso por la API de pasos y espera a que termine la transición. */
export async function goStep(page: Page, id: StepId) {
  await page.evaluate((id) => {
    const i = [...document.querySelectorAll('[data-step]')].findIndex((e) => e.id === id);
    (window as any).__steps.go(i);
  }, id);
  await expect(page.locator('html')).toHaveAttribute('data-at', id);
  await page.waitForTimeout(1300); // transición (~1 s) + entrada del texto
}

export const stepIndex = (page: Page) => page.evaluate(() => (window as any).__steps.index as number);

/** Centro de un elemento en coordenadas normalizadas de pantalla (-1..1), como las usa la luz */
export const ndcOf = (page: Page, sel: string) => page.$eval(sel, (e) => {
  const r = e.getBoundingClientRect();
  return { x: ((r.left + r.width / 2) / innerWidth) * 2 - 1, y: -(((r.top + r.height / 2) / innerHeight) * 2 - 1) };
});
