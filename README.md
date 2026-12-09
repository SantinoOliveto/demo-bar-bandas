<div align="center">

<img src="public/renders/hero-l-1800.webp" alt="Render del escenario del bar: batería con el logo de Whiskey, guitarras, amplificadores y haces ámbar sobre la tarima" width="100%" />

# Whiskey · resto bar con escenario

**Landing de una sola página con el escenario del bar en 3D como fondo fijo.**
Cada sección ocupa la pantalla y un gesto pasa a la siguiente mientras la cámara viaja a otra toma del escenario.

![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-r187-000000?logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3.15-88CE02?logo=greensock&logoColor=black)

</div>

> Demo para Whiskey Resto Bar (Carlos Casares 970, Castelar). Los artistas, precios y testimonios son inventados. Las respuestas del FAQ marcadas como `SUPUESTO` en `src/config.ts` y la hora de cierre hay que confirmarlas con el bar.

---

## Qué tiene

- **Escenario 3D modelado por código** a partir de `reference/fotobar.jpeg`: batería, guitarras, amplificadores, micrófonos, PAR con haces volumétricos y la pared verde. No hay fotos de stock: todas las imágenes son renders de los mismos modelos.
- **Página por pasos:** rueda, swipe, flechas, AvPág o espacio pasan de a un paso por gesto. La cámara viaja a la toma de cada sección y el texto entra cuando llega.
- **Luz que responde:**
  - En desktop, los PAR siguen al mouse y los botones atraen el haz.
  - En celulares ningún toque mueve la luz. En el paso de reserva, un haz se posa solo sobre el botón de WhatsApp.
- **Agenda:** calendario mensual con filtros por tipo y género, ficha de cada noche con compra de entrada, reserva por WhatsApp y `.ics`, y link compartible. Lee un JSON local o una API.
- **Carta, galería, opiniones, preguntas frecuentes** y reserva de mesa o cumpleaños por WhatsApp.
- **Calidad automática:** detrás del loader mide el equipo y elige resolución y efectos. Sin WebGL2 o con `prefers-reduced-motion`, cada paso muestra su render fijo.
- **Accesible:** HTML semántico, teclado en todo, foco visible, contraste AA sobre la escena y axe-core (WCAG 2.2 AA) en cada paso de los tests.

## Arrancar

```bash
npm install
npm run dev        # http://localhost:5173
```

Necesita **Node 20 o más nuevo** (22.18+ para los `check:*`, que corren TypeScript directo).

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Chequea tipos y genera `dist/` |
| `npm run preview` | Sirve el build (http://localhost:4173) |
| `npm run dev:lan` / `npm run preview:lan` | Lo mismo, accesible desde el teléfono en la misma red |
| `npm run tunnel` | Link público con HTTPS (con `preview:lan` andando) |
| `npm run test:e2e` | Suite de Playwright |
| `npm run check:agenda` | Self-check de la lógica de la agenda |
| `npm run check:stagelight` | Self-check de la política de la luz |
| `npm run renders` | Regenera los renders de `public/renders/` |
| `npm run hero-shot` | Imagen de respaldo del hero (frame 0 del 3D) |
| `npm run analyze` | Mapa del bundle en `dist/stats.html` |

## Personalizar

| Qué | Dónde |
|---|---|
| **Número de WhatsApp** (placeholder `5491100000000`) | `src/config.ts` → `WHATSAPP_NUMBER`, formato internacional sin `+`, espacios ni guiones |
| Mensajes prearmados de WhatsApp | `src/config.ts` → `MESSAGES` |
| Textos del hero y "La casa" | `src/config.ts` → `HERO`, `PITCH` |
| Texto y botones del paso final | `index.html` → `#reservar` |
| Carta, precios y etiquetas | `src/config.ts` → `MENU` |
| Galería, testimonios, FAQ, dirección y horarios | `src/config.ts` |
| Redes del footer | `src/config.ts` → `SOCIAL` (las que no tienen URL no se muestran) |
| Agenda | `public/data/shows.example.json` (o una API, ver abajo) |
| Logo | `public/logo.png` y sus WebP. Si cambia, correr `npm run hero-shot` |
| Recorrido de cámara, luz y atenuado por paso | `src/config.ts` → `JOURNEY`, y las tomas en `SHOTS` de `src/models/stage.ts` |
| Colores, tipografías y espaciados | variables en `:root` de `src/styles/main.css` (`--amber` es el único acento) |

Cada `<section data-step>` de `index.html` es un paso y **el orden del HTML es el orden de la página**. Para sumar uno, agregá la sección y su entrada en `JOURNEY`. Las curvas y duraciones de animación están en `src/styles/main.css` y en `src/motion.ts`: si cambiás una, cambiá la otra.

## Cómo funciona

```
gesto (rueda, swipe, teclado) ──▶ steps.ts ──▶ "paso actual"
                                                    │
             ┌──────────────────────────────────────┴───────────────────┐
             ▼                                                          ▼
   Escena 3D (scene/hero.ts)                              Contenido (main.ts)
   un canvas fijo detrás de todo,                         sale el texto, entra
   cámara hacia la toma del paso (JOURNEY)                el del paso nuevo
             │
             ▼
   Luz (scene/stageLight.ts)
   la mira de los PAR según lightPolicy.ts
```

- **`steps.ts`** convierte cada gesto en un paso: la inercia del trackpad no salta dos, y las listas con scroll propio se recorren antes de cambiar.
- **La escena carga detrás del loader:** tres Web Workers generan las texturas y fusionan la geometría en paralelo, y el loader se va recién cuando el 3D está fluido. En la segunda visita sale de IndexedDB.
- **`stageLight.ts`** es el único módulo que mueve la luz. `lightPolicy.ts` decide qué se permite según el equipo (mouse o touch) y el paso.

El detalle de cada parte (carga, niveles de calidad, política de la luz, botones, tokens de animación y tests) está en [`docs/TECNICO.md`](docs/TECNICO.md).

## Agenda

Los datos de ejemplo están en `public/data/shows.example.json`: 10 eventos con fechas relativas a hoy, para que la demo no quede vieja. Cada show se valida al cargar y el que no cumple el esquema (`src/agenda/core.ts`) se descarta sin tirar el resto.

Para conectar una API:

1. Implementá `GET {base}/shows?from=<ISO>&to=<ISO>` → `Show[]` y `GET {base}/shows/{id}` → `Show` (o 404).
2. Creá `.env.local` con `VITE_SHOWS_API_URL=https://api.tu-dominio.com/v1`.

La UI solo conoce `ShowsRepository` (`src/agenda/repository.ts`): autenticación o paginación se agregan en el adaptador HTTP sin tocar nada más.

## Renders

```bash
npm run renders                  # regenera todo (≈2 min)
npm run renders -- beer mic      # solo algunas piezas
```

Levanta Vite, abre cada pieza en Chrome con Playwright y exporta WebP en varios anchos (de 480 a 1920 px) con `sharp` a `public/renders/`.

> Cada vez que cambies la escena, las luces, los materiales o el logo, corré `npm run hero-shot` (la portada de este README sale de ahí) y commiteá el resultado. El build de Cloudflare no genera imágenes.

## Deploy

Sitio estático en **Cloudflare Workers** (plan gratis). `wrangler.jsonc` sube `dist/`, `public/_headers` define la caché y Cloudflare comprime solo. Para conectarlo desde GitHub (Workers Builds):

| Campo | Valor |
|---|---|
| Project name | `demo-bar-bandas` (el mismo `name` de `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler versions upload` |
| Path | `/` |

En *Settings → Build → Variables* cargá **`SITE_URL`** con la URL pública, sin barra al final (por ejemplo `https://demo-bar-bandas.tu-cuenta.workers.dev`). La usan `og:image` y `og:url`: sin ella, la vista previa al compartir en WhatsApp o Instagram sale sin imagen. Node sale de `.node-version`.

Para mostrarlo desde tu máquina sin deployar:

```bash
npm run preview:lan    # en una terminal
npm run tunnel         # en otra: imprime un link https://<algo>.trycloudflare.com
```

## Estructura

```
├─ index.html              un <section data-step> por paso
├─ wrangler.jsonc          deploy en Cloudflare Workers
├─ public/
│  ├─ _headers             caché por ruta
│  ├─ data/                agenda de ejemplo
│  ├─ renders/             renders de los modelos y del hero
│  └─ sw.js                service worker
├─ scripts/                renders, hero-shot, íconos, imagen para compartir, capturas y self-checks
├─ tests/                  Playwright (mobile, iPhone, tablet y desktop)
├─ docs/TECNICO.md         notas técnicas
└─ src/
   ├─ main.ts              arranque, transiciones entre pasos, WhatsApp
   ├─ config.ts            textos, carta, FAQ, recorrido de cámara, WhatsApp y redes
   ├─ steps.ts             navegación por pasos
   ├─ motion.ts            curvas y duraciones de animación
   ├─ styles/main.css      tokens + estilos
   ├─ agenda/              lógica, datos (JSON o API) y calendario
   ├─ models/              modelos procedurales y tomas de cámara
   └─ scene/               3D en vivo, calidad, luz y workers
```

## Créditos

- **Librerías:** [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) (licencia estándar de GreenSock, gratuita), [Vite](https://vite.dev) (MIT).
- **Íconos:** [Lucide](https://lucide.dev) (ISC) para globo, entrada, pin, reloj, calendario, Instagram, YouTube y Facebook, algunos redibujados. Spotify, TikTok, SoundCloud, Bandcamp y WhatsApp, dibujados para este proyecto en el mismo estilo.
- **Tipografías** [Geist](https://vercel.com/font) y [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display) (SIL Open Font License), vía Fontsource.
- **Renders:** [Playwright](https://playwright.dev) y [sharp](https://sharp.pixelplumbing.com) (Apache 2.0).
