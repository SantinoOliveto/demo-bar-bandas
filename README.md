# Whiskey · demo de sitio para un bar con escenario

Landing de una sola página para **Whiskey Resto Bar (Carlos Casares 970, Castelar)**. El escenario 3D, modelado por código a partir de `reference/fotobar.jpeg`, es el fondo fijo de toda la página. La página funciona **por pasos**: cada sección ocupa la pantalla y un gesto (rueda, swipe, flecha, AvPág o espacio) pasa al siguiente mientras la cámara viaja a otra toma. Las imágenes son renders generados por código: no hay fotos de stock.

Los artistas, precios y testimonios son **inventados** para la demo. Las respuestas del FAQ marcadas como `SUPUESTO` en `src/config.ts` (reservas sin mesa, menores, estacionamiento) y la hora de cierre hay que confirmarlas con el bar.

## Correrlo

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # genera dist/
npm run preview        # sirve dist/ en http://localhost:4173
npm run check:agenda   # self-check de la lógica de la agenda (fechas, validación, .ics)
npm run check:stagelight  # self-check de la política de la luz (ver "Política de la luz del escenario")
npm run test:e2e       # suite de Playwright (ver "Tests")
npm run dev:lan        # dev accesible desde el teléfono (ver "Verla en un teléfono")
npm run preview:lan    # build de producción accesible desde el teléfono
npm run tunnel         # link público con HTTPS (con preview:lan andando)
npm run hero-shot      # imagen de respaldo del hero = frame 0 del 3D (ver "Carga")
npm run analyze        # mapa del bundle en dist/stats.html
npm run shots -- out/  # con npm run dev andando: capturas de cada paso y de cada transición en 6 tamaños + chequeos
node scripts/icons.mjs # favicon.ico, apple-touch-icon e íconos del manifest, a partir de public/logo.png
node scripts/og.mjs    # imagen para compartir (public/og.jpg, 1200×630)
SITE_URL=https://tu-dominio npm run build   # build con og:image y og:url absolutas (ver "Vista previa al compartir")
```

Requiere Node 20 o superior (22.18+ para `check:agenda` y `check:stagelight`, que corre TypeScript directo). La carpeta es autocontenida.

## Carga: el loader espera solo al hero y se va con el 3D ya fluido

El loader (logo sobre negro cálido, línea ámbar con el progreso real y salida con el haz encendiéndose sobre el escenario) tapa la página hasta que el 3D está en vivo y estable. No hay imagen intermedia: al irse, lo que se ve ya es el 3D.

**Qué espera el loader** (`createHero` en `src/scene/hero.ts`, marcas `hero:*`):

| Etapa | Qué pasa | Dónde |
|---|---|---|
| Descarga | three.js, el hero, el Worker y el logo del bombo, todo desde el primer milisegundo | `modulepreload` de los chunks y un script inline que arranca el Worker apenas llega el HTML (plugin `whiskey-critical` en `vite.config.ts`) |
| Texturas y geometría | Píxeles de las texturas procedurales y geometría fija ya fusionada por material, en 3 Workers en paralelo | `src/scene/texBake.worker.ts`, `src/scene/bake.ts`, `mergedArrays` en `src/models/merge.ts` |
| Contexto WebGL | Renderer y environment map, mientras llegan los Workers | `createHero` |
| Escena | La página arma los objetos reproduciendo los píxeles del Worker y usa su geometría fusionada (si no coincide, la calcula ella: más lento, nunca distinto) | `texReplay`, `mergeStatic` |
| Shaders y texturas | Todos los programas de todos los pasos en paralelo (`KHR_parallel_shader_compile`) mientras se suben las texturas a la GPU | `compileAll` |
| Primer frame | Toda la escena dibujada una vez, sin recorte por cámara y con lo oculto incluido: geometría, sombras y vidrio quedan subidos | `createHero` |
| Fluido | 10 frames seguidos dentro del presupuesto en el plano general (el más pesado), con la CPU real del equipo. Si no llega, baja resolución y después efectos (detrás del loader eso no se ve) | `warmStep` |

Lo demás (fotos de la Carta y la Galería, pósters, logo del footer) se pide al llegar a cada paso, nunca en medio de un cambio de paso.

**Respaldo:** la imagen del hero (`public/renders/hero-*`, el frame 0 exacto del 3D) solo se usa si el 3D no puede: sin WebGL2, error, `prefers-reduced-motion`, `?no3d`, un equipo que ni en el nivel más bajo pasa de ~23 fps, o si se cumple el tope de 12 s. En la entrada normal ni se descarga (va con `data-srcset`). Si el 3D llega después del tope, entra con un fundido quieto en su frame 0 (`stage.hold`), sin corte. Para regenerarla cuando cambie la escena, la toma `wide`, las luces, los materiales o el logo:

```bash
npm run hero-shot             # captura y escribe public/renders/hero-* y src/hero-lqip.json
node scripts/hero-shot.mjs --check   # además compara la imagen con el frame 0 en vivo (capturas en test-results/)
```

**Segunda visita:** los Workers guardan su resultado en IndexedDB (funciona también por http en la red local) con la URL del worker como versión: si cambia un modelo, el hash cambia y se rehace. Ocupa ~40 MB en mobile y ~80 MB en desktop (píxeles sin comprimir: leerlos es mucho más rápido que descomprimirlos), una entrada por parte, sin acumular versiones. Los chunks salen del service worker.

**Medir:** `node scripts/perf.mjs [url] [corridas] [mobile|desktop] [--repeat]` contra un build servido (`npm run build && npx vite preview --port 4180`). Mobile = Pixel 7 con 4G lenta (150 ms, 1,6 Mbps) y CPU 4x; desktop = 1440×900. `--repeat` mide la segunda visita (`RELOAD=1`: recarga en la misma pestaña). Da las marcas de cada etapa y cuánto tardó cada una. En un teléfono real: `npm run preview:lan`, abrir `http://IP:4173/?perf` y mirar la consola con Chrome remote debugging (`chrome://inspect`): sale la misma tabla de etapas.

| 3D en vivo (loader afuera) | Loader original | Imagen + 3D diferido | Ahora |
|---|---|---|---|
| Mobile, primera visita | 9,3 s | 12,1 s | 4,5–5,3 s |
| Mobile, segunda visita | — | 8,4 s | 1,4–1,9 s |
| Desktop, primera visita | 6,8 s | 6,4 s | 2,6–2,9 s |
| Desktop, segunda visita | — | 6,5 s | 1,4–1,7 s (2,3 s si se recarga apenas se cerró, con la GPU liberando el contexto anterior) |

Mobile, primera visita, por etapa (ms con CPU 4x, antes → ahora): fusión de geometría 1600 → 40–80 (la hace el Worker), espera de las texturas 557 → 0–40 (3 Workers en paralelo que arrancan con el HTML), subida de texturas 526 → ~350 (en paralelo con la compilación), primer frame 435 → ~200 (uno solo en vez de uno por toma). Lo que queda: ~2,7 s de red (450 KB a 1,6 Mbps; three.js son 148 KB) y ~1,5 s de armar la escena, compilar y verificar los frames.

**Caché y hosting:**

- `assets/` lleva hash en el nombre: `Cache-Control: public, max-age=31536000, immutable`. `renders/` no lleva hash (los scripts los pisan): un día, con `stale-while-revalidate`. El HTML y `sw.js`: `no-cache`.
- `vercel.json` y `netlify.toml` ya traen esos encabezados y el build. Los dos hostings comprimen solos con Brotli o gzip.
- **Otro hosting** (nginx, Apache, un bucket con CDN): publicar `dist/`, poner esos tres `Cache-Control` por ruta y activar Brotli o gzip para `text/html`, `text/css`, `application/javascript`, `application/json` e `image/svg+xml` (las imágenes AVIF/WebP ya vienen comprimidas). En nginx: `gzip on; gzip_types ...;` (o `brotli on;` con el módulo) y un `location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }`.
- `public/sw.js`: service worker liviano, se registra después del `load` y solo en producción (necesita HTTPS: por la IP de la red local no corre; con `npm run tunnel` sí). `assets/` sale de la caché primero; el HTML va por la red primero (sin red, lo guardado); el resto se sirve de la caché y se actualiza en segundo plano.
- `npm run preview:lan` sirve con gzip (lo hace `vite preview`), parecido a producción para medir en el teléfono.

**Volver al hero sin trabones** (`tests/vuelta.spec.ts`): el plano general es el más pesado y ahí se juntaban varias cosas.

- Un material compartido entre mallas fusionadas e `InstancedMesh` (`nickel`, `plasticBlack`) hacía que three recalculara el programa 8 veces por frame (mucha basura y GC). Los instanciados usan un clon.
- El escalador de DPR subía en los planos cerrados y bajaba al volver al hero, en loop: cada cambio redimensiona el canvas y era un tirón de 200 a 550 ms. La resolución ahora se calibra solo detrás del loader, en el plano general; en vivo solo bajan efectos, sin redimensionar.
- La fusión agrupa por parámetros de material y no por objeto: el hero pasó de 115 a 73 draw calls en mobile (de 196 a 111 en desktop) con la misma imagen (la diferencia contra el frame 0 capturado antes sigue en 1,8/255).
- El click que cambia de paso forzaba un recálculo de estilos de toda la página (gsap leyendo estilos sucios): ahora la transición se arma antes de tocar `inert` y con valores de partida explícitos.
- Sin objetos nuevos en el loop: `sample()` reusa su resultado y la pantalla del fondo arma sus degradados una sola vez.

Ida y vuelta al hero ×8, 3 veces, con CPU 4x desde la carga, en el build: antes el peor frame por vuelta iba de 200 a 550 ms en la mayoría y el canvas se redimensionaba casi siempre; ahora el máximo es 50 ms, el p99 16,8 ms y el canvas no cambia.

## Vista previa al compartir, favicon y datos estructurados

- **Favicon:** el logo entero, sin fondo. Los íconos de la app (iOS y manifest) llevan la "W" del logo sobre el negro cálido, con la línea ámbar de los botones. El logo es raster, así que no hay favicon SVG: `favicon.ico` (16/32/48), `apple-touch-icon.png` (180), y `icon-192`, `icon-512` y uno maskable en `manifest.webmanifest`. Se regeneran con `node scripts/icons.mjs`.
- **Open Graph y Twitter Card** en `index.html`, con `public/og.jpg` (1200×630, ~80 KB: el escenario renderizado, el logo y una línea). Se regenera con `node scripts/og.mjs`.
- **URLs absolutas:** WhatsApp, Instagram, X y Facebook no aceptan rutas relativas en `og:image`. El build las completa con `SITE_URL` (`SITE_URL=https://tu-dominio npm run build`); sin ella avisa y quedan relativas. En `vite.config.ts`, el plugin `whiskey-seo` hace ese reemplazo (`%SITE%`).
- **JSON-LD** (`BarOrPub`): nombre, dirección, horario, teléfono (el de WhatsApp) y redes. Lo arma el mismo plugin con los datos de `src/config.ts` (`BAR`, `SOCIAL`, `WHATSAPP_NUMBER`), así no hay dos copias.
- Para verificar la vista previa ya publicada: pegá el link en <https://www.opengraph.xyz> o en el depurador de Facebook (`developers.facebook.com/tools/debug`); WhatsApp usa los mismos tags.

## Footer: próxima fecha

- El logo aparece una sola vez: en este paso el del header se apaga con un fundido. Un haz real del escenario cae sobre el logo en desktop (`data-light-rest`); la toma `footer` muestra la sala con el escenario debajo del logo.
- **Próxima fecha:** sale del mismo repositorio de la Agenda (`createShowsRepository`); el link `#show=<id>` abre su ficha. Si no hay fechas, la fila no aparece.
- **Dirección** con "Cómo llegar" (Google Maps) y **redes** como íconos de 48 px con nombre accesible.
- Columna única en mobile; en desktop, logo y estado a un lado, datos y redes al otro.

## Verla en un teléfono

No sirvas la carpeta del proyecto con un servidor estático cualquiera (`npx serve`, Live Server, `python -m http.server`): el `index.html` del código fuente apunta a `src/main.ts`, que es TypeScript sin compilar (el servidor lo manda como `video/mp2t` y el navegador lo rechaza), el CSS se importa desde ese archivo y las imágenes viven en `public/`. Resultado: HTML plano, sin estilos ni JS y con el logo roto. Hay que usar Vite (dev) o servir el `dist/` del build.

**Misma red Wi-Fi**

1. `npm run dev:lan` (o `npm run preview:lan` para ver el build de producción, que es lo que se publica).
2. Vite muestra la dirección en la línea `Network:`, por ejemplo `http://192.168.0.51:5173/` (preview: puerto `4173`). Si no la muestra, sacá la IP de la PC con `ipconfig` (Windows; la "Dirección IPv4" del adaptador Wi-Fi o Ethernet) o `ipconfig getifaddr en0` (macOS).
3. Abrí esa dirección en el teléfono.

Si no carga:

- El teléfono tiene que estar en la misma red que la PC, y no en la red de invitados (aísla a los equipos entre sí).
- El Firewall de Windows tiene que dejar entrar a Node: aceptá el aviso la primera vez, o en PowerShell como administrador: `New-NetFirewallRule -DisplayName "Vite LAN" -Direction Inbound -Protocol TCP -LocalPort 5173,4173 -Action Allow`.
- Algunas APIs solo existen en HTTPS (contexto seguro). Esta web no usa ninguna, pero si hace falta probar algo así, usá el túnel.

**Link público con HTTPS (desde cualquier lado)**

1. En una terminal: `npm run preview:lan`.
2. En otra: `npm run tunnel` (descarga `cloudflared` la primera vez, sin cuenta). Imprime un link `https://<algo>.trycloudflare.com`.
3. Abrí ese link en el teléfono. Vite ya permite ese dominio (`allowedHosts` en `vite.config.ts`).

**Por qué el build funciona servido desde cualquier lado:** `base: './'` en `vite.config.ts` deja todas las rutas relativas (también las del HTML y las fuentes), así que el `dist/` anda en la raíz de un dominio, en una subcarpeta o por IP. Las fotos de la agenda se resuelven contra la página (`asset()` en `src/agenda/repository.ts`).

**Si el JS no carga o falla al arrancar:** el CSS va inline en el HTML, así que la página se ve con estilo igual. El hero está escrito en el HTML, el script inline vuelve a la página común si el JS no llega a cargar, y cada paso queda como una sección común con su póster de fondo. Si el arranque tira una excepción, la página vuelve sola a esa versión.

## Qué editar y dónde

| Quiero cambiar… | Archivo |
|---|---|
| **Número de WhatsApp** (placeholder `5491100000000`) | `src/config.ts` → `WHATSAPP_NUMBER`. Formato internacional sin `+`, espacios ni guiones |
| Mensajes prearmados de WhatsApp (mesa y cumple/evento del paso final, reserva de una noche) | `src/config.ts` → `MESSAGES` |
| Textos del hero y "La casa" | `src/config.ts` → `HERO`, `PITCH` (el hero se escribe en el HTML al hacer el build: después de cambiarlo, `npm run hero-shot` solo si cambia la escena) |
| Texto y botones del paso final ("¿Venís este finde?") | `index.html` → `#reservar` |
| Recorrido de cámara, luz y atenuado por paso | `src/config.ts` → `JOURNEY` (y los planos en `SHOTS` de `src/models/stage.ts`) |
| Redes del footer (placeholders) | `src/config.ts` → `SOCIAL`. Instagram y WhatsApp se muestran siempre (WhatsApp usa `WHATSAPP_NUMBER`); YouTube, Spotify, TikTok y Facebook, solo si tienen URL |
| Logo | `public/logo.png` y sus WebP (`logo-240/480/860.webp`). Va en el header, en el footer y en el parche del bombo (`logo-860.webp`; si cambia, `npm run hero-shot`) |
| Agenda | `public/data/shows.example.json` (o una API: ver más abajo) |
| Carta, precios y etiquetas ("la más pedida"…) | `src/config.ts` → `MENU` (`tag` es opcional) |
| Galería, testimonios, FAQ, dirección, horarios | `src/config.ts` |
| Colores, tipografías, espaciados | `src/styles/main.css` → variables en `:root` (`--amber` es el único acento) |

## Pasos

El documento no scrollea. `index.html` tiene un `<section data-step>` por paso y **el orden del HTML es el orden de la página**:

1. Inicio · 2. La casa · 3. Agenda · 4. Carta · 5. Galería · 6. Opiniones · 7. Preguntas · 8. Reservar ("¿Venís este finde?": mesa o cumple/evento, el único paso de reserva) · 9. Dónde y cuándo (footer). `#reservar` es el link directo; los links viejos a `#mesa` llevan ahí

- **Reordenar:** mové el `<section>` en `index.html`. El indicador lateral, los links `#id` y la cámara se adaptan solos.
- **Agregar un paso:** sumá `<section class="step" id="nuevo" data-step aria-label="Nombre">` con su contenido adentro de un `<div class="step__in">`, y una entrada `nuevo` en `JOURNEY`. Marcá con `data-in` lo que tiene que entrar con stagger.
- **Si el contenido no entra:** poné la lista dentro de un elemento con `data-scroll` (clase `.scroll` para el fundido en los bordes). El gesto mueve esa lista y recién en el borde, con un gesto nuevo, cambia de paso. Si un paso entero no entra, scrollea adentro como último recurso.
- **Ningún paso puede desbordar, ni por un píxel:** si un paso tiene scroll propio, el primer swipe lo consume y el contenido "rebota" antes de cambiar de paso. Ojo con los pseudo-elementos absolutos (pozos de luz, halos) que se salen por abajo de la caja: suman scroll. Los mensajes de estado de la Agenda (cargando, vacío, error) van superpuestos sobre la grilla por lo mismo. `tests/polish.spec.ts` lo verifica en 360×640, 390 y 430.
- **Navegación:** `src/steps.ts`. Rueda y trackpad (un gesto = un paso, la inercia no salta dos), swipe vertical, flechas, AvPág/RePág, espacio, Inicio/Fin y los links `#agenda`, `#carta`, etc. Los controles con teclas propias (calendario, pestañas, carrusel) llevan `data-keys-local`.
- **Por qué un controlador propio y no scroll-snap nativo:** con el documento quieto, la barra de URL de iOS y Android no se mueve y no hay rebote, y el snap nativo no garantiza un paso por gesto con inercia ni sabe esperar al scroll interno.
- **Transición** (`transition()` en `src/main.ts`, ~1 s): sale el texto (fade y un leve desplazamiento, 0,32 s), la cámara viaja (0,95 s) y el texto nuevo entra con stagger cuando la cámara llega. Nunca hay dos textos en pantalla a la vez. Con `prefers-reduced-motion` es un fundido sin movimiento de cámara.
- Accesibilidad: cada paso es una región con `aria-label` y recibe el foco al llegar; los pasos ocultos son `inert`. La URL queda como `#id` del paso.

## El recorrido de cámara

Hay un solo `<canvas>` fijo detrás de todo (`.stage`). Cada paso tiene una toma en `JOURNEY` (`src/config.ts`). Al cambiar de paso, el 3D congela la toma actual y la mezcla hacia la nueva. Si un paso trae una lista de tomas (como "La casa"), la cámara las recorre en loop mientras el paso está en pantalla: la última toma repite la primera, así vuelve a empezar sin salto.

| Paso | Toma (`SHOTS`) | Luz | Atmósfera |
|---|---|---|---|
| Inicio | `wide`: la sala completa | PAR ámbar | Limpia |
| La casa | `drums` → `amps` → `mic` → `lights` → `drums`, en loop: 2,9 s por plano (~1,9 s de viaje con `power3.inOut` y ~1 s quieta en cada objeto; `TOUR_SEG` en `main.ts`) | Haces fuertes | Velo leve; degradé abajo para el texto |
| Agenda | `agenda`: pared con la pantalla redonda | Suave; al abrir una noche toman el color del tipo de evento | Velo fuerte y desenfoque |
| Carta | `menu`: picado hacia el techo | Baja | Velo fuerte y desenfoque |
| Galería | `amps` | Baja | Velo fuerte |
| Opiniones | `quotes`: guitarra | Baja | Velo fuerte |
| Preguntas | `faq`: consola | Algo fría | Velo fuerte y desenfoque |
| Reservar | `cta`: de frente, todo encendido | Haces fuertes | Degradé abajo para el CTA; en touch, un haz se posa solo sobre el botón de WhatsApp |
| Dónde y cuándo (footer) | `footer`: la sala entera desde el fondo, el escenario bajo el logo | En desktop, un haz cae sobre el logo; en touch, nada | Velo medio, más oscuro del lado de los datos |

**Cómo tocarlo**

- **Mover una toma:** `SHOTS` en `src/models/stage.ts` (`pos`, `look`, `fov`; metros, la tarima mide 0,42 m).
- **Luz y atenuado de un paso:** su entrada en `JOURNEY`. Los parámetros de `look()` son:
  - `dim` y `blur`: velo y desenfoque, de 0 a 1 (el blur es solo en desktop)
  - `beam`: intensidad de los haces
  - `cool`: 0 es ámbar y 1 es luz fría
  - `poster`: el render que se ve sin 3D
  - `focus` / `focusP`: dónde cae el punto de mira en pantalla (0..1) en horizontal y en vertical. Sirve para que el sujeto quede arriba en mobile y deje libre la zona del texto.
- **Ver una toma suelta:** con `npm run dev`, abrí `/scripts/render.html?id=stage-<toma>`.

**Calidad y respaldo**

- **Niveles de calidad** (`src/scene/quality.ts`): alto, medio y bajo. Lo que cambia son los efectos: resolución de render, polvo, sombras y fps de lo que queda detrás de un paso atenuado. **La geometría y las texturas de los modelos son siempre las mismas.**

  | | Alto | Medio | Bajo |
  |---|---|---|---|
  | DPR (tope / piso) | 2 / 1 (desktop: piso 0,75) | 1,5 / 1 (desktop: 0,75) | 1,15 (1,25 desktop) / 0,75 |
  | Polvo | 100 % | 60 % | 35 % |
  | Conos de todos los PAR | desktop | desktop | desktop (en mobile, solo el del enfoque) |
  | Sombras en tiempo real | desktop | no | no |
  | Pantalla del fondo | 15–20 fps | 12 fps | 8 fps |
  | Tope de fps en reposo / tras un paso atenuado | — / 30 | — / 30 | 30 / 20 |

  - **Cómo se elige:** durante la carga, detrás del loader y siempre en el plano general, el más pesado (ver "Carga"). Arranca en alto (desktop) o medio (táctil) con el DPR al tope; cada 12 frames mira la mediana: si no entra en el presupuesto baja el DPR (de a 0,25, o 0,5 si está muy lejos) y, ya en el piso, el nivel (directo a bajo si está muy lejos: cada cambio de sombras recompila). Recompilar ahí no se ve.
  - **Ya en la página no se recompila ni se redimensiona nada:** después de entrar, si el FPS cae (más de 24 ms en 3 ventanas de 30 frames) solo bajan los efectos baratos (polvo, conos, pantalla). Las sombras quedan como se decidieron. Antes el nivel cambiaba en vivo, prender o apagar sombras y bloom recompilaba todos los materiales (tirones de 2 a 3 s), el tirón hacía caer el FPS y volvía a bajar de nivel: era la causa principal del "tilde" en desktop.
  - **Resolución fija en vivo:** antes había un escalador que subía el DPR en los planos cerrados y lo bajaba al volver al hero, en loop; cada cambio redimensiona el canvas y era un tirón de cientos de ms. Ahora se decide solo en la carga. En `npm run dev`, `?fixdpr` lo deja en el tope.
  - **Para probar uno a mano:** `?quality=low`, `?quality=medium` o `?quality=high` (también en producción). En dev, `window.__debug` muestra nivel, DPR y `benchMs` (mediana del calentamiento), y `window.__heroStats()` devuelve draw calls, triángulos, programas, memoria de GPU estimada, DPR y nivel.
  - **Sin transiciones, menos frames:** en reposo y cuando el paso tapa la escena (velo ≥ 0,6: Agenda, Carta, Galería…) se renderiza con el tope del nivel. En las transiciones y mientras el haz se mueve, a fps completo.
  - **Sombras:** dos mapas de 2048 que se redibujan solo cuando se mueven los PAR, y en ese caso un frame sí y uno no (la mira viene suavizada y no se nota).
  - **Pantalla del fondo:** su canvas 2D es por software (`willReadFrequently`). Uno acelerado obligaba a sincronizar la GPU en cada subida de la textura y daba un frame largo de cada tres.
- **Arranque sin trabar la UI:** generar los píxeles de las texturas procedurales era lo que más tardaba (más de 1,5 s en un teléfono). Lo hace un Web Worker (`src/scene/texBake.worker.ts`): corre el mismo código con la grabación activa y la página arma la escena reproduciendo esos píxeles (`texRecord` / `texReplay` en `src/models/tex.ts`). Si el orden no coincidiera, se calcula todo en la página (más lento, nunca incorrecto). Son 3 Workers en paralelo y también fusionan la geometría fija (ver "Carga"). El resto del armado (objetos, compilación en paralelo, subida de texturas) va en tandas de ~40 ms detrás del loader. En dev, `?nobake` desactiva los Workers.
- **Por qué el render no va en un Worker:** se probó (OffscreenCanvas). En Chrome, los frames del canvas del worker se sincronizan con los de la página y la UI bajaba de 60 a ~45 fps. Renderizar en la página y sacar del hilo solo el trabajo pesado del arranque dio mejores números.
- **Draco, meshopt y KTX2 no aplican:** la geometría y las texturas se generan por código en el navegador; no hay archivos de modelos ni de texturas que comprimir o descargar.
- **Sin postproceso en vivo:** el composer con bloom (MSAA x4 en render targets half-float + UnrealBloom) triplicaba el costo del frame en una GPU integrada (de ~13 a ~80 ms en una Intel UHD 770 a 1440×900). En vivo se dibuja directo al canvas con su MSAA nativo, y lo que daba el bloom lo hacen un halo aditivo en cada lente PAR y conos un 45 % más intensos (`effects.glow`, solo desktop). `createPost` (`post.ts`) queda para los renders estáticos (`scripts/render.ts`). Con MSAA el GPU evalúa fragmentos fuera del triángulo: en los shaders propios hay que clampear lo que vaya a `pow`/`sqrt`.
- **Detalle:** mismos segmentos en mobile y desktop (antes mobile usaba el 55 %), varillas y pies con 12 lados como mínimo, lugs y cables más redondos, texturas de 512 en mobile y 1024 en desktop, todas con mipmaps y anisotropía x8.
- **Pared verde:** 4 capas de hojas con degradé base a punta, las de atrás más oscuras (oclusión) y las de adelante más claras, variación de tono por mata y normal map sacado de las mismas hojas.
- **Frente de la tarima:** fenólico negro satinado con juntas cada 1,22 m (normal map), roces y la base gastada.
- **Grano de pantalla** (`.grain`): ruido fino de 512 px, fijo, al 2,2 %. El anterior (tile de 160 px animado) se leía como una grilla de puntos en pantallas 3x.
- En mobile no hay haces volumétricos (salvo el del enfoque automático), sombras, bloom ni desenfoque (en su lugar el velo es un poco más oscuro), y hay menos partículas. Las sombras de contacto se juntan en una malla por opacidad (5 draw calls en vez de 14).
- **Pantalla del fondo** (`buildVenue` → `screenContent` en `models/stage.ts`): misma forma y lugar que el cartel de la foto, sin aro ni contorno luminoso. Tiene un cuerpo y un bisel fino oscuros, y un vidrio con clearcoat que refleja el entorno. La imagen es emisiva y tenue: ondas de audio concéntricas y polvo de luz, en ámbar sobre negro, sin texto ni logo, con el borde fundido a negro. Se redibuja en un canvas a 20 fps (15 en mobile, a 200 px) y una luz puntual cálida abajo de la pantalla ilumina la pared y la tarima.
- Con `prefers-reduced-motion` no se carga el 3D. Cada sección muestra su plano fijo (`poster`) y el cambio entre secciones es un fundido. Lo mismo pasa si el equipo no tiene WebGL2.
- El loader espera a que el 3D esté en vivo y fluido; la imagen del hero (su frame 0) queda solo de respaldo (ver "Carga").
- La escena y los pasos usan la misma caja (`position: fixed; inset: 0`). No uses `100dvh` en los pasos: en Android, con la barra de URL dinámica o en modo edge-to-edge (`viewport-fit=cover`), `inset: 0` cubre más alto que `100dvh` y abajo asomaba una franja de escena sin velo. Ningún paso queda con `transform` en reposo (GSAP lo limpia al terminar): un `transform` vuelve al paso contenedor de su velo `fixed` y lo recorta. Los velos son degradés suavizados (paradas intermedias con curva, sin quiebres de pendiente) y la escena se funde a oscuro en los 96 px de abajo.
- Halos en las lentes, sombras de 2048 px en desktop, sombras de contacto bajo cada objeto y haces con falloff suave y humo.
- `?no3d` desactiva el 3D. En `npm run dev` también existen `?noshadow`, `?nobeams` y `?lite`.

```
src/models/   modelos procedurales (stage.ts arma la sala, las luces y define SHOTS)
src/scene/    hero.ts (render en vivo), path.ts (paradas y muestreo del recorrido), post.ts (salida del renderer; bloom solo para renders), quality.ts (niveles), bake.ts (worker de texturas)
src/agenda/   core.ts (tipos y lógica pura), repository.ts (datos), ui.ts (calendario y ficha)
```

## Agenda

La agenda muestra música en vivo, stand-up, teatro, festivales y propuestas culturales. Los cumpleaños y eventos privados no van ahí: se consultan desde el paso final ("Consultar por un cumple o evento").

- Calendario mensual de lunes a domingo:
  - los días con show llevan, debajo del número, el ícono del tipo de evento (hasta dos; si hay más shows, "+N")
  - una línea extra indica que hay más de un acto ese día
  - hoy aparece resaltado
- Navegación entre meses con flechas, teclado (flechas, Inicio/Fin, RePág/AvPág) o deslizando.
- Filtros por tipo y, dentro de música, por género.
- Al tocar una noche se abre la ficha: panel lateral en desktop, bottom sheet en mobile. Tiene focus trap, se cierra con Esc y deja el resto de la página como `inert`.
- El link queda en la URL como `#show=<id>` y se puede compartir.
- Botones de la ficha:
  - **Comprar entrada**: solo si hay `url` y no está agotado
  - **Reservar mesa**: WhatsApp con el show, el día y la hora
  - **Agregar a mi calendario**: descarga un `.ics`
- Al abrir una noche, los haces del escenario de fondo cambian al color del tipo de evento.

### Esquema de datos (`src/agenda/core.ts`)

```ts
type EventType    = 'musica-en-vivo' | 'stand-up' | 'festival' | 'teatro' | 'cultural';
type ShowStatus   = 'publicado' | 'borrador' | 'cancelado';      // solo se muestra "publicado"
type TicketStatus = 'disponible' | 'ultimas' | 'agotado' | 'gratis';

interface Show {
  id: string;
  fecha: string;              // ISO con zona de Buenos Aires: "2026-11-27T22:00:00-03:00"
  tipo: EventType;
  estado: ShowStatus;
  titulo: string;
  descripcion?: string;
  participantes: Band[];      // en el orden en que suben (orden de la noche)
  entrada: Ticketing;
}
interface Band {              // banda, comediante, elenco, organizador…
  nombre: string;
  rol: string;                // "Banda", "Abre", "Cierra", "Comediante", "Elenco"…
  genero?: string;            // género o categoría (los de música alimentan el filtro)
  origen?: string;            // ciudad
  descripcion?: string;
  fotos: { url: string; alt: string }[];   // URL relativa o externa
  links?: { instagram?: string; spotify?: string; youtube?: string; tiktok?: string; facebook?: string; soundcloud?: string; bandcamp?: string; web?: string };
}
interface Ticketing {
  precio: number;             // ARS, 0 si es gratis
  estado: TicketStatus;
  url?: string;               // boletería; sin url no aparece "Comprar entrada"
}
```

Si hay más de un show el mismo día, la ficha los muestra en orden de horario.

Cada ítem se valida al cargar (`validateShow`). Un show que no cumple el esquema se descarta con un `console.warn` y el resto se muestra igual. Una foto o un link inválido se descartan solos, sin tirar el show. En el JSON local las fotos van relativas a `public/` (`renders/x.webp`) y el adaptador local las resuelve contra `BASE_URL`. La agenda tiene estados de carga, error (con reintento y link a WhatsApp) y vacío, por mes o por filtro.

**Datos de ejemplo:** `public/data/shows.example.json` trae 10 eventos publicados, más uno cancelado y un borrador que no se muestran. En lugar de `fecha`, cada ítem usa `offsetDias` + `hora`, y el repositorio local lo convierte en una fecha relativa a hoy para que la demo no quede vieja. Las fotos son renders de la serie, y los links de redes y de boletería apuntan a `example.com`.

### Conectar un backend

La UI solo conoce la interfaz `ShowsRepository` (`src/agenda/repository.ts`):

```ts
interface ShowsRepository {
  getShows(range: { from: Date; to: Date }): Promise<Show[]>;
  getShow(id: string): Promise<Show | null>;
}
```

1. Implementá en tu API:
   - `GET {base}/shows?from=<ISO>&to=<ISO>` → `Show[]`
   - `GET {base}/shows/{id}` → `Show`, o 404 si no existe
2. Creá `.env.local` con `VITE_SHOWS_API_URL=https://api.tu-dominio.com/v1`.
3. Listo: `createShowsRepository()` usa el adaptador HTTP (`createHttpShowsRepository`) en lugar del JSON local. El adaptador valida lo que llega igual que con el JSON.

Si la API necesita autenticación o paginación, se agrega dentro de `createHttpShowsRepository` sin tocar la UI.

## Renders estáticos

Los renders de `public/renders/` salen de los mismos modelos, con luz de estudio ámbar sobre fondo oscuro.

```bash
npm run renders                  # regenera todo (≈2 min)
npm run renders -- beer mic      # solo algunas piezas
```

`scripts/render.mjs` levanta Vite, abre `scripts/render.html?id=<pieza>` en Chrome (Playwright), renderiza al doble de tamaño y exporta WebP en 480/960/1400/1920 px con `sharp`. Los PNG originales quedan en `renders-raw/`, que está ignorado por git.

- **Agregar una pieza:** sumala a `products` en `scripts/render.ts` y a `JOBS` en `scripts/render.mjs`.
- Usa el Chrome instalado (`channel: 'chrome'`). Para usar el Chromium de Playwright: `RENDER_CHANNEL=chromium npm run renders` (antes, `npx playwright install chromium`).

## Sistema tipográfico

Tokens en `:root` de `src/styles/main.css`:

| Uso | Clase / token | Detalle |
|---|---|---|
| Cuerpo | `--fs-body` | 17 px en mobile → 19 px, interlineado 1,5 |
| Etiqueta de sección | `.kicker` | 12,5–14 px, 600, mayúsculas espaciadas, ámbar claro (`--amber-2`) |
| Titular de cartelera | `.poster` | Big Shoulders 800, mayúsculas, condensado |
| Palabra sola enorme | `.display` | "Carta" |
| Titulares narrativos | `.hero__title`, `.cta__title` | Geist 660 con tracking cerrado |

Cada paso tiene su composición: el hero abajo a la izquierda, "La casa" como planilla con renglones finos ámbar, la agenda como ticket de cartelera, la carta en dos columnas, las opiniones de a una, el cierre con un solo CTA, y el footer como último plano: el logo bajo un haz y los datos en renglones finos. Los scrims son degradés a pantalla completa por paso (`.step--x::before`), sin rectángulos visibles.

## Sistema de botones: los controles hablan con la escena

Todos los botones salen de un solo componente, `.btn` en `src/styles/main.css` (bloque "botones"). Casi no tienen forma: una etiqueta, una línea fina ámbar debajo y una lámpara, que es un punto de luz a la izquierda. Usan dos colores, ámbar y blanco cálido, y un solo grosor de línea (1,5 px), sin sombras, texturas ni rellenos.

| Variante | Clase | Uso |
|---|---|---|
| Principal | `.btn` (`.btn--lg` más grande) | Reservar mesa, el CTA final, Comprar entrada. Lámpara encendida a media intensidad en reposo |
| Secundario | `.btn .btn--sec` | Consultar por un cumple o evento, Agregar a mi calendario. Línea más tenue, sin lámpara |
| Header | `.btn .btn--sec .btn--sm` | Reservar, con la etiqueta en ámbar |
| Ícono | `.btn .btn--ico` | Flechas, cerrar, pausa |
| Ícono + nombre | `.btn .btn--link` | Redes en la ficha de la agenda y en el footer, Google Maps |
| Pestaña | `.btn .btn--tab` + `aria-pressed` | Filtros de la agenda. Cada una lleva el ícono del tipo de evento (atenuado; ámbar con brillo en la activa) y una línea del grupo (`.tabs__beam`) se desliza hasta la pestaña activa |

- **Lámpara:** va adentro del botón (centro a 13 px del borde, 1,5 px arriba del centro para alinearse con la etiqueta) y su brillo cae a transparente antes del borde de su caja, así que nunca se ve recortada.
- **Línea:** nace en la lámpara y se desvanece hacia la derecha con una máscara; en los botones de solo ícono se desvanece hacia los dos lados. Ningún extremo termina en seco. La mancha cálida de hover también termina adentro del botón.
- **Reposo:** línea tenue y lámpara apagada. En el principal, la lámpara queda encendida a media intensidad.
- **Hover, foco o presión:** la línea se enciende con un pulso que la recorre de izquierda a derecha, la etiqueta gana brillo, la flecha avanza 5 px y aparece detrás una mancha de luz cálida.
- **Presionado:** un destello inmediato, sin transición.
- **Foco por teclado:** además, un contorno de 2 px en blanco cálido con separación.
- **Deshabilitado:** se evita. Si hace falta, la línea y la etiqueta quedan apagadas.
- Áreas táctiles de 48 px. Las animaciones usan solo propiedades registradas (`--lit`, `--glow`) y `transform`, sin saltos de layout. Con `prefers-reduced-motion` no hay pulso ni movimiento: los estados cambian al instante.

### Política de la luz del escenario

Una sola regla, en `src/scene/lightPolicy.ts`, decide qué puede mover la luz según el equipo y el paso. `src/scene/stageLight.ts` es el único módulo que escribe `StageState.aim` (la mira de los PAR) y `StageState.focus` (el haz que se posa sobre un control), y el único que escucha puntero y foco para la luz. Ningún otro módulo los toca.

```ts
lightPolicy(device, stepId) // → { followPointer, controlFocus, rest, auto }
const light = createStageLight(stage, { enabled })  // en src/main.ts
light.step(id)              // al cambiar de paso (main lo llama en markStep)
light.settle(id)            // cuando el paso terminó de entrar
light.tick(time)            // cada frame
```

**Cómo se detecta el equipo:** `(hover: none) and (pointer: coarse)` es touch (teléfonos y tablets táctiles); todo lo demás es mouse. Si cambia (por ejemplo, una tablet a la que se le conecta un mouse), el paso se rearma solo. Además, en cualquier equipo solo un puntero de tipo `mouse` mueve la luz: un dedo sobre una laptop táctil no la mueve.

**Desktop (mouse):**

- La mira de los PAR sigue al mouse.
- Un `.btn` atrae el haz con el mouse encima, al presionarlo o con foco de teclado (Tab). El foco que deja un toque o el foco programático de la ficha no cuentan.
- En la ficha de la agenda y en el footer el efecto es más discreto. En el footer, sin control activo, el haz cae sobre el logo.

**Touch: ningún toque mueve la luz. Nunca.**

- Tocar un botón, tocar el fondo, arrastrar o hacer swipe no mueve nada. Los PAR barren solos (coreografía base).
- Solo en el paso final (`reservar`) el haz se posa solo y se queda ahí mientras el paso está activo, toque lo que toque la persona (`AUTO_FOCUS`): centro sobre "Reservar mesa"; el pozo abarca también "Consultar por un cumple o evento".
- **Arranca con el gesto**, en paralelo con la cámara: `stageLight` mide el botón en su layout final (descuenta los `transform` de la animación de entrada, así no espera a que termine) y el 3D lo proyecta con la **cámara de destino** (la toma del paso), no con la cámara actual, que a mitad de transición mira todavía la toma anterior. Llega con una exponencial de salida: ~95 % a los 270 ms y ~99 % a los 410 ms, antes que la cámara (0,9 s) y que el texto. Al salir vuelve igual de rápido. El target se relee cada frame, así sigue al botón si se rota el equipo, cambia el viewport o se mueve la barra de URL. Mientras enfoca, los otros haces bajan y el rojo casi se apaga, para no competir.
- Se ve en tres capas: el cono, que con `uReach` se mantiene visible desde el truss hasta el piso; un pozo de luz en el piso (`pool` en `models/stage.ts`); y el pozo CSS detrás de los botones (`.is-lit` en el paso, sobre `.cta__ctas::before`). Ese pozo queda debajo del texto y no le baja el contraste. El botón principal además se enciende como en hover.
- Con `prefers-reduced-motion` no hay 3D: el pozo CSS ya está puesto al llegar, sin animar.

**Para sumar un paso con enfoque automático:** agregalo a `AUTO_FOCUS` (con `block` y `main`) y actualizá `scripts/check-stagelight.ts` y `tests/light.spec.ts`. No agregues en otro archivo listeners de puntero que escriban `stage.aim` o `stage.focus`: todo pasa por la política.

- **En dev**, `window.__debug` muestra `device`, `step`, `focus` (target en pantalla, de -1 a 1) y `lightTarget` (dónde cae el haz del 3D, proyectado a pantalla). Los tests comparan los dos con la posición del botón.
- **Rendimiento:** un solo target interpolado, sin luces nuevas ni materiales recompilados. En mobile, donde no hay haces volumétricos, se dibujan solo el cono y el pozo de ese haz, y solo mientras está activo.

## Movimiento: tokens de animación

Tres curvas y cinco duraciones para toda la app. En CSS son variables de `:root` (`src/styles/main.css`); en GSAP son las mismas, en `src/motion.ts`. Si cambiás una, cambiá la otra.

| Token | CSS | GSAP | Uso |
|---|---|---|---|
| Salida | `--ease-out`: `cubic-bezier(.16, 1, .3, 1)` | `EASE.out` (`expo.out`) | Entradas de contenido y respuesta a la interacción |
| Desplazamiento | `--ease-io`: `cubic-bezier(.65, 0, .35, 1)` | `EASE.io` (`power3.inOut`) | Cámara, fundidos de escena, indicadores que viajan |
| Salida a negro | `--ease-in`: `cubic-bezier(.55, 0, .75, .2)` | `EASE.in` (`power2.in`) | Texto que sale |
| Rápida | `--dur-fast`: 0,2 s | `DUR.fast` | Color, estados chicos |
| Base | `--dur-base`: 0,4 s | `DUR.base` | Hover, presión, chips, pestañas |
| Media | `--dur-med`: 0,6 s | `DUR.med` | Entradas de contenido, carrusel, ficha |
| Lenta | `--dur-slow`: 0,9 s | `DUR.slow` | Viaje de cámara, fundidos, pozo de luz |
| Intro | `--dur-intro`: 1,2 s | `DUR.intro` | Entrada al irse el loader (haz y texto), fundido de pósters |

- Se animan solo `transform` y `opacity` (y propiedades registradas como `--lit`). Los indicadores de pestañas usan una base de 100 px escalada con `scaleX`/`scaleY` en vez de animar `width`.
- **Cambio de paso** (`transition()` en `src/main.ts`, `STEP_MS` ≈ 1 s): el texto sale en 0,3 s, la cámara viaja 0,9 s y el texto nuevo entra cuando la cámara pasó la mitad. Nunca hay dos textos en pantalla. Durante el cambio se ignoran los gestos, así que nunca queda a medias.
- Hay solo dos animaciones lineales, a propósito: el reloj del recorrido de "La casa" (el movimiento de cámara ya tiene easing y pausas en `sample()`) y el loop de burbujas de la pinta (con easing pulsaría en cada vuelta).
- **Sin 3D:** la página es la misma, con la imagen del hero y los pósters de cada paso.

## Tests

```bash
npm run test:e2e         # suite de Playwright (levanta Vite en el puerto 5180)
npx playwright test tests/light.spec.ts --project=mobile   # un archivo, un proyecto
npm run check:agenda     # lógica pura de la agenda
npm run check:stagelight # política de la luz (función pura)
```

Proyectos: `mobile` (Chromium 390×844, touch), `iphone` (WebKit, el motor de Safari), `tablet` (Chromium 768×1024, touch) y `desktop` (Chromium 1440×900). La primera vez hay que correr `npx playwright install chromium webkit`. La suite levanta dos servidores: Vite dev con `--host` (puerto 5180) y el build de producción (puerto 4180).

| Archivo | Qué cubre |
|---|---|
| `tests/data.spec.ts` | La agenda carga shows (ninguno descartado), estado de error con reintento si falla el adaptador, imágenes clave en 200, ninguna imagen rota |
| `tests/light.spec.ts` | Política de luz: en touch ningún toque, swipe ni arrastre mueve la luz; en el paso final el target coincide con el botón y no se mueve; en desktop el hover la mueve |
| `tests/nav.spec.ts` | Teclado, rueda con inercia (un gesto = un paso), swipe, puntos, links del header, deep links, hash, scroll interno |
| `tests/agenda.spec.ts` | Abrir la ficha, foco atrapado, Esc, foco que vuelve, WhatsApp prellenado, `.ics`, link compartible, filtros, cambio de mes, cierre arrastrando |
| `tests/health.spec.ts` | Cada paso sin overflow, sin elementos cortados ni pisados por el header, con el fondo cubriendo el viewport, consola y red limpias; axe-core (WCAG 2.2 AA) en cada paso |
| `tests/edge.spec.ts` | Escena y pasos con la misma caja (barra de URL visible y oculta), ninguna franja clara abajo, ningún paso con `transform` en reposo, la luz activa desde el primer frame del gesto, a mitad de la transición ya sobre el botón y nunca fuera de cuadro |
| `tests/lan.spec.ts` | Entra por la IP de la red local (como un teléfono) al dev y al build de producción: estilos, logo, agenda y consola limpia; y el build sin JS se ve con estilo |
| `tests/polish.spec.ts` | Ningún paso tiene scroll propio (360×640, 390, 430), un swipe con toques reales pasa de paso sin mover antes el contenido, lámpara adentro del botón y línea desvanecida, íconos de la Agenda en filtros, celdas y ficha, reglas de los niveles de calidad y `?quality=` |
| `tests/ux.spec.ts` | Links (WhatsApp, Maps, redes, anclas), foco visible con teclado, reduced motion, navegación rápida sin pasos trabados |
| `tests/round.spec.ts` | Loader con progreso real y `aria-busy`; al irse el 3D ya está en vivo y la imagen de respaldo ni se pidió; recorrer todos los pasos no compila ningún shader nuevo; sin 3D (`?no3d`) entra con la imagen; "La casa", FAQ, footer |
| `tests/vuelta.spec.ts` | Ida y vuelta al hero ×8 con la CPU 4x más lenta desde la carga, en el build: ningún frame de la vuelta pasa de 50 ms, p95 dentro de 2 frames y el canvas no se redimensiona |
| `tests/reserva.spec.ts` | El paso final de reserva: los dos botones a WhatsApp con sus mensajes, el "Reservar" del header y los links viejos a `#mesa`, y que entre entero en 360×640, 390×844 y 1440×900 |

WebKit de escritorio no deja sintetizar eventos `Touch`: en el proyecto `iphone`, el swipe y el arrastre de la ficha se saltean (se prueban en Chromium mobile).

## Íconos

`src/icons.ts`: SVG inline de línea en una grilla de 24 px, con trazo de 1,75 y puntas redondeadas, sin pedidos externos. Toman el color del texto (`currentColor`) y se ponen ámbar al activarse.

**Tipos de evento de la Agenda** (pensados para leerse a 14–16 px):

| Tipo | Ícono |
|---|---|
| Música en vivo | Nota musical (Lucide). A 14 px una guitarra se volvía una mancha |
| Stand-up | Micrófono de pie |
| Teatro | Las dos máscaras, la de atrás triste y la de adelante contenta |
| Festival | Banderines colgados entre dos postes |
| Cultural | Libro abierto (Lucide) |

Van en las pestañas de filtro, debajo del número en cada día con show (hasta dos, más "+N"), en la lista del mes y en la foto de la ficha. Son decorativos (`aria-hidden`): el nombre del tipo siempre está en el texto o en el nombre accesible del día. En reposo van atenuados; en ámbar cuando el día tiene show o el filtro está activo. La marca de hoy pasó arriba del número, para no chocar con los íconos. En la ficha, cada participante muestra un `.btn--link` por link cargado (Instagram, YouTube, Spotify, TikTok, Facebook, SoundCloud, Bandcamp o web); si un link no está, no se muestra.

## Accesibilidad

- HTML semántico, skip link y foco visible.
- Calendario con `role="grid"`, navegación por teclado y etiquetas completas por día.
- Ficha como diálogo modal, con focus trap y cierre con Esc.
- Carta con el patrón de pestañas ARIA.
- FAQ como acordeón de botones (`aria-expanded`, `aria-controls` y región con `aria-labelledby`), una respuesta abierta por vez; la altura se anima con `grid-template-rows` (sin medir ni saltos).
- Áreas táctiles de 44 px o más (los puntos del indicador, 24 × 24 px) y contraste AA sobre la escena, con velo y scrims detrás del texto. El contraste se midió sobre capturas reales de cada paso (texto contra el 5 % más claro del fondo) a 390, 768 y 1440 px.
- Las listas con scroll (Carta y Preguntas) se pueden enfocar con teclado.
- El nombre accesible de cada día de la agenda empieza con lo que se ve en la celda (número y banda), para el control por voz.

## Créditos

- [three.js](https://threejs.org) (MIT): 3D en vivo y renders
- [GSAP](https://gsap.com) (licencia estándar de GSAP, gratuita)
- [Vite](https://vite.dev) (MIT)
- [Lucide](https://lucide.dev) (ISC): íconos de globo, entrada, pin, reloj, calendario, Instagram, YouTube y Facebook (algunos levemente redibujados)
- Spotify, TikTok, SoundCloud, Bandcamp y WhatsApp: íconos de línea dibujados para este proyecto, en el mismo estilo
- [Geist](https://vercel.com/font) y [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display) (SIL OFL) vía Fontsource
- [Playwright](https://playwright.dev) (Apache 2.0) y [sharp](https://sharp.pixelplumbing.com) (Apache 2.0): pipeline de renders
