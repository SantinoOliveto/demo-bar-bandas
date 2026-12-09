# Informe de revisión · 26/11/2026

Revisé la demo completa con Playwright en 360, 390 y 430 (mobile táctil), 768×1024 y 1024×1366 (tablet) y 1440 y 1920 (desktop), en Chromium y en WebKit. Abajo va lo que encontré y lo que arreglé, por sección. Las imágenes de antes y después están en `docs/informe/`; en cada una, la izquierda es antes y la derecha, después.

## 1. Agenda vacía y sin imágenes

**Causa.** No se borró ningún archivo: `git status` no muestra nada eliminado y ningún request daba 404. El JSON de ejemplo escribe las fotos con rutas relativas (`"renders/guitar-960.webp"`), pero `validateShow` solo aceptaba URLs que empezaran con `http(s)://` o con `/`. Como cualquier foto inválida descartaba el show entero, se caían los 10 shows y la agenda mostraba "Todavía no hay nada cargado" sin ningún error a la vista (solo diez `console.warn`). El problema ya estaba en el commit inicial. `npm run check:agenda` lo detectaba, pero nadie lo corrió antes de entregar.

**Arreglo de raíz:**

- `src/agenda/repository.ts`: el adaptador local resuelve las rutas relativas contra `BASE_URL`. El adaptador local sigue siendo el default cuando no hay `VITE_SHOWS_API_URL`.
- `src/agenda/core.ts`: una foto o un link inválido se descartan solos, con `console.warn`. El show queda. Si lo que falla es el esquema del show (fecha, tipo, entrada), se descarta solo ese show.
- El estado de error del adaptador HTTP ya existía ("No pudimos cargar la agenda", con reintento y link a WhatsApp). Ahora tiene un test.
- Tests nuevos: `tests/data.spec.ts` (la agenda carga shows sin descartar ninguno, error con reintento, imágenes clave en 200, ninguna imagen rota) y `scripts/check-agenda.ts` ampliado.

![Agenda](docs/informe/agenda.jpg)

## 2. Luz en mobile

**Qué pasaba:**

- La mira de los PAR seguía `pointermove` sin mirar el tipo de puntero. En cualquier equipo táctil que reporte puntero fino (laptops táctiles, Samsung con S-Pen o DeX, tablets con lápiz), arrastrar el dedo movía la luz.
- `pointerdown` mandaba el haz al botón con cualquier tipo de puntero, y `focusin` también reaccionaba al foco programático de la ficha.
- Había tres criterios distintos para decidir si el equipo era "mobile".
- El haz "terminaba arriba": el shader apagaba el cono a lo largo del haz y, al estirarlo hacia el piso, la mitad de abajo desaparecía.

**Qué cambié:**

- `src/scene/lightPolicy.ts`: una sola función decide qué puede mover la luz según el equipo (`(hover: none) and (pointer: coarse)`) y el paso.
- `src/scene/stageLight.ts` es ahora el único módulo que escribe `stage.aim` y `stage.focus`. Saqué de `main.ts` todos los listeners que tocaban la luz.
- En cualquier equipo, solo un puntero de tipo `mouse` mueve la luz.
- En touch, en "Tu mesa" y en el cierre, el target es el centro real del botón y se relee en cada frame (sigue al botón con rotación, resize y la barra de URL). El cono queda visible hasta el piso y hay un pozo de luz real en el piso, más el pozo CSS. El botón principal se enciende.
- El enfoque espera a que termine de entrar el último elemento del paso (~1,5 s) y se agenda con el reloj de GSAP, no con `setTimeout`. Bajo carga, el test mostró que GSAP estira las entradas (*lag smoothing*) y el haz arrancaba persiguiendo un botón que todavía se movía. En un teléfono lento pasaría lo mismo.
- Medido en el navegador: el haz del 3D cae a menos del 4 % de pantalla del centro del botón (en la última medición, 0,5 %). Tocar botones, el fondo, arrastrar o hacer swipe no lo mueve. Lo verifiqué tres veces seguidas en los cuatro proyectos en paralelo.

![Tu mesa](docs/informe/luz-mesa.jpg)
![Cierre](docs/informe/luz-cierre.jpg)

## 3. Revisión completa

### Accesibilidad (axe-core en cada paso y en los cuatro proyectos)

- Los puntos del indicador medían 9×16 px en touch y además tenían `pointer-events: none`: eran botones que no se podían tocar. Ahora miden 24×24 px y funcionan. Los usan VoiceOver y TalkBack, que no pueden hacer el swipe propio.
- Los días con show tenían un nombre accesible que no contenía el texto visible (`label-content-name-mismatch`). Ahora empieza con el número y la banda.
- Las listas con scroll de la Carta y de Preguntas no se podían enfocar con teclado. Ahora son regiones enfocables.
- **Contraste real sobre la escena** (medido sobre capturas, texto contra el 5 % más claro del fondo):
  - números de días sin show: 3:1, ahora más de 4,5:1;
  - letra chica del footer: 4,2:1, ahora más de 4,5:1;
  - kicker del hero en desktop cuando pasa un PAR por detrás: 2,9:1, ahora más de 3:1 con un velo suave a la izquierda.
- Resultado: AA en todos los pasos a 390, 768 y 1440. Lighthouse da 100 en accesibilidad en mobile y desktop.

### Layout

- **Galería:** abría con el render de la pantalla, que se leía como un disco gris, y en vertical dejaba dos franjas vacías. Ahora abre con la batería, la pantalla queda al final y en pantallas verticales la foto llena el cuadro (recorte 4:5).
- **Footer:** las lentes de los PAR pasaban por detrás de la dirección y "Jueves a sábado, desde las" dejaba un "20" solo en el renglón de abajo. Ahora hay más velo hasta los renglones y un espacio duro en "las 20".
- Chips de la Agenda y pestañas de la Carta: son filas con scroll horizontal. Alargué el fundido del borde para que se note que se deslizan.
- El tubo de luz del jardín, cortado contra el borde en tablet, se leía como una línea blanca de UI. Ahora es cálido y no blanco quemado (no toqué el modelado).
- Sin overflow horizontal, sin texto cortado y sin header encima del contenido en ningún paso ni en ningún tamaño (`tests/health.spec.ts`).

![Galería](docs/informe/galeria.jpg)
![Footer](docs/informe/footer.jpg)

### Navegación

- Cambiar el hash desde afuera (por ejemplo, tipear `#faq`) no llevaba al paso. Ahora sí. Los pasos no apilan historial, así que "atrás" sale de la página en lugar de recorrer pasos. Es a propósito.
- Verificado con tests: teclado (flechas, AvPág, espacio, Inicio y Fin), teclas repetidas durante la transición (avanza un solo paso), rueda con una cola de inercia de 1,8 s (un solo paso), swipe, puntos, links del header, deep links y scroll interno.

### Animaciones

- **Inventario:** cambio de paso (texto que sale, cámara, texto que entra), reveal de titulares, recorrido de "La casa", luz, botones (pulso de línea, lámpara, flecha), indicadores de pestañas, puntos, carrusel, bottom sheet, cambio de categoría (barrido y entrada de ítems), cambio de mes, loader, burbujas y loop de la pantalla.
- Había 15 duraciones sueltas y varias transiciones sin curva. Ahora son 3 curvas y 5 duraciones como tokens (`:root` en CSS, `src/motion.ts` en GSAP), documentadas en el README.
- Los indicadores de pestañas, los puntos, el skip link y el carrusel animaban `width`, `height` o `top`. Ahora animan solo `transform`.
- Revisé frames de cada transición: el texto viejo se va antes de que entre el nuevo y nunca se mezclan. Si se navega rápido, el estado final queda bien (hay test).

### Rendimiento

| | Antes | Después |
|---|---|---|
| Lighthouse mobile | 81 (LCP 4,3 s) | 99 (LCP 1,5 s) |
| Lighthouse desktop | 100 | 100 |
| Peso inicial (mobile) | 604 KiB | 408 KiB |
| CLS | 0,005 | 0,007 |

- **LCP:** el loader esperaba fuentes y póster (hasta 2,5 s) y 300 ms más. Ahora espera solo las fuentes (máximo 1 s), porque el póster ya viene precargado.
- **Logo:** el del header era un PNG de 260 KB que se mostraba a 70 px. Ahora es WebP de 18 a 66 KB según el tamaño. El PNG queda solo como textura del 3D.
- **FPS** en mobile con CPU 4 veces más lenta: 57 a 68 en reposo y 59 en transición, con DPR 1,5.

### Copy

El copy ya sonaba natural. Lo único que sobraba era el chiste del nombre repetido ("Con ese nombre, el whisky…" en La casa y en Tragos). La nota de Tragos ahora dice "Clásicos de barra. El fernet, como lo pidas.".

## Pendiente

- **WebKit:** WebKit de escritorio no deja sintetizar eventos `Touch`, así que en el proyecto `iphone` el swipe y el arrastre de la ficha se saltean. Se prueban en Chromium mobile. Para tenerlos en Safari real hace falta un iPhone.
- **Frames de transición:** salen un poco más tarde que el 25, 50 y 75 % nominal por la latencia de la captura. Alcanza para ver que los textos no se mezclan, pero no es una medición exacta de la curva.
- **FPS:** los medí con la GPU de una PC y la CPU emulada 4 veces más lenta. Falta confirmarlo en un teléfono de gama media real.
