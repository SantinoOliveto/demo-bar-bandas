// Datos e imágenes: que la Agenda cargue shows y que las imágenes clave respondan 200.
// Si esto falla, la página se ve "vacía" sin ningún error a la vista (pasó una vez: ver INFORME.md).
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { boot, goStep } from './helpers';

test('la agenda carga shows del JSON local (ninguno descartado)', async ({ page }) => {
  const issues = await boot(page);
  await goStep(page, 'agenda');
  // el JSON trae fechas relativas a hoy: entre este mes y los dos siguientes tienen que aparecer casi todos
  let days = 0;
  for (let m = 0; m < 3; m++) {
    await expect(page.locator('[data-cal-status]')).not.toContainText('Cargando');
    days += await page.locator('#agenda .day.has-ev').count();
    if (m < 2) await page.locator('[data-cal-next]').click();
  }
  expect(days, 'días con show en la grilla').toBeGreaterThanOrEqual(6);
  expect(issues.filter((i) => i.includes('[agenda]')), 'shows o fotos descartados').toEqual([]);
});

test('si el adaptador falla, la agenda muestra un error claro con reintento', async ({ page }) => {
  await page.route('**/data/shows.example.json', (r) => r.fulfill({ status: 500, body: 'boom' }));
  await page.goto('/#agenda');
  await page.waitForSelector('html.is-loaded');
  const status = page.locator('[data-cal-status]');
  await expect(status).toContainText('No pudimos cargar la agenda');
  await expect(status.locator('[data-retry]')).toBeVisible();
  // reintento: ahora el server responde bien y la agenda carga
  await page.unroute('**/data/shows.example.json');
  await status.locator('[data-retry]').click();
  await expect(status).not.toContainText('No pudimos');
});

test('las imágenes clave responden 200', async ({ request }) => {
  const shows = JSON.parse(readFileSync('public/data/shows.example.json', 'utf8')) as { participantes: { fotos: { url: string }[] }[] }[];
  const fotos = shows.flatMap((s) => s.participantes.flatMap((p) => p.fotos.map((f) => '/' + f.url)));
  const config = readFileSync('src/config.ts', 'utf8');
  // renders citados en la config (galería, carta, pósters de cada paso)
  const names = [...new Set([...config.matchAll(/'((?:stage-)?[a-zA-Z-]+)'/g)].map((m) => m[1]))];
  const renders = names.filter((n) => /^(stage-[a-zA-Z]+|beer|burger|fernet|oldfashioned|picada|guitar(-body)?|amp|mic|drums|cymbal|cable)$/.test(n)).map((n) => `/renders/${n}-960.webp`);
  const urls = [...new Set(['/logo.png', '/logo-240.webp', '/logo-480.webp', '/logo-860.webp', '/favicon.ico', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest', '/og.jpg', '/sw.js', '/renders/hero-p-1140.avif', '/renders/hero-p-1140.webp', '/renders/hero-l-2400.avif', '/renders/hero-l-1800.webp', '/data/shows.example.json', '/renders/stage-wide-960.webp', '/renders/stage-wide-m-960.webp', ...fotos, ...renders])];
  expect(renders.length).toBeGreaterThan(8);
  const bad: string[] = [];
  for (const u of urls) { const r = await request.get(u); if (r.status() !== 200) bad.push(`${r.status()} ${u}`); }
  expect(bad).toEqual([]);
});

test('ninguna imagen de la página queda rota', async ({ page }) => {
  await boot(page);
  for (const id of ['inicio', 'carta', 'galeria', 'datos'] as const) await goStep(page, id);
  const broken = await page.$$eval('img', (is) => is.filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')));
  expect(broken).toEqual([]);
});
