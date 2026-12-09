// Política de la luz (src/scene/lightPolicy.ts) en el navegador real.
// touch: ningún toque mueve la luz; en el paso final de reserva el haz se posa solo sobre el botón y no se mueve de ahí.
// mouse: el hover sigue moviendo el haz como siempre.
import { test, expect, type Page } from '@playwright/test';
import { boot, goStep, start3D, ndcOf, type StepId } from './helpers';

const dbg = (page: Page) => page.evaluate(() => structuredClone((window as any).__debug ?? {}));
const near = (a: { x: number; y: number }, b: { x: number; y: number }, tol: number) => Math.hypot(a.x - b.x, a.y - b.y) < tol;

/** toque "de mentira" sobre un control que abre otra pestaña: los eventos de puntero sin navegar */
const fakeTouch = (page: Page, sel: string) => page.$eval(sel, (el) => {
  const r = el.getBoundingClientRect(), o = { bubbles: true, pointerType: 'touch', clientX: r.left + 10, clientY: r.top + 10 };
  for (const t of ['pointerover', 'pointerdown', 'pointermove', 'pointerup']) el.dispatchEvent(new PointerEvent(t, o));
  el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: o.clientX, clientY: o.clientY })); // la emulación que dispara el navegador
  (el as HTMLElement).focus();
});

/** swipe horizontal (no cambia de paso) para ver que arrastrar tampoco mueve la luz */
async function drag(page: Page, x0: number, y0: number, x1: number) {
  await page.evaluate(([x0, y0, x1]) => {
    // WebKit de escritorio no deja construir Touch: ahí se arrastra solo con eventos de puntero
    let touch = true;
    try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); } catch { touch = false; }
    const t = (x: number) => [new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y0 })];
    if (touch) document.body.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: t(x0), changedTouches: t(x0) }));
    for (let x = x0; x <= x1; x += 20) {
      document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y0 }));
      if (touch) document.body.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: t(x), changedTouches: t(x) }));
    }
    if (touch) document.body.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: t(x1) }));
  }, [x0, y0, x1]);
}

test.describe('touch', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'solo en equipos táctiles');

  test('se detecta como touch', async ({ page }) => {
    await boot(page);
    expect((await dbg(page)).device).toBe('touch');
  });

  const CONTROLS: [StepId, string][] = [
    ['inicio', '.nav__cta'], ['galeria', '#galeria .btn'], ['opiniones', '[data-q-next]'], ['opiniones', '[data-q-play]'],
    ['agenda', '[data-cal-next]'], ['agenda', '[data-cal-types] button'], ['carta', '[data-tab="1"]'], ['datos', '#datos .btn'],
  ];
  test('tocar controles, el fondo o arrastrar no mueve la luz', async ({ page }) => {
    await boot(page);
    await start3D(page, true);
    for (const [step, sel] of CONTROLS) {
      await goStep(page, step);
      const vis = page.locator(sel).filter({ visible: true }).first();
      if (await vis.count()) {
        const box = await vis.boundingBox();
        // los links abren WhatsApp/Maps en otra pestaña: con esos se simulan solo los eventos de puntero
        if ((await vis.evaluate((e) => e.tagName)) === 'A') await fakeTouch(page, `${sel}:visible >> nth=0`).catch(() => fakeTouch(page, sel));
        else if (box) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      }
      await page.touchscreen.tap(30, 260); // fondo
      await drag(page, 40, 300, 340);
      const d = await dbg(page);
      expect(d.focus.k, `${step} ${sel}: el haz no tiene que ir a ningún control`).toBe(0);
      // la mira de los PAR barre sola: no queda donde tocó el dedo (x=340 → ndc 0.74, y=300 → ndc 0.29)
      const aim = await page.evaluate(() => (window as any).__stage.aim);
      expect(near(aim, { x: 340 / 195 - 1, y: 300 / 422 - 1 }, 0.02), `${step}: la mira siguió al dedo`).toBe(false);
    }
  });

  for (const [step, sel] of [['reservar', '#reservar .cta__ctas .btn:not(.btn--sec)']] as [StepId, string][]) {
    test(`${step}: el haz se posa solo sobre el botón y no se mueve`, async ({ page }) => {
      await boot(page);
      const live = await start3D(page, true);
      await goStep(page, step);
      await expect.poll(async () => (await dbg(page)).focus?.k, { message: 'enfoque automático' }).toBe(1);
      const btn = await ndcOf(page, sel);
      const before = (await dbg(page)).focus;
      expect(near(before, btn, 0.01), 'el target es el centro del botón').toBe(true);
      expect(await page.locator(`#${step}`).getAttribute('class')).toContain('is-lit');
      // tocar todo lo que hay en el paso no lo mueve
      const n = await page.locator(`#${step} .btn`).count();
      for (let i = 0; i < n; i++) await fakeTouch(page, `#${step} .btn >> nth=${i}`);
      await page.touchscreen.tap(30, 200);
      await drag(page, 20, 250, 360);
      const after = (await dbg(page)).focus;
      expect(after.k).toBe(1);
      expect(near(after, before, 0.005), 'el target no se movió').toBe(true);
      if (live) {
        // el 3D proyecta el target a la escena: en pantalla tiene que caer sobre el botón
        // (el target se mezcla con la intensidad: se espera a que llegue, no solo a que se encienda)
        await expect.poll(async () => {
          const lt = (await dbg(page)).lightTarget;
          return lt ? Math.hypot(lt.x - btn.x, lt.y - btn.y) : 9;
        }, { timeout: 8000, message: 'el haz del 3D tiene que caer sobre el botón' }).toBeLessThan(0.04);
      }
      // al salir vuelve a la coreografía base
      await goStep(page, 'datos');
      expect((await dbg(page)).focus.k).toBe(0);
    });
  }
});

test.describe('mouse', () => {
  test.skip(({ hasTouch }) => hasTouch, 'solo desktop');

  test('el hover mueve el haz y la mira sigue al mouse', async ({ page }) => {
    await boot(page);
    await start3D(page, false);
    expect((await dbg(page)).device).toBe('mouse');
    await goStep(page, 'reservar');
    expect((await dbg(page)).focus.k, 'sin enfoque automático en desktop').toBe(0);
    await page.hover('#reservar .cta__ctas .btn >> nth=0');
    const d = await dbg(page);
    expect(d.focus.k).toBe(1);
    expect(near(d.focus, await ndcOf(page, '#reservar .cta__ctas .btn'), 0.01)).toBe(true);
    await page.mouse.move(1300, 120);
    expect((await dbg(page)).focus.k).toBe(0);
    const aim = await page.evaluate(() => (window as any).__stage.aim);
    expect(near(aim, { x: 1300 / 720 - 1, y: 120 / 450 - 1 }, 0.01)).toBe(true);
  });
});
